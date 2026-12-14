package com.headsup.listener

/** One message of a MessagingStyle conversation. [time] is when it was sent, or 0 when unknown. */
internal class ChatLine(val text: CharSequence?, val time: Long)

/** Chat apps put messages that arrive close together into one update, so the last one is not always the only new one. */
internal const val BUNDLE_MS = 10_000L
private const val MAX_LINES = 5

/**
 * The texts to inspect for one notification, oldest first, each checked on its own so that an address in one
 * message never masks a ticker in another. [messages] is in MessagingStyle order (newest last).
 * Older unread messages are left out: they were read when they arrived. A hidden or empty newest message reads
 * as nothing at all; history is never used in its place.
 */
internal fun currentPreviews(messages: List<ChatLine>, fallback: () -> CharSequence): List<CharSequence> {
  val newest = messages.lastOrNull() ?: return listOf(fallback().take(Detector.MAX_TEXT))
  if (newest.text.isNullOrBlank()) return listOf("")
  val bundle = messages.takeLast(MAX_LINES)
    .filter { it === newest || (it.time > 0 && newest.time - it.time in 0..BUNDLE_MS) }
  return bundle.mapNotNull { it.text }.filter { it.isNotBlank() }.map { it.take(Detector.MAX_TEXT) }
}
