package com.headsup.listener

import android.app.Notification
import android.os.Bundle
import android.os.Parcelable

/**
 * Builds the one string the Detector sees (DETECTION_SPEC §1, FR-L3).
 * The result must never be logged, stored, sent, or passed to JS.
 */
internal object TextExtractor {
  fun extract(extras: Bundle): String {
    val sb = StringBuilder()
    fun add(cs: CharSequence?) {
      if (cs.isNullOrEmpty() || sb.length >= Detector.MAX_TEXT) return
      if (sb.isNotEmpty()) sb.append(' ')
      sb.append(cs)
    }
    add(extras.getCharSequence(Notification.EXTRA_TITLE))
    add(extras.getCharSequence(Notification.EXTRA_TEXT))
    add(extras.getCharSequence(Notification.EXTRA_BIG_TEXT))
    extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.forEach { add(it) }
    @Suppress("DEPRECATION")
    val messages: Array<Parcelable>? = extras.getParcelableArray(Notification.EXTRA_MESSAGES)
    messages?.forEach { (it as? Bundle)?.let { b -> add(b.getCharSequence("text")) } }
    return if (sb.length > Detector.MAX_TEXT) sb.substring(0, Detector.MAX_TEXT) else sb.toString()
  }
}
