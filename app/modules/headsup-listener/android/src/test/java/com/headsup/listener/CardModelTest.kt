package com.headsup.listener

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Contract tests: real Worker responses (recorded 11 Dec from workers.dev) → parsed card → notification text. */
class CardModelTest {
  private val wif = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"
  private val risky = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU"

  private fun fixture(name: String): String =
    javaClass.classLoader!!.getResource("cards/$name")!!.readText()

  private fun parse(token: String, name: String) = CardParser.parse(token, 200, fixture(name))

  // --- Format: must match worker/src/format.ts (worker/test/unit.spec.ts uses the same values) ---

  @Test fun usdMatchesWorker() {
    assertEquals("\$812", Format.usd(812.0))
    assertEquals("\$6.1k", Format.usd(6100.5))
    assertEquals("\$25k", Format.usd(25_000.0))
    assertEquals("\$3.3M", Format.usd(3_294_629.74))
    assertEquals("\$1.3B", Format.usd(1_250_000_000.0))
    assertEquals("\$0.42", Format.usd(0.42))
    assertEquals("\$10k", Format.usd(9_999.0))
    assertEquals("\$0", Format.usd(0.0))
    assertEquals("−\$4.2M", Format.usd(-4_210_000.0))
  }

  // --- Parsing ---

  @Test fun parsesLiveCard() {
    val c = parse(wif, "card_wif.json") as CardResult.Card
    assertEquals("card", c.status)
    assertEquals("WIF", c.symbol)
    assertEquals(listOf("Liquidity \$3.3M", "Pool 3.1 y old", "Top 10 hold 45%", "−1.6% in 24 h"), c.lines)
    assertFalse(c.held)
  }

  @Test fun parsesLiveCandidatesInWorkerOrder() {
    val c = parse("\$BONK", "candidates_bonk.json") as CardResult.Candidates
    assertEquals(2, c.candidates.size)
    assertEquals("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", c.candidates[0].mint)
    assertTrue(c.candidates[0].listed)
    assertFalse(c.candidates[1].listed)
  }

  @Test fun parsesUnknownAndError() {
    val u = parse("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin", "unknown.json") as CardResult.Unknown
    assertEquals("No market data found for this address", u.message)
    val e = parse(wif, "error_429.json") as CardResult.Error
    assertEquals(12, e.retryAfterS)
  }

  @Test fun badResponsesBecomeErrorCards() {
    assertTrue(CardParser.parse(wif, 0, null) is CardResult.Error)       // no response (timeout, offline)
    assertTrue(CardParser.parse(wif, 500, "{}") is CardResult.Error)
    assertTrue(CardParser.parse(wif, 400, "{\"error\":\"invalid_token\"}") is CardResult.Error)
    assertTrue(CardParser.parse(wif, 200, "<html>") is CardResult.Error)
    assertTrue(CardParser.parse(wif, 200, "{\"type\":\"surprise\"}") is CardResult.Error)
    assertTrue(CardParser.parse("\$X1", 200, "{\"type\":\"candidates\",\"candidates\":[]}") is CardResult.Unknown)
  }

  @Test fun requestedTokenIsTheIdentity() {
    // A response naming a different token must not redirect the notification or its deep links.
    val r = CardParser.parse(wif, 200, fixture("card_wif.json").replace(wif, risky))
    assertEquals(wif, r.token)
  }

  @Test fun thirdPartyTextIsCleaned() {
    val body = fixture("card_wif.json").replace("\"WIF\"", "\"W\\u202EIF\\nline2\"")
    val c = CardParser.parse(wif, 200, body) as CardResult.Card
    assertEquals("WIF line2", c.symbol)
  }

  @Test fun candidateWithInvalidMintIsDropped() {
    val body = """{"type":"candidates","token":"${'$'}X","candidates":[{"mint":"notamint","symbol":"X","listed":true}]}"""
    assertTrue(CardParser.parse("\$X", 200, body) is CardResult.Unknown)
  }

  // --- Notification text (API.md §3) ---

  @Test fun cardNotificationText() {
    val t = CardTextBuilder.build(parse(wif, "card_wif.json"), "Telegram")
    assertEquals("\$WIF · Liquidity \$3.3M", t.title)
    assertEquals("Pool 3.1 y old · Top 10 hold 45% · −1.6% in 24 h", t.text)
    assertEquals("Liquidity \$3.3M\nPool 3.1 y old\nTop 10 hold 45%\n−1.6% in 24 h", t.bigText)
    assertEquals("Data by CoinGecko API · from Telegram", t.subText)
  }

  @Test fun warningsStayFirstAndHeldIsPrefixed() {
    val t = CardTextBuilder.build(parse(risky, "card_risky_held.json"), "Telegram")
    assertEquals("\$PEPEX · Liquidity \$6.1k", t.title)
    assertEquals("You hold \$43 · Issuer can freeze tokens · Top 10 hold 93% · Only \$6.1k can be traded", t.text)
    assertTrue(t.bigText.startsWith("You hold \$43 · Issuer can freeze tokens\n"))
  }

  @Test fun cardWithoutSymbolOrPools() {
    val t = CardTextBuilder.build(parse(risky, "card_no_symbol.json"), "Signal")
    assertEquals("7xKXtg…", t.title)
    assertEquals("No trading pools found", t.text)
  }

  @Test fun candidatesNotificationText() {
    val t = CardTextBuilder.build(parse("\$BONK", "candidates_bonk.json"), "Discord")
    assertEquals("2 tokens called \$BONK", t.title)
    assertEquals("Tap to choose", t.text)
    assertEquals(
      "Bonk · DezX…B263 · Liquidity \$188k · on CoinGecko\nBonk · Bonk…hwWY · Liquidity \$1.7M\nTap to choose",
      t.bigText,
    )
    assertEquals("Data by CoinGecko API · from Discord", t.subText)
  }

  @Test fun unknownAndErrorNotificationText() {
    val u = CardTextBuilder.build(parse("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin", "unknown.json"), "Shell")
    assertEquals("9xQeWv… · No market data", u.title)
    assertEquals("Data by CoinGecko API · from Shell", u.subText)
    val e = CardTextBuilder.build(CardParser.parse(wif, 0, null), "Shell")
    assertEquals("EKpQGS… · Couldn't load facts", e.title)
    assertEquals("Couldn't load facts. Tap to retry", e.text)
    assertEquals("from Shell", e.subText) // no data shown, so no data credit
  }

  @Test fun noVerdictWordsInAnyNotification() {
    val forbidden = Regex("\\b(safe|legit|scam|rug|buy|sell|moon|recommend)\\w*", RegexOption.IGNORE_CASE)
    val results = listOf(
      parse(wif, "card_wif.json"), parse(risky, "card_risky_held.json"), parse(risky, "card_no_symbol.json"),
      parse("\$BONK", "candidates_bonk.json"), parse("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin", "unknown.json"),
      CardParser.parse(wif, 0, null),
    )
    for (r in results) {
      val t = CardTextBuilder.build(r, "Telegram")
      for (s in listOf(t.title, t.text, t.bigText, t.subText)) assertNull(s, forbidden.find(s)?.value)
    }
  }

  // --- Token rule (what may be sent to the Worker) ---

  @Test fun tokenRule() {
    assertTrue(TokenRule.isValid(wif))
    assertTrue(TokenRule.isValid("\$WIF"))
    assertFalse(TokenRule.isValid("notatoken"))
    assertFalse(TokenRule.isValid("\$W"))
    assertFalse(TokenRule.isValid("\$WIF&text=hi"))
    assertFalse(TokenRule.isValid(wif + "a"))                       // 45 chars
    assertFalse(TokenRule.isValid("0OIl" + wif.drop(4)))            // non-base58 characters
    assertFalse(TokenRule.isValid("z".repeat(32)))                  // valid base58, but decodes to 24 bytes
  }
}
