package com.headsup.listener

/**
 * Finds Solana mints and $TICKERs in notification text (docs/DETECTION_SPEC.md).
 * Pure: the caller passes the text in and must drop it right after this returns.
 */
object Detector {
  const val MAX_TEXT = 4000
  const val MAX_MINTS = 3
  const val MAX_TICKERS = 2

  private val B58 = Regex("(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])")
  private val TICKER = Regex("(?<![A-Za-z0-9])\\$([A-Za-z][A-Za-z0-9]{1,9})(?![A-Za-z0-9])")

  /** Well-known programs and system accounts: valid 32-byte keys that are never tokens. */
  val DENY_MINTS = setOf(
    "11111111111111111111111111111111",
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
    "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
    "ComputeBudget111111111111111111111111111111",
  )

  val DEFAULT_DENY_TICKERS = setOf("\$SOL", "\$USDC", "\$USDT", "\$USD", "\$BTC", "\$ETH", "\$EUR")

  data class Result(val mints: List<String>, val tickers: List<String>) {
    val tokens: List<String> get() = mints + tickers
    val isEmpty: Boolean get() = mints.isEmpty() && tickers.isEmpty()
  }

  fun detect(text: CharSequence, denyTickers: Set<String> = DEFAULT_DENY_TICKERS): Result {
    val s = if (text.length > MAX_TEXT) text.subSequence(0, MAX_TEXT) else text
    val mints = B58.findAll(s).map { it.value }
      .filter { it !in DENY_MINTS && Base58.decode(it)?.size == 32 }
      .distinct().take(MAX_MINTS).toList()
    // A valid mint is unambiguous, so tickers in the same notification are skipped.
    if (mints.isNotEmpty()) return Result(mints, emptyList())
    val tickers = TICKER.findAll(s).map { "$" + it.groupValues[1].uppercase() }
      .filter { it !in denyTickers }
      .distinct().take(MAX_TICKERS).toList()
    return Result(emptyList(), tickers)
  }
}
