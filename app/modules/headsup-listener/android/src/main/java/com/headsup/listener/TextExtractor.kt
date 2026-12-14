package com.headsup.listener

import android.app.Notification
import android.os.Bundle

/**
 * Builds the one string the Detector sees (DETECTION_SPEC §1, FR-L3).
 * The result must never be logged, stored, sent, or passed to JS.
 */
internal object TextExtractor {
  fun extract(extras: Bundle): CharSequence {
    @Suppress("DEPRECATION")
    val messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
    // Only inspect the newest bundle. A previous mint must never mask a new ticker.
    val latest = if (messages == null || messages.isEmpty()) emptyList() else
      listOf((messages.last() as? Bundle)?.getCharSequence("text"))
    return currentPreview(latest) {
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
