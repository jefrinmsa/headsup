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
}
