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

/** JS API for the listener (TRD §4.1). Never exposes notification text: there is none to expose. */
class HeadsUpListenerModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("HeadsUpListener")

    Events("onMention", "onCard")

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
        "hiddenPreviewApps" to emptyList<String>(), // FR-L11 (P1 priority), later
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
     * Invalid tokens are refused here, before any request is made (T18).
     */
    AsyncFunction("fetchCard") Coroutine { token: String ->
      val ctx = context
      if (!TokenRule.isValid(token)) {
        mapOf("status" to 400, "body" to null)
      } else {
        val resp = withContext(Dispatchers.IO) { CardPipeline.fetch(ctx, token) }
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

    AsyncFunction("clearData") {
      MentionStore.get(context).clear()
      Prefs.clear(context)
      MentionBus.service?.resetDedupe()
    }
  }
}
