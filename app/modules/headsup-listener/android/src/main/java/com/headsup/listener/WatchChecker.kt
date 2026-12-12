package com.headsup.listener

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.concurrent.atomic.AtomicBoolean

/**
 * FR-A13 Watch alerts. Watched tokens are re-checked in the background (a JobScheduler job, about once an
 * hour, only with a network connection, kept across reboots), so alerts arrive with the app closed.
 * Each check is the same `GET /v1/card?token=<mint>` as a card, through the same client and network log:
 * only the mint (and the opt-in wallet) leaves the phone.
 */
internal object WatchChecker {
  /** Cards are cached by the Worker for an hour, so checking more often would only re-read the cache. */
  const val PERIOD_MS = 60 * 60 * 1000L
  private const val FLEX_MS = 15 * 60 * 1000L
  private const val JOB_ID = 0x48550001
  /** Bounded work per run; the least recently checked go first, so every watch gets its turn. */
  const val MAX_PER_RUN = 25
  private const val GAP_MS = 250L

  private val running = AtomicBoolean(false)

  data class Outcome(val checked: Int, val alerts: Int)

  /**
   * Checks the least recently checked watches and posts one notification per token with new changes.
   * [force] (the app's "Check now") ignores how recently a token was checked. Blocking: call it off the
   * main thread. Returns null if a check is already running.
   */
  fun checkAll(ctx: Context, force: Boolean, cancelled: () -> Boolean = { false }): Outcome? {
    if (!running.compareAndSet(false, true)) return null
    try {
      val store = MentionStore.get(ctx)
      val now = System.currentTimeMillis()
      // Failed requests must also yield a turn, without changing the last successful check time.
      val attempts = ctx.getSharedPreferences("watch_attempts", Context.MODE_PRIVATE)
      val watches = store.watches()
      val active = watches.map { it.mint }.toSet()
      val prune = attempts.edit()
      for (mint in attempts.all.keys - active) prune.remove(mint)
      prune.apply()
      val eligible = watches
        .filter { force || it.checkedAt == null || now - it.checkedAt >= PERIOD_MS - FLEX_MS }
      val due = watchBatch(eligible, MAX_PER_RUN) { attempts.getLong(it.mint, it.checkedAt ?: 0L) }
      var checked = 0
      var alerts = 0
      for ((i, w) in due.withIndex()) {
        if (cancelled()) break
        if (i > 0) Thread.sleep(GAP_MS)
        attempts.edit().putLong(w.mint, System.currentTimeMillis()).apply()
        val snap = try {
          val resp = CardPipeline.fetch(ctx, w.mint)
          WatchCard.parse(resp.status, resp.body)
        } catch (t: Throwable) {
          Log.w(HeadsUpListenerService.TAG, "watch check failed: ${t.javaClass.simpleName}")
          null
        } ?: continue // no card this time (offline, busy, unknown): keep the last facts, alert nothing
        val base = w.base ?: snap.facts
        val current = WatchRules.changes(base, snap.facts)
        val fresh = WatchRules.newAlerts(current, w.alerted)
        val posted = fresh.isNotEmpty() && post(ctx, w.mint, w.symbol, current, fresh)
        if (posted) alerts++
        // A change counts as told only once its notification was posted, so a blocked one is retried next time.
        val remembered = if (fresh.isEmpty() || posted) WatchRules.keys(current) else WatchRules.keys(current) intersect w.alerted
        store.recordCheck(w.mint, snap.facts, System.currentTimeMillis(), snap.fetchedAt, remembered, setBase = w.base == null)
        checked++
        if (posted) MentionBus.emit("onWatchUpdate", android.os.Bundle())
        if (Prefs.isDebuggable(ctx)) {
          Log.d(HeadsUpListenerService.TAG, "watch token=${w.mint} changes=${WatchRules.encodeKeys(WatchRules.keys(current))} new=${fresh.size}")
        }
      }
      if (checked > alerts) MentionBus.emit("onWatchUpdate", android.os.Bundle())
      return Outcome(checked, alerts)
    } finally {
      running.set(false)
    }
  }

  // --- scheduling ---

  /** Schedules the periodic check while there is something to watch, and cancels it when there is not. */
  fun reschedule(ctx: Context) {
    val js = ctx.getSystemService(JobScheduler::class.java) ?: return
    if (MentionStore.get(ctx).watches().isEmpty()) {
      js.cancel(JOB_ID)
      return
    }
    if (js.getPendingJob(JOB_ID) != null) return // already scheduled: rescheduling would restart its clock
    val job = JobInfo.Builder(JOB_ID, ComponentName(ctx, WatchJobService::class.java))
      .setPeriodic(PERIOD_MS, FLEX_MS)
      .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
      .setPersisted(true)
      .build()
    try {
      js.schedule(job)
    } catch (t: RuntimeException) {
      Log.w(HeadsUpListenerService.TAG, "watch schedule failed: ${t.javaClass.simpleName}")
    }
  }

  fun cancel(ctx: Context) {
    ctx.getSystemService(JobScheduler::class.java)?.cancel(JOB_ID)
  }

  // --- notification ---

  const val CHANNEL_ID = "watch"

  private fun canPost(ctx: Context): Boolean = NotificationManagerCompat.from(ctx).areNotificationsEnabled()

  fun notificationId(mint: String): Int = "watch:$mint".hashCode()

  private fun ensureChannel(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    nm.createNotificationChannel(
      NotificationChannel(CHANNEL_ID, "Watched tokens", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Changes in tokens you watch: liquidity, issuer powers, top holders, price"
      }
    )
  }

  /** "$WIF changed since you watched": new changes first, then the others that still hold. */
  private fun post(ctx: Context, mint: String, symbol: String?, current: List<WatchChange>, fresh: List<WatchChange>): Boolean {
    if (!canPost(ctx)) return false
    ensureChannel(ctx)
    val who = symbol?.let { "$$it" } ?: CardTextBuilder.shortToken(mint)
    val lines = (fresh + current.filter { it !in fresh }).map { it.line }
    val uri = CardNotifier.deepLink(mint)
    val open = PendingIntent.getActivity(
      ctx,
      ("watch:$uri").hashCode(),
      Intent(Intent.ACTION_VIEW, uri).setPackage(ctx.packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val n = NotificationCompat.Builder(ctx, CHANNEL_ID)
      .setSmallIcon(R.drawable.headsup_ic_card)
      .setContentTitle("$who changed since you watched")
      .setContentText(lines.first())
      .setSubText("${CardTextBuilder.ATTRIBUTION} · Watching")
      .setStyle(NotificationCompat.BigTextStyle().bigText(lines.joinToString("\n")))
      .setContentIntent(open)
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
      .setWhen(System.currentTimeMillis())
      .setShowWhen(true)
      .build()
    return try {
      NotificationManagerCompat.from(ctx).notify(notificationId(mint), n)
      true
    } catch (_: SecurityException) {
      false
    }
  }
}

/** The periodic job. Runs the check on its own thread and tells JobScheduler when it is done. */
class WatchJobService : JobService() {
  @Volatile private var stopped = false

  override fun onStartJob(params: JobParameters): Boolean {
    stopped = false
    Thread({
      try {
        WatchChecker.checkAll(applicationContext, force = false) { stopped }
      } catch (t: Throwable) {
        Log.w(HeadsUpListenerService.TAG, "watch job failed: ${t.javaClass.simpleName}")
      } finally {
        if (!stopped) jobFinished(params, false)
      }
    }, "HeadsUpWatch").start()
    return true
  }

  /** The system stopped us (network lost, quota): stop between tokens and run again later. */
  override fun onStopJob(params: JobParameters): Boolean {
    stopped = true
    return true
  }
}
