package com.headsup.listener

import org.json.JSONException
import org.json.JSONObject
import java.text.ParseException
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/**
 * FR-A13 Watch alerts: the facts a watch compares, and the rules that turn a change into an alert line.
 * Pure Kotlin (org.json only), so it is JVM-testable. Facts, not verdicts: every line states what changed
 * and by how much, never what it means or what to do.
 */
data class WatchFacts(
  val liquidityUsd: Double?,
  val priceUsd: Double?,
  val mintAuthority: Boolean?,
  val freezeAuthority: Boolean?,
  val top10Pct: Double?,
) {
  fun toJson(): String = JSONObject().apply {
    put("liquidity_usd", liquidityUsd ?: JSONObject.NULL)
    put("price_usd", priceUsd ?: JSONObject.NULL)
    put("mint_authority", mintAuthority ?: JSONObject.NULL)
    put("freeze_authority", freezeAuthority ?: JSONObject.NULL)
    put("top10_pct", top10Pct ?: JSONObject.NULL)
  }.toString()

  companion object {
    /** Reads the `facts` shape of the Worker card (API.md §2). Unknown or missing fields become null. */
    fun fromJson(o: JSONObject): WatchFacts = WatchFacts(
      liquidityUsd = o.num("liquidity_usd"),
      priceUsd = o.num("price_usd"),
      mintAuthority = o.bool("mint_authority"),
      freezeAuthority = o.bool("freeze_authority"),
      top10Pct = o.num("top10_pct"),
    )

    fun fromJson(s: String?): WatchFacts? = if (s.isNullOrBlank()) null else try {
      fromJson(JSONObject(s))
    } catch (_: JSONException) {
      null
    }

    private fun JSONObject.num(k: String): Double? =
      if (!has(k) || isNull(k)) null else (opt(k) as? Number)?.toDouble()?.takeIf { !it.isNaN() && !it.isInfinite() }

    private fun JSONObject.bool(k: String): Boolean? = if (!has(k) || isNull(k)) null else opt(k) as? Boolean
  }
}

/** The facts of a fresh Worker answer, or null when it is not a card (candidates, unknown, error, bad JSON). */
object WatchCard {
  data class Snapshot(val facts: WatchFacts, val fetchedAt: Long?)

  fun parse(httpStatus: Int, body: String?): Snapshot? {
    if (httpStatus != 200 || body.isNullOrBlank()) return null
    return try {
      val o = JSONObject(body)
      if (o.optString("type") != "card") return null
      val facts = o.optJSONObject("facts") ?: return null
      Snapshot(WatchFacts.fromJson(facts), isoMillis(if (o.isNull("fetched_at")) null else o.optString("fetched_at")))
    } catch (_: JSONException) {
      null
    }
  }

  /** "2026-12-12T10:04:05.123Z" → epoch ms. Seconds precision is enough for "facts from 12 min ago". */
  fun isoMillis(s: String?): Long? {
    if (s == null || s.length < 19) return null
    val f = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC"); isLenient = false }
    return try {
      f.parse(s.substring(0, 19))?.time
    } catch (_: ParseException) {
      null
    }
  }
}

enum class WatchChangeKind(val key: String) {
  LIQUIDITY_DOWN("liquidity_down"),
  MINT_ON("mint_on"),
  FREEZE_ON("freeze_on"),
  TOP10_UP("top10_up"),
  PRICE_UP("price_up"),
  PRICE_DOWN("price_down"),
}

data class WatchChange(val kind: WatchChangeKind, val line: String)

object WatchRules {
  /** Liquidity fell by at least this share of what it was when you watched. */
  const val LIQUIDITY_DROP = 0.30
  /** Top-10 holder share rose by at least this many percentage points. */
  const val TOP10_POINTS = 10.0
  /** Price moved by at least this share, either way. */
  const val PRICE_MOVE = 0.50

  /**
   * Every rule that holds now, comparing [now] with the facts saved when the token was watched.
   * A fact that is unknown on either side is never compared (no change is invented from a gap).
   * Warnings come first, as on the card.
   */
  fun changes(base: WatchFacts, now: WatchFacts): List<WatchChange> = buildList {
    if (base.mintAuthority == false && now.mintAuthority == true) {
      add(WatchChange(WatchChangeKind.MINT_ON, "Issuer can now mint more tokens"))
    }
    if (base.freezeAuthority == false && now.freezeAuthority == true) {
      add(WatchChange(WatchChangeKind.FREEZE_ON, "Issuer can now freeze tokens"))
    }
    val bl = base.liquidityUsd
    val nl = now.liquidityUsd
    if (bl != null && nl != null && bl > 0 && (bl - nl) / bl >= LIQUIDITY_DROP) {
      add(WatchChange(WatchChangeKind.LIQUIDITY_DOWN, "Liquidity fell ${pct((bl - nl) / bl)} since you watched (${Format.usd(bl)} → ${Format.usd(nl)})"))
    }
    val bt = base.top10Pct
    val nt = now.top10Pct
    if (bt != null && nt != null && nt - bt >= TOP10_POINTS) {
      add(WatchChange(WatchChangeKind.TOP10_UP, "Top 10 holders now own ${Math.round(nt)}% (was ${Math.round(bt)}%)"))
    }
    val bp = base.priceUsd
    val np = now.priceUsd
    if (bp != null && np != null && bp > 0) {
      val move = (np - bp) / bp
      if (move >= PRICE_MOVE) add(WatchChange(WatchChangeKind.PRICE_UP, "Price is up ${pct(move)} since you watched"))
      if (move <= -PRICE_MOVE) add(WatchChange(WatchChangeKind.PRICE_DOWN, "Price is down ${pct(-move)} since you watched"))
    }
  }

  /**
   * Changes worth a notification: the ones that hold now and did not hold at the last alert.
   * A change alerts once; if it stops holding and later holds again, it alerts again.
   */
  fun newAlerts(current: List<WatchChange>, alreadyAlerted: Set<String>): List<WatchChange> =
    current.filter { it.kind.key !in alreadyAlerted }

  fun keys(changes: List<WatchChange>): Set<String> = changes.map { it.kind.key }.toSet()

  fun encodeKeys(keys: Set<String>): String = keys.sorted().joinToString(",")
  fun decodeKeys(s: String?): Set<String> = s?.split(',')?.map { it.trim() }?.filter { it.isNotEmpty() }?.toSet() ?: emptySet()

  /** 0.454 → "45%"; never "0%" for a real change. */
  private fun pct(share: Double): String = "${Math.max(1L, Math.round(share * 100))}%"
}
