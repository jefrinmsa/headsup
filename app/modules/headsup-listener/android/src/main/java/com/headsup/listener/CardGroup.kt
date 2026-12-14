package com.headsup.listener

/** Use active notifications, never saved chat history, to describe the current group. */
internal data class CardGroup(val count: Int, val summaryExists: Boolean) {
  val title: String? get() = when {
    count == 0 || (count == 1 && !summaryExists) -> null
    count == 1 -> "1 token alert"
    else -> "$count token alerts"
  }
}
