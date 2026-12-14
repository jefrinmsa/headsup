package com.headsup.listener

import android.app.Notification
import android.os.Bundle

/**
 * Builds the strings the Detector sees (DETECTION_SPEC §1, FR-L3).
 * The result must never be logged, stored, sent, or passed to JS.
 */
internal object TextExtractor {
  fun extract(extras: Bundle): List<CharSequence> {
    @Suppress("DEPRECATION")
    val messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
    val lines = messages.orEmpty().map { m ->
      val b = m as? Bundle
      ChatLine(b?.getCharSequence("text"), b?.getLong("time") ?: 0L)
    }
    return currentPreviews(lines) {
      val text = StringBuilder()
      fun add(part: CharSequence?) {
        if (part.isNullOrEmpty() || text.length >= Detector.MAX_TEXT) return
        if (text.isNotEmpty()) text.append(' ')
        text.append(part, 0, minOf(part.length, Detector.MAX_TEXT - text.length))
      }
      add(extras.getCharSequence(Notification.EXTRA_TITLE))
      add(extras.getCharSequence(Notification.EXTRA_TEXT))
      add(extras.getCharSequence(Notification.EXTRA_BIG_TEXT))
      extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.forEach { add(it) }
      text
    }
  }
}
