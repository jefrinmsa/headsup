package com.headsup.listener

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CardGroupTest {
  @Test fun singleCardStaysStandaloneUntilGrouped() {
    assertNull(CardGroup(1, false).title)
    assertEquals("2 token alerts", CardGroup(2, false).title)
  }

  @Test fun doNotCancelSummaryWhileItHasAChild() {
    assertEquals("1 token alert", CardGroup(1, true).title)
    assertNull(CardGroup(0, true).title)
  }

  @Test fun noFallbackToOldMintWhenNewestIsHidden() {
    assertEquals("", currentPreview(listOf("old", null)) { error("unexpected fallback") })
    assertEquals("new", currentPreview(emptyList()) { "new" })
    assertEquals(Detector.MAX_TEXT, currentPreview(listOf("a".repeat(5000))) { "" }.length)
  }
}
