package com.headsup.listener

import com.headsup.listener.Dedupe.Decision.DUPLICATE
import com.headsup.listener.Dedupe.Decision.EMIT
import com.headsup.listener.Dedupe.Decision.QUEUED
import org.junit.Assert.assertEquals
import org.junit.Test

/** T3: hour window per token, 3/min per app, FIFO queue of 20. */
class DedupeTest {
  private var now = 1_000_000L
  private val d = Dedupe(clock = { now })

  @Test
  fun sameTokenEmitsOncePerHour() {
    val results = (0 until 5).map { now += 10 * 60_000L; d.offer("MINT_A", "app") }
    assertEquals(listOf(EMIT, DUPLICATE, DUPLICATE, DUPLICATE, DUPLICATE), results)
    now += 60 * 60_000L
    assertEquals(EMIT, d.offer("MINT_A", "app"))
  }

  @Test
  fun dedupeIsAcrossApps() {
    assertEquals(EMIT, d.offer("MINT_A", "telegram"))
    assertEquals(DUPLICATE, d.offer("MINT_A", "whatsapp"))
  }

  @Test
  fun floodCapQueuesThenDrains() {
    val results = (1..6).map { now += 1_000L; d.offer("MINT_$it", "app") }
    assertEquals(listOf(EMIT, EMIT, EMIT, QUEUED, QUEUED, QUEUED), results)
    assertEquals(3, d.queued)
    assertEquals(0, d.drain().size) // still inside the 60 s window
    now += 60_000L
    assertEquals(listOf("MINT_4", "MINT_5", "MINT_6"), d.drain().map { it.token })
    assertEquals(0, d.queued)
  }

  @Test
  fun capIsPerApp() {
    repeat(3) { d.offer("T_$it", "telegram") }
    assertEquals(QUEUED, d.offer("T_3", "telegram"))
    assertEquals(EMIT, d.offer("W_0", "whatsapp"))
  }

  @Test
  fun queueDropsOldestBeyondTwenty() {
    repeat(3) { d.offer("FIRST_$it", "app") }
    repeat(25) { d.offer("Q_$it", "app") }
    assertEquals(20, d.queued)
    now += 60_000L
    val drained = d.drain().map { it.token }
    assertEquals(listOf("Q_5", "Q_6", "Q_7"), drained) // Q_0..Q_4 were dropped
  }

  @Test
  fun testNotificationBypassesDedupeAndCap() {
    repeat(3) { d.offer("T_$it", "app") }
    assertEquals(EMIT, d.offer("T_0", "app", bypass = true))
  }

  @Test
  fun snapshotRestoresWindowAndPrunesOldEntries() {
    d.offer("MINT_A", "app")
    now += 3 * 60 * 60_000L
    d.offer("MINT_B", "app")
    val snap = d.snapshot()
    assertEquals(setOf("MINT_B"), snap.keys) // A is older than 2 h
    val d2 = Dedupe(clock = { now })
    d2.restore(snap)
    assertEquals(DUPLICATE, d2.offer("MINT_B", "app"))
    assertEquals(EMIT, d2.offer("MINT_A", "app"))
  }
}
