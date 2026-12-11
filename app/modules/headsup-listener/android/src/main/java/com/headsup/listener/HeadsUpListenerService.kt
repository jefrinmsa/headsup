package com.headsup.listener

import android.content.ComponentName
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log

/** Process-wide bridge from the service to the JS module (set only while React is alive). */
internal object MentionBus {
  @Volatile var sink: ((String, Bundle) -> Unit)? = null
  @Volatile var listenerConnected: Boolean = false
  fun emit(event: String, payload: Bundle) = try { sink?.invoke(event, payload) } catch (_: Throwable) { }
}

/**
 * System-bound listener (FR-L1..L10). Runs in the app process whether or not React Native is running.
 * Notification text lives only inside [onNotificationPosted]: it is handed to the Detector and dropped.
 */
class HeadsUpListenerService : NotificationListenerService() {
  private lateinit var thread: HandlerThread
  private lateinit var handler: Handler
  private lateinit var dedupe: Dedupe
  private val drainTask = Runnable { drainQueue() }

  override fun onCreate() {
    super.onCreate()
    thread = HandlerThread("HeadsUpListener").apply { start() }
    handler = Handler(thread.looper)
    dedupe = Dedupe(clock = { System.currentTimeMillis() })
    handler.post { dedupe.restore(Prefs.loadSeen(this)) }
  }

  override fun onDestroy() {
    MentionBus.listenerConnected = false
    thread.quitSafely()
    super.onDestroy()
  }

  override fun onListenerConnected() {
    MentionBus.listenerConnected = true
    debugLog { "listener connected" }
  }

  override fun onListenerDisconnected() {
    MentionBus.listenerConnected = false
    debugLog { "listener disconnected, requesting rebind" }
    requestRebind(ComponentName(this, HeadsUpListenerService::class.java))
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    try {
      if (sbn == null) return
      val pkg = sbn.packageName ?: return
      val extras = sbn.notification?.extras ?: return
      val isTest = pkg == packageName && extras.getBoolean(EXTRA_TEST, false)
      if (pkg == packageName && !isTest) return
      if (!isTest && !Prefs.isSourceAllowed(this, pkg)) return

      // The only use of the text: detect, then let it go out of scope. Never log or store it.
      val found = Detector.detect(TextExtractor.extract(extras), Prefs.denyTickers(this))
      if (found.isEmpty) return
      val tokens = found.tokens
      handler.post { process(tokens, pkg, isTest) }
    } catch (t: Throwable) {
      Log.w(TAG, "onNotificationPosted failed: ${t.javaClass.simpleName}")
    }
  }

  private fun process(tokens: List<String>, pkg: String, isTest: Boolean) {
    try {
      val store = MentionStore.get(this)
      val now = System.currentTimeMillis()
      for (token in tokens) {
        when (val d = dedupe.offer(token, pkg, bypass = isTest)) {
          Dedupe.Decision.DUPLICATE -> debugLog { "duplicate token=$token pkg=$pkg" }
          Dedupe.Decision.EMIT, Dedupe.Decision.QUEUED -> {
            val status = if (d == Dedupe.Decision.EMIT) STATUS_PENDING else STATUS_QUEUED
            val id = store.insertMention(token, pkg, now, status)
            debugLog { "mention token=$token pkg=$pkg status=$status" }
            MentionBus.emit("onMention", mentionBundle(id, token, pkg, now, status))
            // P3: an EMIT will start CardFetcher -> CardNotifier here.
          }
        }
      }
      Prefs.saveSeen(this, dedupe.snapshot())
      if (dedupe.queued > 0) {
        handler.removeCallbacks(drainTask)
        handler.postDelayed(drainTask, DRAIN_INTERVAL_MS)
      }
    } catch (t: Throwable) {
      Log.w(TAG, "process failed: ${t.javaClass.simpleName}")
    }
  }

  private fun drainQueue() {
    try {
      val store = MentionStore.get(this)
      for (item in dedupe.drain()) {
        val id = store.latestQueuedId(item.token) ?: continue
        store.updateMention(id, STATUS_PENDING, null)
        debugLog { "drained token=${item.token} pkg=${item.sourcePackage}" }
        MentionBus.emit("onMention", mentionBundle(id, item.token, item.sourcePackage, System.currentTimeMillis(), STATUS_PENDING))
      }
      if (dedupe.queued > 0) handler.postDelayed(drainTask, DRAIN_INTERVAL_MS)
    } catch (t: Throwable) {
      Log.w(TAG, "drain failed: ${t.javaClass.simpleName}")
    }
  }

  private fun mentionBundle(id: Long, token: String, pkg: String, at: Long, status: String) = Bundle().apply {
    putDouble("id", id.toDouble()); putString("token", token); putString("sourcePackage", pkg)
    putDouble("detectedAt", at.toDouble()); putString("cardStatus", status)
  }

  /** Token and package names only, and only in debug builds (CLAUDE.md logging rule). */
  private inline fun debugLog(msg: () -> String) {
    if (Prefs.isDebuggable(this)) Log.d(TAG, msg())
  }

  companion object {
    const val TAG = "HeadsUp"
    const val EXTRA_TEST = "headsup_test"
    const val STATUS_PENDING = "pending"
    const val STATUS_QUEUED = "queued"
    const val DRAIN_INTERVAL_MS = 60_000L
  }
}
