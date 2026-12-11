package com.headsup.listener

/** Base58 (Bitcoin alphabet) decoder. No dependencies, so it stays JVM-testable. */
object Base58 {
  private const val ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
  private val INDEX = IntArray(128) { -1 }.also { a -> ALPHABET.forEachIndexed { i, c -> a[c.code] = i } }

  /** Returns the decoded bytes, or null if [s] contains a character outside the alphabet. */
  fun decode(s: CharSequence): ByteArray? {
    if (s.isEmpty()) return ByteArray(0)
    var zeros = 0
    while (zeros < s.length && s[zeros] == '1') zeros++
    val b256 = ByteArray(s.length * 733 / 1000 + 1) // log(58)/log(256) ≈ 0.733
    var length = 0
    for (ch in s) {
      val code = ch.code
      if (code >= 128 || INDEX[code] < 0) return null
      var carry = INDEX[code]
      var i = 0
      var k = b256.size - 1
      while ((carry != 0 || i < length) && k >= 0) {
        carry += 58 * (b256[k].toInt() and 0xff)
        b256[k] = (carry % 256).toByte()
        carry /= 256
        k--
        i++
      }
      length = i
    }
    var it = b256.size - length
    while (it < b256.size && b256[it].toInt() == 0) it++
    return ByteArray(zeros) + b256.copyOfRange(it, b256.size)
  }
}
