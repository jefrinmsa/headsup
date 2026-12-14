package com.headsup.listener

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** T1/T2: every corpus case must detect exactly the expected mints and tickers. */
class DetectorCorpusTest {
  private fun corpusFile(): File {
    var dir: File? = File("").absoluteFile
    while (dir != null) {
      val f = File(dir, "corpus/messages.jsonl")
      if (f.isFile) return f
      dir = dir.parentFile
    }
    error("corpus/messages.jsonl not found above ${File("").absolutePath}")
  }

  private fun JSONObject.strings(key: String): List<String> {
    val a = getJSONArray(key)
    return (0 until a.length()).map { a.getString(it) }
  }

  @Test
  fun corpusMatchesExpectations() {
    val lines = corpusFile().readLines(Charsets.UTF_8).filter { it.isNotBlank() }
    assertTrue("corpus should have at least 100 cases (M2.4)", lines.size >= 100)
    val failures = mutableListOf<String>()
    var expectedMints = 0
    var foundMints = 0
    var falsePositives = 0
    for (line in lines) {
      val case = JSONObject(line)
      val expect = case.getJSONObject("expect")
      val wantMints = expect.strings("mints")
      val wantTickers = expect.strings("tickers")
      // `messages` models one conversation, a minute between messages, so only the newest is new.
      val lines = if (case.has("messages")) case.strings("messages").mapIndexed { i, m -> ChatLine(m, (i + 1) * 60_000L) } else emptyList()
      val got = Detector.detect(currentPreviews(lines) { case.getString("text") }.single())
      expectedMints += wantMints.size
      foundMints += got.mints.count { it in wantMints }
      falsePositives += got.mints.count { it !in wantMints } + got.tickers.count { it !in wantTickers }
      val ok = got.mints == wantMints && (wantMints.isNotEmpty() || got.tickers == wantTickers)
      if (!ok) failures += "${case.getString("id")}: want mints=$wantMints tickers=$wantTickers, got mints=${got.mints} tickers=${got.tickers}"
    }
    println("corpus: ${lines.size} cases, mints found $foundMints/$expectedMints, false positives $falsePositives")
    assertEquals("false positives", 0, falsePositives)
    assertTrue("failures:\n" + failures.joinToString("\n"), failures.isEmpty())
  }
}
