package com.headsup.listener

import org.junit.Assert.assertEquals
import org.junit.Test

class NotificationPreviewTest {
  private val mint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
  private val now = 1_800_000_000_000L

  private fun read(vararg lines: Pair<String?, Long>): List<String> =
    currentPreviews(lines.map { (text, ago) -> ChatLine(text, now - ago) }) { error("unexpected fallback") }
      .flatMap { Detector.detect(it).tokens }.distinct()

  @Test fun olderUnreadMessagesAreLeftOut() {
    assertEquals(listOf("\$WIF"), read(mint to 60_000L, "New \$WIF" to 0L))
    assertEquals(emptyList<String>(), read(mint to 60_000L, "hello" to 0L))
  }

  @Test fun messagesBundledIntoOneUpdateAreAllRead() {
    assertEquals(listOf(mint), read("CA $mint" to 2_000L, "send it" to 0L))
    assertEquals("an address never masks a ticker", listOf(mint, "\$WIF"), read(mint to 2_000L, "and \$WIF" to 0L))
    assertEquals(listOf(mint), read(mint to BUNDLE_MS, "send it" to 0L))
    assertEquals(emptyList<String>(), read(mint to BUNDLE_MS + 1, "send it" to 0L))
  }

  @Test fun hiddenNewestMessageReadsAsNothing() {
    assertEquals(emptyList<String>(), read(mint to 2_000L, null to 0L))
    assertEquals(emptyList<String>(), read(mint to 2_000L, "  " to 0L))
  }

  @Test fun unknownTimesUseTheNewestOnly() {
    val lines = listOf(ChatLine(mint, 0L), ChatLine("\$WIF", 0L))
    assertEquals(listOf("\$WIF"), currentPreviews(lines) { "" })
    assertEquals(listOf("\$WIF"), currentPreviews(listOf(ChatLine(mint, 0L), ChatLine("\$WIF", now))) { "" })
  }

  @Test fun plainNotificationsUseTheirText() {
    assertEquals(listOf("new"), currentPreviews(emptyList()) { "new" })
    assertEquals(Detector.MAX_TEXT, currentPreviews(listOf(ChatLine("a".repeat(5000), now))) { "" }.single().length)
  }
}
