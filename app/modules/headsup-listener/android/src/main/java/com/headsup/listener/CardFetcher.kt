package com.headsup.listener

import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * FR-C1/C2: GET {workerUrl}/v1/card?token=<token>[&wallet=<address>][&refresh=1].
 * The only things that ever leave the phone are the token and (when the user opted in) the wallet.
 * One shared client keeps the connection alive, which saves the TCP+TLS setup on every card.
 */
internal object CardFetcher {
  data class Response(val status: Int, val body: String?)

  /** Status written to network_log when no HTTP response arrived (timeout, DNS, refused, cleartext blocked). */
  const val NO_RESPONSE = 0
  private const val TIMEOUT_MS = 2_500L
  private const val RETRIES = 1
  private const val MAX_BODY = 64L * 1024

  private val client: OkHttpClient by lazy {
    OkHttpClient.Builder()
      .connectTimeout(TIMEOUT_MS, TimeUnit.MILLISECONDS)
      .readTimeout(TIMEOUT_MS, TimeUnit.MILLISECONDS)
      .writeTimeout(TIMEOUT_MS, TimeUnit.MILLISECONDS)
      // Our own single retry below is logged; OkHttp's silent retries would not be.
      .retryOnConnectionFailure(false)
      .followRedirects(false)
      .build()
  }

  /**
   * Builds the request URL, or null if the base URL or the token is not acceptable. [refresh] (C4, the card
   * screen's Refresh) asks the Worker to skip a cached card older than 10 min; it applies to mints only.
   */
  fun cardUrl(baseUrl: String, token: String, wallet: String?, refresh: Boolean = false): HttpUrl? {
    if (!TokenRule.isValid(token)) return null
    val base = baseUrl.trim().trimEnd('/').toHttpUrlOrNull() ?: return null
    return base.newBuilder()
      .addPathSegments("v1/card")
      .addQueryParameter("token", token)
      .apply { if (wallet != null && TokenRule.isMint(wallet) && TokenRule.isMint(token)) addQueryParameter("wallet", wallet) }
      .apply { if (refresh && TokenRule.isMint(token)) addQueryParameter("refresh", "1") }
      .build()
  }

  /** {workerUrl}/health, or null if the base URL is not acceptable. Carries no token and no wallet. */
  fun healthUrl(baseUrl: String): HttpUrl? =
    baseUrl.trim().trimEnd('/').toHttpUrlOrNull()?.newBuilder()?.addPathSegments("health")?.build()

  private val warmedFor = AtomicReference<String?>(null)

  /**
   * Opens the connection to the Worker before the first card needs it: DNS, TCP and TLS on a fresh
   * install took up to ~17 s on the emulator (CP5), all charged to the first card. One logged GET /health
   * per process and Worker URL; the pooled connection is then reused by the first card. Blocking: call
   * it off the main thread.
   */
  fun warmUp(store: MentionStore, baseUrl: String) {
    val url = healthUrl(baseUrl) ?: return
    val key = url.toString()
    if (warmedFor.getAndSet(key) == key) return
    val request = Request.Builder().url(url).get().build()
    val status = try {
      client.newCall(request).execute().use { it.code }
    } catch (e: IOException) {
      NO_RESPONSE
    }
    store.logRequest(System.currentTimeMillis(), "GET", url.encodedPath, "", status)
  }

  fun fetch(store: MentionStore, baseUrl: String, token: String, wallet: String?, refresh: Boolean = false): Response {
    val url = cardUrl(baseUrl, token, wallet, refresh) ?: return Response(NO_RESPONSE, null)
    val request = Request.Builder().url(url).get().header("Accept", "application/json").build()
    var attempt = 0
    while (true) {
      try {
        client.newCall(request).execute().use { resp ->
          val body = resp.peekBody(MAX_BODY).string()
          store.logRequest(System.currentTimeMillis(), "GET", url.encodedPath, url.encodedQuery ?: "", resp.code)
          return Response(resp.code, body)
        }
      } catch (e: IOException) {
        store.logRequest(System.currentTimeMillis(), "GET", url.encodedPath, url.encodedQuery ?: "", NO_RESPONSE)
        if (attempt++ >= RETRIES) return Response(NO_RESPONSE, null)
      }
    }
  }
}
