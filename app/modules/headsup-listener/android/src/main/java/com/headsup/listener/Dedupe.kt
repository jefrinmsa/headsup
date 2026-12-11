package com.headsup.listener

/**
 * Per-token hour window and per-app flood control (FR-L5, FR-L6, DETECTION_SPEC §4).
 * Pure JVM (injectable clock), so the rules are unit-tested without a device.
 * Not thread-safe: call from one thread (the listener's handler thread).
 */
class Dedupe(
  private val clock: () -> Long,
  private val tokenWindowMs: Long = 60 * 60_000L,
  private val perAppMax: Int = 3,
  private val perAppWindowMs: Long = 60_000L,
  private val queueMax: Int = 20,
) {
  enum class Decision { EMIT, QUEUED, DUPLICATE }

  data class Item(val token: String, val sourcePackage: String)

  /** token → last time it was accepted (emitted or queued). Persisted by the caller via [snapshot]/[restore]. */
  private val seen = HashMap<String, Long>()
  private val emitsByApp = HashMap<String, ArrayDeque<Long>>()
  private val queue = ArrayDeque<Item>()

  val queued: Int get() = queue.size

  /** Decides what to do with a detected token. [bypass] is for the in-app test notification. */
  fun offer(token: String, sourcePackage: String, bypass: Boolean = false): Decision {
    val now = clock()
    if (!bypass) {
      val last = seen[token]
      if (last != null && now - last < tokenWindowMs) return Decision.DUPLICATE
    }
    seen[token] = now
    if (bypass || underCap(sourcePackage, now)) {
      recordEmit(sourcePackage, now)
      return Decision.EMIT
    }
    if (queue.size >= queueMax) queue.removeFirst() // drop oldest
    queue.addLast(Item(token, sourcePackage))
    return Decision.QUEUED
  }

  /** Releases queued items that fit under each app's cap now (FIFO). Call about once a minute. */
  fun drain(): List<Item> {
    val now = clock()
    val out = ArrayList<Item>()
    val keep = ArrayDeque<Item>()
    while (queue.isNotEmpty()) {
      val item = queue.removeFirst()
      if (underCap(item.sourcePackage, now)) {
        recordEmit(item.sourcePackage, now)
        out += item
      } else {
        keep.addLast(item)
      }
    }
    queue.addAll(keep)
    return out
  }

  /** Entries younger than 2 h, for persistence across service restarts. */
  fun snapshot(): Map<String, Long> {
    val cutoff = clock() - 2 * tokenWindowMs
    return seen.filterValues { it >= cutoff }
  }

  fun restore(entries: Map<String, Long>) {
    seen.clear()
    val cutoff = clock() - 2 * tokenWindowMs
    for ((token, at) in entries) if (at >= cutoff) seen[token] = at
  }

  fun clear() {
    seen.clear(); emitsByApp.clear(); queue.clear()
  }

  private fun underCap(pkg: String, now: Long): Boolean {
    val times = emitsByApp.getOrPut(pkg) { ArrayDeque() }
    while (times.isNotEmpty() && now - times.first() >= perAppWindowMs) times.removeFirst()
    return times.size < perAppMax
  }

  private fun recordEmit(pkg: String, now: Long) {
    emitsByApp.getOrPut(pkg) { ArrayDeque() }.addLast(now)
  }
}
