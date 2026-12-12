package com.headsup.listener

import android.content.Context
import android.os.Bundle
import android.util.Log

/**
 * FR-L7: token → Worker → notification → stored status and latency. Runs in the listener's process
 * on Dispatchers.IO, so it works whether or not React Native is running. Takes a token, never text.
 */
internal object CardPipeline {
  /** Used only if the app was never opened to call setConfig (the listener needs the app to be enabled, so rare). */
  const val DEFAULT_WORKER_URL = "https://heads-up-worker.msajefrin1.workers.dev"

  fun workerUrl(ctx: Context): String = Prefs.workerUrl(ctx)?.takeIf { it.isNotBlank() } ?: DEFAULT_WORKER_URL

  /** Raw fetch used by both the pipeline and the card screen (one client, one network log). */
  fun fetch(ctx: Context, token: String, refresh: Boolean = false): CardFetcher.Response =
    CardFetcher.fetch(MentionStore.get(ctx), workerUrl(ctx), token, Prefs.wallet(ctx), refresh)

  /** Fetch, notify, record. [startedAt] is when the notification reached the listener (or left the flood queue). */
  fun run(ctx: Context, mentionId: Long, token: String, sourcePackage: String, startedAt: Long) {
    val store = MentionStore.get(ctx)
    val result = try {
      val resp = fetch(ctx, token)
      CardParser.parse(token, resp.status, resp.body)
    } catch (t: Throwable) {
      Log.w(HeadsUpListenerService.TAG, "card fetch failed: ${t.javaClass.simpleName}")
      CardResult.Error(token, CardParser.ERROR_MESSAGE, null)
    }
    val posted = try {
      CardNotifier.post(ctx, result, CardNotifier.appLabel(ctx, sourcePackage))
    } catch (t: Throwable) {
      Log.w(HeadsUpListenerService.TAG, "card notify failed: ${t.javaClass.simpleName}")
      false
    }
    val latency = System.currentTimeMillis() - startedAt
    store.updateMention(mentionId, result.status, latency)
    if (Prefs.isDebuggable(ctx)) {
      Log.d(HeadsUpListenerService.TAG, "card token=$token status=${result.status} posted=$posted ms=$latency")
    }
    MentionBus.emit("onCard", Bundle().apply {
      putDouble("id", mentionId.toDouble())
      putString("token", token)
      putString("cardStatus", result.status)
      putDouble("cardLatencyMs", latency.toDouble())
      putBoolean("notified", posted)
    })
  }
}
