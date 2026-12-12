package com.headsup.listener

/** Count failed attempts for rotation, but leave successful check times intact for Home. */
internal fun <T> watchBatch(eligible: List<T>, limit: Int, attemptedAt: (T) -> Long): List<T> =
  eligible.sortedBy(attemptedAt).take(limit)
