package com.headsup.listener

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** URLs the native client may request. Only a token (and an opted-in wallet) may ever appear in them. */
class CardFetcherUrlTest {
  private val base = "https://heads-up-worker.msajefrin1.workers.dev"
  private val wif = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"

  @Test fun healthUrlCarriesNothing() {
    assertEquals("$base/health", CardFetcher.healthUrl(base).toString())
    assertEquals("$base/health", CardFetcher.healthUrl("  $base/ ").toString())
    assertNull(CardFetcher.healthUrl(base)!!.encodedQuery)
  }

  @Test fun healthUrlRejectsGarbage() {
    assertNull(CardFetcher.healthUrl("not a url"))
    assertNull(CardFetcher.healthUrl(""))
  }

  @Test fun cardUrlHasOnlyTheToken() {
    assertEquals("$base/v1/card?token=$wif", CardFetcher.cardUrl(base, wif, null).toString())
    assertNull(CardFetcher.cardUrl(base, "notatoken", null))
    // C4: refresh=1 only when asked, and only for mints (tickers have no refreshable cache).
    assertEquals("$base/v1/card?token=$wif&refresh=1", CardFetcher.cardUrl(base, wif, null, refresh = true).toString())
    assertEquals("$base/v1/card?token=%24WIF", CardFetcher.cardUrl(base, "\$WIF", null, refresh = true).toString())
  }
}
