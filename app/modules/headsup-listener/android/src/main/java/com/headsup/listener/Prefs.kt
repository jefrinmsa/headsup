package com.headsup.listener

import android.content.Context
import android.content.pm.ApplicationInfo
import org.json.JSONObject

/** Small settings store shared by the listener service and the JS module. Holds no message text. */
internal object Prefs {
  private const val FILE = "headsup_listener"
  private const val K_ALLOWLIST = "allowlist"
  private const val K_SEEN = "dedupe_seen"
  private const val K_WORKER_URL = "worker_url"
  private const val K_WALLET = "wallet"
  private const val K_PERSONALISE = "personalise"

  const val SHELL_PACKAGE = "com.android.shell"

  /** DETECTION_SPEC §5.2: the only apps offered as sources. Mirrors the manifest <queries>. */
  val KNOWN_CHAT_APPS: List<Pair<String, String>> = listOf(
    "org.telegram.messenger" to "Telegram",
    "org.telegram.messenger.web" to "Telegram",
    "org.thunderdog.challegram" to "Telegram X",
    "com.whatsapp" to "WhatsApp",
    "com.whatsapp.w4b" to "WhatsApp Business",
    "com.discord" to "Discord",
    "com.twitter.android" to "X",
    "org.thoughtcrime.securesms" to "Signal",
    "com.google.android.apps.messaging" to "Messages",
    "com.Slack" to "Slack",
  )

  private fun sp(ctx: Context) = ctx.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun isDebuggable(ctx: Context): Boolean = (ctx.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0

  /** Allowlist; until the user chooses, all known chat apps (plus the adb shell in debug builds). */
  fun allowlist(ctx: Context): Set<String> {
    val stored = sp(ctx).getStringSet(K_ALLOWLIST, null)
    if (stored != null) return stored.toSet()
    val defaults = KNOWN_CHAT_APPS.map { it.first }.toMutableSet()
    if (isDebuggable(ctx)) defaults += SHELL_PACKAGE
    return defaults
  }

  fun setAllowlist(ctx: Context, packages: Set<String>) {
    val known = KNOWN_CHAT_APPS.map { it.first }.toSet() + (if (isDebuggable(ctx)) setOf(SHELL_PACKAGE) else emptySet())
    sp(ctx).edit().putStringSet(K_ALLOWLIST, packages.filter { it in known }.toSet()).apply()
  }

  /** FR-L2: allowlisted, and the adb shell only ever in debug builds. */
  fun isSourceAllowed(ctx: Context, pkg: String): Boolean {
    if (pkg == SHELL_PACKAGE && !isDebuggable(ctx)) return false
    return pkg in allowlist(ctx)
  }

  fun denyTickers(@Suppress("UNUSED_PARAMETER") ctx: Context): Set<String> = Detector.DEFAULT_DENY_TICKERS

  fun loadSeen(ctx: Context): Map<String, Long> = try {
    val o = JSONObject(sp(ctx).getString(K_SEEN, "{}") ?: "{}")
    o.keys().asSequence().associateWith { o.getLong(it) }
  } catch (_: Exception) {
    emptyMap()
  }

  fun saveSeen(ctx: Context, seen: Map<String, Long>) {
    sp(ctx).edit().putString(K_SEEN, JSONObject(seen as Map<*, *>).toString()).apply()
  }

  fun workerUrl(ctx: Context): String? = sp(ctx).getString(K_WORKER_URL, null)
  fun wallet(ctx: Context): String? = if (sp(ctx).getBoolean(K_PERSONALISE, false)) sp(ctx).getString(K_WALLET, null) else null

  fun setConfig(ctx: Context, workerUrl: String, wallet: String?, personalise: Boolean) {
    sp(ctx).edit().putString(K_WORKER_URL, workerUrl).putString(K_WALLET, wallet).putBoolean(K_PERSONALISE, personalise).apply()
  }

  private fun previewDay() = System.currentTimeMillis() / 86_400_000L

  @Synchronized
  fun recordEmptyPreview(ctx: Context, pkg: String) {
    val settings = sp(ctx)
    val day = previewDay()
    val key = "preview:$pkg"
    val count = if (settings.getLong("$key:day", -1L) == day) settings.getInt(key, 0) else 0
    if (count < 4) settings.edit().putLong("$key:day", day).putInt(key, count + 1).apply()
  }

  fun hiddenPreviewApps(ctx: Context): List<String> {
    val settings = sp(ctx)
    val day = previewDay()
    return KNOWN_CHAT_APPS.filter { (pkg, _) ->
      val key = "preview:$pkg"
      settings.getLong("$key:day", -1L) == day && settings.getInt(key, 0) >= 4 && isSourceAllowed(ctx, pkg)
    }.map { it.second }.distinct()
  }

  /** Clear data. Keeps the allowlist: without it every supported app would be read again, also the muted ones. */
  fun clear(ctx: Context) {
    val settings = sp(ctx)
    val edit = settings.edit().remove(K_SEEN).remove(K_WALLET).remove(K_PERSONALISE)
    settings.all.keys.filter { it.startsWith("preview:") }.forEach { edit.remove(it) }
    edit.apply()
  }
}
