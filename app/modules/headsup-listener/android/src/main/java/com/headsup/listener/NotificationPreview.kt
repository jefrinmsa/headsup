package com.headsup.listener

/** Android MessagingStyle appends the newest message last. Never revive a hidden or empty message from history. */
internal fun currentPreview(messages: List<CharSequence?>, fallback: () -> CharSequence): CharSequence =
  (if (messages.isEmpty()) fallback() else (messages.last() ?: "")).take(Detector.MAX_TEXT)
