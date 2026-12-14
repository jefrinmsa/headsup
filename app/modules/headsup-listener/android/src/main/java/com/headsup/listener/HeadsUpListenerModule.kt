package com.headsup.listener

import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException

private fun factsMap(f: WatchFacts?): Map<String, Any?>? = f?.let {
  mapOf(
    "liquidityUsd" to it.liquidityUsd,
    "priceUsd" to it.priceUsd,
    "mintAuthority" to it.mintAuthority,
    "freezeAuthority" to it.freezeAuthority,
    "top10Pct" to it.top10Pct,
  )
}

private fun watchMap(w: MentionStore.Watch): Map<String, Any?> = mapOf(
  "mint" to w.mint,
  "symbol" to w.symbol,
  "watchedAt" to w.watchedAt.toDouble(),
  "base" to factsMap(w.base),
  "last" to factsMap(w.last),
  "attemptedAt" to w.attemptedAt?.toDouble(),
  "checkedAt" to w.checkedAt?.toDouble(),
  "dataAt" to w.dataAt?.toDouble(),
  "changes" to (if (w.base != null && w.last != null) WatchRules.changes(w.base, w.last).map { it.line } else emptyList()),
)

/** JS API for the listener (TRD §4.1). Never exposes notification text: there is none to expose. */
class HeadsUpListenerModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("HeadsUpListener")

    Events("onMention", "onCard", "onWatchUpdate")

    OnCreate {
      MentionBus.sink = { event, payload -> sendEvent(event, payload) }
    }

    OnDestroy {
      MentionBus.sink = null
    }

    AsyncFunction("getStatus") {
      val ctx = context
      mapOf(
        "listenerEnabled" to NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.packageName),
        "listenerConnected" to MentionBus.listenerConnected,
        "notificationsAllowed" to NotificationManagerCompat.from(ctx).areNotificationsEnabled(),
        "sdkInt" to Build.VERSION.SDK_INT,
        "hiddenPreviewApps" to Prefs.hiddenPreviewApps(context),
        "debugBuild" to Prefs.isDebuggable(ctx),
      )
    }

    Function("openNotificationAccessSettings") {
      val ctx = context
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
          Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
          ComponentName(ctx, HeadsUpListenerService::class.java).flattenToString(),
        )
      } else {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      }
      try {
        ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (_: Exception) {
        ctx.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    Function("openAppDetailsSettings") {
      val ctx = context
      ctx.startActivity(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }

    AsyncFunction("getChatApps") {
      val ctx = context
      val allow = Prefs.allowlist(ctx)
      val pm = ctx.packageManager
      val apps = Prefs.KNOWN_CHAT_APPS.map { (pkg, fallback) ->
        val info = try { pm.getApplicationInfo(pkg, 0) } catch (_: PackageManager.NameNotFoundException) { null }
        mapOf(
          "packageName" to pkg,
          "label" to (info?.loadLabel(pm)?.toString() ?: fallback),
          "installed" to (info != null),
          "enabled" to (pkg in allow),
        )
      }.toMutableList()
      if (Prefs.isDebuggable(ctx)) {
        apps += mapOf("packageName" to Prefs.SHELL_PACKAGE, "label" to "adb shell (debug only)", "installed" to true, "enabled" to (Prefs.SHELL_PACKAGE in allow))
      }
      apps
    }

    AsyncFunction("setAllowlist") { packages: List<String> ->
      Prefs.setAllowlist(context, packages.toSet())
    }

    AsyncFunction("setConfig") { workerUrl: String, wallet: String?, personalise: Boolean ->
      Prefs.setConfig(context, workerUrl, wallet, personalise)
      // The app calls this on start: warm the Worker connection so the first card doesn't pay for it.
      val ctx = context
      Thread({ CardFetcher.warmUp(MentionStore.get(ctx), CardPipeline.workerUrl(ctx)) }, "HeadsUpWarmUp").start()
    }

    AsyncFunction("getMentions") { limit: Int ->
      MentionStore.get(context).mentions(limit)
    }

    AsyncFunction("getNetworkLog") { limit: Int ->
      MentionStore.get(context).networkLog(limit)
    }

    /**
     * Card screen fetch (FR-A4), through the same client and network log as the listener.
     * Invalid tokens are refused here, before any request is made (T18). [refresh] is the card screen's
     * bounded Refresh (C4): the Worker honours it only for a cached card at least 10 min old.
     */
    AsyncFunction("fetchCard") Coroutine { token: String, refresh: Boolean? ->
      val ctx = context
      if (!TokenRule.isValid(token)) {
        mapOf("status" to 400, "body" to null)
      } else {
        val resp = withContext(Dispatchers.IO) { CardPipeline.fetch(ctx, token, refresh == true) }
        mapOf("status" to resp.status, "body" to resp.body)
      }
    }

    /**
     * FR-C5: Android auto-cancels a notification only when its body is tapped, not an action button
     * (Details/Watch/Exit). The card screen calls this on open, so the card is gone however it was opened.
     */
    Function("dismissCard") { token: String ->
      NotificationManagerCompat.from(context).cancel(CardNotifier.notificationId(token))
    }

    /**
     * FR-A6: JS-side requests (Watch: Worker POSTs and devnet RPC calls) go in the same network log.
     * Bounded and plain: the caller passes only paths, token/wallet addresses and RPC method names.
     */
    AsyncFunction("logRequest") { method: String, path: String, query: String, status: Int ->
      if (method != "GET" && method != "POST") return@AsyncFunction
      if (path.length > 200 || query.length > 300 || path.any { it.isISOControl() } || query.any { it.isISOControl() }) return@AsyncFunction
      MentionStore.get(context).logRequest(System.currentTimeMillis(), method, path, query, status)
    }

    /** FR-A3: false when notifications are blocked (nothing was posted). */
    AsyncFunction("postTestNotification") {
      TestNotifier.post(context)
    }

    /**
     * FR-A13: the user watched [mint]. [baseJson] is the card's `facts` at that moment (the comparison
     * baseline); null keeps an existing baseline or takes the first check's facts. Starts the hourly check.
     */
    AsyncFunction("setWatch") { mint: String, symbol: String?, watchedAt: Double, baseJson: String? ->
      if (!TokenRule.isMint(mint)) return@AsyncFunction
      val ctx = context
      MentionStore.get(ctx).upsertWatch(mint, symbol?.let { CardParser.clean(it, 16) }, watchedAt.toLong(), WatchFacts.fromJson(baseJson))
      WatchChecker.reschedule(ctx)
    }

    AsyncFunction("removeWatch") { mint: String ->
      val ctx = context
      MentionStore.get(ctx).removeWatch(mint)
      NotificationManagerCompat.from(ctx).cancel(WatchChecker.notificationId(mint))
      WatchChecker.reschedule(ctx)
    }

    /**
     * Makes the native watches match the app's watch list (JSON array of {mint, symbol, at}): adds the
     * missing ones without a baseline, removes the rest. The app calls it on start.
     */
    AsyncFunction("syncWatches") { json: String ->
      val ctx = context
      val store = MentionStore.get(ctx)
      val arr = try { JSONArray(json) } catch (_: JSONException) { return@AsyncFunction }
      val have = store.watches().map { it.mint }.toSet()
      val keep = mutableSetOf<String>()
      for (i in 0 until arr.length()) {
        val o = arr.optJSONObject(i) ?: continue
        val mint = o.optString("mint")
        if (!TokenRule.isMint(mint)) continue
        keep += mint
        if (mint !in have) {
          val symbol = if (o.isNull("symbol")) null else o.optString("symbol").let { CardParser.clean(it, 16) }.ifEmpty { null }
          store.upsertWatch(mint, symbol, o.optLong("at", System.currentTimeMillis()), null)
        }
      }
      store.retainWatches(keep)
      WatchChecker.reschedule(ctx)
    }

    /** Watches with the facts then and now, and the changes that hold (the same lines an alert uses). */
    AsyncFunction("getWatches") {
      MentionStore.get(context).watches().map { watchMap(it) }
    }

    /** "Check now": checks every watch, posts alerts for new changes, returns the updated watches. */
    AsyncFunction("checkWatchesNow") Coroutine { ->
      val ctx = context
      val outcome = withContext(Dispatchers.IO) { WatchChecker.checkAll(ctx, force = true) }
      mapOf(
        "busy" to (outcome == null),
        "checked" to (outcome?.checked ?: 0),
        "alerts" to (outcome?.alerts ?: 0),
        "watches" to MentionStore.get(ctx).watches().map { watchMap(it) },
      )
    }

    AsyncFunction("clearData") {
      MentionStore.get(context).clear()
      Prefs.clear(context)
      MentionBus.service?.resetDedupe()
      WatchChecker.cancel(context)
    }
  }
}
