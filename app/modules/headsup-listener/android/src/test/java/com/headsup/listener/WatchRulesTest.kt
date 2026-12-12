package com.headsup.listener

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** FR-A13: which changes alert, their wording, and when an alert repeats (T23). */
class WatchRulesTest {
  @Test fun failedBatchYieldsToUntriedTokens() {
    val watches = (1..30).toList()
    val failed = watchBatch(watches, 25) { 0L }
    assertEquals(25, failed.size)
    val next = watchBatch(watches, 25) { if (it in failed) 1L else 0L }
    assertEquals((26..30).toList(), next.take(5))
  }

  private val base = WatchFacts(liquidityUsd = 2_000_000.0, priceUsd = 1.0, mintAuthority = false, freezeAuthority = false, top10Pct = 40.0)

  private fun kinds(now: WatchFacts) = WatchRules.changes(base, now).map { it.kind }

  @Test fun noChangeNoAlert() {
    assertEquals(emptyList<WatchChangeKind>(), kinds(base))
    // Small moves stay quiet.
    assertEquals(emptyList<WatchChangeKind>(), kinds(base.copy(liquidityUsd = 1_500_000.0, priceUsd = 1.4, top10Pct = 49.0)))
  }

  @Test fun liquidityDropAtThirtyPercent() {
    val c = WatchRules.changes(base, base.copy(liquidityUsd = 1_100_000.0))
    assertEquals(listOf(WatchChangeKind.LIQUIDITY_DOWN), c.map { it.kind })
    assertEquals("Liquidity fell 45% since you watched (\$2M → \$1.1M)", c[0].line)
    assertEquals(listOf(WatchChangeKind.LIQUIDITY_DOWN), kinds(base.copy(liquidityUsd = 1_400_000.0)))
    assertEquals(emptyList<WatchChangeKind>(), kinds(base.copy(liquidityUsd = 1_400_001.0)))
  }

  @Test fun authoritiesOnlyWhenTheyAppear() {
    val c = WatchRules.changes(base, base.copy(mintAuthority = true, freezeAuthority = true))
    assertEquals(listOf("Issuer can now mint more tokens", "Issuer can now freeze tokens"), c.map { it.line })
    // Already there when watched: nothing new.
    val had = base.copy(mintAuthority = true, freezeAuthority = true)
    assertEquals(emptyList<WatchChange>(), WatchRules.changes(had, had))
    // Unknown before: no change invented from a gap.
    assertEquals(emptyList<WatchChange>(), WatchRules.changes(base.copy(mintAuthority = null), base.copy(mintAuthority = true)))
  }

  @Test fun topTenAndPrice() {
    assertEquals("Top 10 holders now own 52% (was 40%)", WatchRules.changes(base, base.copy(top10Pct = 52.0)).single().line)
    assertEquals("Price is up 60% since you watched", WatchRules.changes(base, base.copy(priceUsd = 1.6)).single().line)
    assertEquals("Price is down 55% since you watched", WatchRules.changes(base, base.copy(priceUsd = 0.45)).single().line)
  }

  @Test fun warningsComeFirst() {
    val c = WatchRules.changes(base, WatchFacts(500_000.0, 3.0, true, false, 70.0))
    assertEquals(
      listOf(WatchChangeKind.MINT_ON, WatchChangeKind.LIQUIDITY_DOWN, WatchChangeKind.TOP10_UP, WatchChangeKind.PRICE_UP),
      c.map { it.kind },
    )
  }

  @Test fun missingFactsAreNeverCompared() {
    val empty = WatchFacts(null, null, null, null, null)
    assertEquals(emptyList<WatchChange>(), WatchRules.changes(base, empty))
    assertEquals(emptyList<WatchChange>(), WatchRules.changes(empty, base))
    assertEquals(emptyList<WatchChange>(), WatchRules.changes(base.copy(liquidityUsd = 0.0, priceUsd = 0.0), base))
  }

  @Test fun alertsOnceUntilTheChangeGoesAway() {
    val dropped = WatchRules.changes(base, base.copy(liquidityUsd = 1_000_000.0))
    assertEquals(1, WatchRules.newAlerts(dropped, emptySet()).size)
    val told = WatchRules.keys(dropped)
    assertEquals(0, WatchRules.newAlerts(dropped, told).size)
    // Recovered, then dropped again: alerts again.
    val recovered = WatchRules.changes(base, base)
    assertEquals(emptySet<String>(), WatchRules.keys(recovered))
    assertEquals(1, WatchRules.newAlerts(dropped, WatchRules.keys(recovered)).size)
  }

  @Test fun keysRoundTrip() {
    val keys = setOf("price_up", "liquidity_down")
    assertEquals("liquidity_down,price_up", WatchRules.encodeKeys(keys))
    assertEquals(keys, WatchRules.decodeKeys("liquidity_down,price_up"))
    assertEquals(emptySet<String>(), WatchRules.decodeKeys(""))
    assertEquals(emptySet<String>(), WatchRules.decodeKeys(null))
  }

  @Test fun noForbiddenWords() {
    val all = WatchRules.changes(base, WatchFacts(100_000.0, 9.0, true, true, 95.0)) +
      WatchRules.changes(base, base.copy(priceUsd = 0.1))
    val forbidden = Regex("\\b(safe|legit|scam|rug|buy|sell|moon|recommend)", RegexOption.IGNORE_CASE)
    all.forEach { assertTrue(it.line, !forbidden.containsMatchIn(it.line)) }
  }

  @Test fun factsJsonRoundTrip() {
    val f = WatchFacts(1234.5, null, true, false, null)
    assertEquals(f, WatchFacts.fromJson(f.toJson()))
    assertNull(WatchFacts.fromJson("not json"))
    assertNull(WatchFacts.fromJson(null))
    // Wrong types become null instead of failing.
    assertEquals(WatchFacts(null, null, null, null, null), WatchFacts.fromJson("""{"liquidity_usd":"lots","mint_authority":"yes"}"""))
  }

  @Test fun parsesOnlyCards() {
    val body = """{"type":"card","token":"x","facts":{"liquidity_usd":3200000,"price_usd":1.92,"mint_authority":false,
      "freeze_authority":false,"top10_pct":45.1},"fetched_at":"2026-12-12T10:04:05.123Z"}"""
    val s = WatchCard.parse(200, body)!!
    assertEquals(3_200_000.0, s.facts.liquidityUsd!!, 0.0)
    assertEquals(false, s.facts.mintAuthority)
    assertEquals(1_797_069_845_000L, s.fetchedAt)
    assertNull(WatchCard.parse(200, """{"type":"candidates","candidates":[]}"""))
    assertNull(WatchCard.parse(200, """{"type":"error","message":"busy"}"""))
    assertNull(WatchCard.parse(500, body))
    assertNull(WatchCard.parse(200, "<html>"))
    assertNull(WatchCard.isoMillis("yesterday"))
  }
}
