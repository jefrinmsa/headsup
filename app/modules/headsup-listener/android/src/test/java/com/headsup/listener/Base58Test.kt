package com.headsup.listener

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class Base58Test {
  @Test
  fun decodesKnownVectors() {
    assertArrayEquals(ByteArray(0), Base58.decode(""))
    assertArrayEquals(byteArrayOf(0), Base58.decode("1"))
    assertArrayEquals(byteArrayOf(0x00, 0x00, 0x01), Base58.decode("112"))
    assertArrayEquals("hello world".toByteArray(), Base58.decode("StV1DL6CwTryKyV"))
    assertArrayEquals(byteArrayOf(0x00, 0x01, 0x02, 0x03), Base58.decode("1Ldp"))
  }

  @Test
  fun solanaKeysAre32Bytes() {
    assertEquals(32, Base58.decode("EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm")?.size)
    assertEquals(32, Base58.decode("11111111111111111111111111111111")?.size)
    assertEquals(32, Base58.decode("So11111111111111111111111111111111111111112")?.size)
  }

  @Test
  fun rejectsNonAlphabetCharacters() {
    assertNull(Base58.decode("0OIl"))
    assertNull(Base58.decode("abc-def"))
    assertNull(Base58.decode("é"))
  }
}
