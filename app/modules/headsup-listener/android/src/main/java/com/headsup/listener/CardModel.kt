package com.headsup.listener

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.math.BigDecimal
import java.math.RoundingMode

/** One Worker answer (API.md §2), reduced to what the notification needs. Pure Kotlin, JVM-testable. */
sealed class CardResult {
  abstract val token: String

  /** Value stored in `mentions.card_status`. */
  val status: String
    get() = when (this) {
      is Card -> "card"
      is Candidates -> "candidates"
      is Unknown -> "unknown"
      is Error -> "error"
    }

  data class Card(
    override val token: String,
    val symbol: String?,
    val name: String?,
    val liquidityUsd: Double?,
    val lines: List<String>,
    val held: Boolean,
    val heldValueUsd: Double?,
  ) : CardResult()

  data class Candidates(override val token: String, val candidates: List<Candidate>) : CardResult()
  data class Unknown(override val token: String, val message: String) : CardResult()
  data class Error(override val token: String, val message: String, val retryAfterS: Int?) : CardResult()
}

data class Candidate(val mint: String, val symbol: String, val name: String?, val liquidityUsd: Double?, val listed: Boolean)

/** Which strings may be sent to the Worker as `token` (API.md §1). Same rules as `worker/src/validate.ts`. */
object TokenRule {
  private val TICKER = Regex("^\\$[A-Za-z][A-Za-z0-9]{1,9}$")

  fun isMint(s: String): Boolean = s.length in 32..44 && Base58.decode(s)?.size == 32
  fun isTicker(s: String): Boolean = TICKER.matches(s)
  fun isValid(s: String): Boolean = isMint(s) || isTicker(s)
}

/**
 * Parses a Worker response. Anything unexpected (non-200, bad JSON, unknown type) becomes an
 * [CardResult.Error], so the user always gets a "Couldn't load facts. Tap to retry" card.
 * The requested token is kept as the identity: the response cannot redirect a card to another token.
 */
object CardParser {
  const val ERROR_MESSAGE = "Couldn't load facts"
  private const val MAX_LINES = 5
  private const val MAX_LINE = 120
  private const val MAX_CANDIDATES = 3

  fun parse(requested: String, httpStatus: Int, body: String?): CardResult {
    if (httpStatus != 200 || body.isNullOrBlank()) return CardResult.Error(requested, ERROR_MESSAGE, null)
    return try {
      val o = JSONObject(body)
      when (o.optString("type")) {
        "card" -> {
          val facts = o.optJSONObject("facts")
          val held = o.optJSONObject("held")
          CardResult.Card(
            token = requested,
            symbol = o.str("symbol")?.let { clean(it.removePrefix("$"), 16) }?.takeIf { it.isNotEmpty() },
            name = o.str("name")?.let { clean(it, 40) }?.takeIf { it.isNotEmpty() },
            liquidityUsd = facts?.num("liquidity_usd"),
            lines = strings(o.optJSONArray("lines")).map { clean(it, MAX_LINE) }.filter { it.isNotEmpty() }.take(MAX_LINES),
            held = held != null,
            heldValueUsd = held?.num("value_usd"),
          )
        }
        "candidates" -> {
          val arr = o.optJSONArray("candidates") ?: JSONArray()
          val list = (0 until arr.length()).mapNotNull { i ->
            val c = arr.optJSONObject(i) ?: return@mapNotNull null
            val mint = c.str("mint")?.takeIf { TokenRule.isMint(it) } ?: return@mapNotNull null
            Candidate(
              mint = mint,
              symbol = clean(c.str("symbol") ?: "", 16),
              name = c.str("name")?.let { clean(it, 40) }?.takeIf { it.isNotEmpty() },
              liquidityUsd = c.num("liquidity_usd"),
              listed = c.optBoolean("listed", false),
            )
          }.take(MAX_CANDIDATES)
          if (list.isEmpty()) CardResult.Unknown(requested, "No Solana token called $requested found")
          else CardResult.Candidates(requested, list)
        }
        "unknown" -> CardResult.Unknown(requested, clean(o.str("message") ?: "No market data found", MAX_LINE))
        "error" -> CardResult.Error(
          requested,
          ERROR_MESSAGE,
          if (o.isNull("retry_after_s") || !o.has("retry_after_s")) null else o.optInt("retry_after_s").takeIf { it > 0 },
        )
        else -> CardResult.Error(requested, ERROR_MESSAGE, null)
      }
    } catch (_: JSONException) {
      CardResult.Error(requested, ERROR_MESSAGE, null)
    }
  }

  private fun JSONObject.str(k: String): String? = if (!has(k) || isNull(k)) null else optString(k)
  private fun JSONObject.num(k: String): Double? =
    if (!has(k) || isNull(k)) null else optDouble(k).takeIf { !it.isNaN() && !it.isInfinite() }

  private fun strings(a: JSONArray?): List<String> =
    if (a == null) emptyList() else (0 until a.length()).mapNotNull { i -> if (a.isNull(i)) null else a.optString(i) }

  /** Token metadata is third-party text: strip control characters and newlines, cap the length. */
  internal fun clean(s: String, max: Int): String = buildString {
    for (ch in s) {
      when {
        ch.isISOControl() -> append(' ')                            // newlines, tabs
        Character.getType(ch) == Character.FORMAT.toInt() -> Unit  // bidi overrides, zero-width
        else -> append(ch)
      }
    }
  }.replace(Regex("\\s+"), " ").trim().take(max)
}

/** Display formatting, ported from `worker/src/format.ts` so titles match the card lines exactly. */
object Format {
  private const val MINUS = "−"

  /** Compact USD: $812, $6.1k, $25k, $3.3M, $1.3B, $0.42. */
  fun usd(n: Double): String {
    val abs = Math.abs(n)
    val sign = if (n < 0) MINUS else ""
    for ((size, suffix) in listOf(1e9 to "B", 1e6 to "M", 1e3 to "k")) {
      if (abs >= size) {
        val x = abs / size
        val s = if (x < 10) trimZero(fixed(x, 1)) else Math.round(x).toString()
        return "$sign$$s$suffix"
      }
    }
    if (abs >= 1) return "$sign$${Math.round(abs)}"
    return "$sign$${trimZero(fixed(abs, 2))}"
  }

  /** Same as JS `toFixed`: exact binary value, ties rounded up. */
  private fun fixed(x: Double, digits: Int): String = BigDecimal(x).setScale(digits, RoundingMode.HALF_UP).toPlainString()

  private fun trimZero(s: String): String = s.replace(Regex("\\.0+$"), "").replace(Regex("(\\.\\d*?)0+$"), "$1")
}

data class CardText(val title: String, val text: String, val bigText: String, val subText: String)

/** Notification wording (API.md §3 "Notification mapping"). Facts only: no verdicts. */
object CardTextBuilder {
  const val ATTRIBUTION = "Data by CoinGecko API"
  const val ERROR_TEXT = "Couldn't load facts. Tap to retry"

  fun shortToken(token: String): String = if (token.startsWith("$")) token else token.take(6) + "…"

  fun build(r: CardResult, appLabel: String): CardText {
    val source = "from $appLabel"
    return when (r) {
      is CardResult.Card -> {
        val who = r.symbol?.let { "$$it" } ?: shortToken(r.token)
        val title = if (r.liquidityUsd != null) "$who · Liquidity ${Format.usd(r.liquidityUsd)}" else who
        // The title already carries liquidity, so the "Liquidity $X" line is not repeated. Warnings stay first.
        val rest = r.lines.filterNot { it.startsWith("Liquidity ") }
        val held = if (!r.held) "" else r.heldValueUsd?.let { "You hold ${Format.usd(it)} · " } ?: "You hold this · "
        CardText(
          title = title,
          text = held + rest.take(3).joinToString(" · ").ifEmpty { "Tap for details" },
          bigText = held + r.lines.joinToString("\n").ifEmpty { "Tap for details" },
          subText = "$ATTRIBUTION · $source",
        )
      }
      is CardResult.Candidates -> {
        val n = r.candidates.size
        val rows = r.candidates.joinToString("\n") { c ->
          val label = c.name ?: c.symbol.ifEmpty { "Unnamed" }
          val liq = c.liquidityUsd?.let { "Liquidity ${Format.usd(it)}" } ?: "Liquidity unknown"
          val listed = if (c.listed) " · on CoinGecko" else ""
          "$label · ${c.mint.take(4)}…${c.mint.takeLast(4)} · $liq$listed"
        }
        CardText(
          title = "$n token${if (n == 1) "" else "s"} called ${r.token}",
          text = "Tap to choose",
          bigText = "$rows\nTap to choose",
          subText = "$ATTRIBUTION · $source",
        )
      }
      is CardResult.Unknown -> CardText(
        title = "${shortToken(r.token)} · No market data",
        text = r.message,
        bigText = r.message,
        subText = "$ATTRIBUTION · $source",
      )
      is CardResult.Error -> CardText(
        title = "${shortToken(r.token)} · Couldn't load facts",
        text = ERROR_TEXT,
        bigText = ERROR_TEXT,
        subText = source,
      )
    }
  }
}
