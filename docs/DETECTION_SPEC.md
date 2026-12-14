# Heads Up: Detection Specification

The exact rules the Kotlin `Detector`, `Dedupe` and allowlist implement. The corpus `corpus/messages.jsonl` tests them (T1–T3). If you change a rule, update this file and the corpus in the same commit.

## 1. Input

For Android MessagingStyle with a nonempty EXTRA_MESSAGES array, inspect the newest message, plus any of the previous four sent within 10 seconds before it, because chat apps bundle messages that arrive close together into one update. Each message is checked on its own, so an address in one never masks a ticker in another. Older unread messages and the title are not used. If the newest message is empty (preview hidden), nothing is read. Optional synthetic corpus field `messages` models that array in chronological order, one minute apart.

Otherwise join EXTRA_TITLE, EXTRA_TEXT, EXTRA_BIG_TEXT and EXTRA_TEXT_LINES with spaces. Each string is capped at 4,000 characters, passed to `Detector.detect(text)`, and then goes out of scope. **No other use of the text is allowed.**

## 2. Contract addresses (mints)

1. **Candidate regex:** `(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])`
   - The base58 alphabet excludes `0`, `O`, `I` and `l`.
   - The lookarounds stop it matching inside longer base58 runs, such as 87–88 character transaction signatures.
2. **Validation:** `Base58.decode(candidate)` must return exactly **32 bytes**. Otherwise discard.
3. **Denylist** (never emitted; well-known non-token programs and system accounts):
   - `11111111111111111111111111111111` (System Program)
   - `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` (Token Program)
   - `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` (Token-2022)
   - `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` (Associated Token)
   - `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` (Memo)
   - `ComputeBudget111111111111111111111111111111`
4. **Wallet-vs-mint ambiguity:** a 32-byte key can be a wallet, not a mint. The Worker returns `unknown` for keys with no token info and no pools, so the user sees one "No market data found" card per hour at most. No on-device distinction is attempted.
5. **Order:** emit mints in order of first appearance, at most **3 per notification**.

## 3. Tickers

1. **Regex:** `(?<![A-Za-z0-9])\$([A-Za-z][A-Za-z0-9]{1,9})(?![A-Za-z0-9])`
   - A letter must come first, which excludes `$100` and `$5k`.
2. **Normalise:** uppercase, keeping the `$` (`$wif` → `$WIF`).
3. **Default denylist** (configurable in Prefs): `$SOL`, `$USDC`, `$USDT`, `$USD`, `$BTC`, `$ETH`, `$EUR`. These are too common and aren't long-tail.
4. **Only if no mint is found:** if a notification contains a valid mint, skip its tickers (the mint is unambiguous).
5. At most **2 tickers per notification**.

## 4. Dedupe and flood control

| Rule | Value |
|---|---|
| Per-token window | A token emits at most once per **60 min** (key = token string; the map lives in Prefs, entries older than 2 h are pruned) |
| Per-package flood cap | At most **3** card requests per rolling **60 s** per source package |
| Queue | Excess tokens are queued (FIFO, max **20**, drop oldest) and drained once a minute under the cap |
| Offline | If a fetch fails due to no network, keep it in the queue for up to **15 min**, then mark it `error` |
| Test notification | Bypasses dedupe (always emits) |

## 5. Sources

### 5.1 Allowlist rules

- Only packages in the user's allowlist are processed.
- Heads Up's own package is ignored, except notifications with extra `headsup_test = true`.
- **Debug builds only:** `com.android.shell` is accepted, so `adb shell cmd notification post …` works for testing.
- Never offered: banking, authenticator and SMS-OTP apps (they aren't in the known list, and custom additions are not supported in v1).

### 5.2 Known chat packages (shown in the source picker; need `<queries>` entries)

| App | Package |
|---|---|
| Telegram | `org.telegram.messenger` |
| Telegram (web build) | `org.telegram.messenger.web` |
| Telegram X | `org.thunderdog.challegram` |
| WhatsApp | `com.whatsapp` |
| WhatsApp Business | `com.whatsapp.w4b` |
| Discord | `com.discord` |
| X | `com.twitter.android` |
| Signal | `org.thoughtcrime.securesms` |
| Google Messages | `com.google.android.apps.messaging` |
| Slack | `com.Slack` |

**Known limitation (Google Messages on Android 15).** On the API 35 emulator with Android System Intelligence, every incoming SMS notification is marked sensitive (`mSensitiveContent=true` in `dumpsys notification`), and Android delivers it to third-party listeners with the text removed. Heads Up then sees no text and counts it as a hidden preview. On Android 15 and later Home says "Android hides SMS text from other apps" and that no setting changes it (`app/lib/preview-hint.ts`); for other chat apps it still says "Message previews look hidden" and asks to turn previews on. Notifications from other apps that contain an address or `$TICKER` were not marked (checked 12 Dec 2026 with a debug build: address card in 1.1 s, `$BONK` candidates in 0.3 s). Heads Up does not and cannot work around this protection.

```xml
<!-- modules/headsup-listener/android/src/main/AndroidManifest.xml (excerpt) -->
<queries>
  <package android:name="org.telegram.messenger" />
  <package android:name="org.telegram.messenger.web" />
  <package android:name="org.thunderdog.challegram" />
  <package android:name="com.whatsapp" />
  <package android:name="com.whatsapp.w4b" />
  <package android:name="com.discord" />
  <package android:name="com.twitter.android" />
  <package android:name="org.thoughtcrime.securesms" />
  <package android:name="com.google.android.apps.messaging" />
  <package android:name="com.Slack" />
</queries>
```

## 6. Reference implementation (Kotlin)

```kotlin
// Base58.kt: no dependencies
object Base58 {
  private const val ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
  private val INDEX = IntArray(128) { -1 }.also { a -> ALPHABET.forEachIndexed { i, c -> a[c.code] = i } }
  fun decode(s: String): ByteArray? {
    if (s.isEmpty()) return ByteArray(0)
    var zeros = 0; while (zeros < s.length && s[zeros] == '1') zeros++
    val b256 = ByteArray(s.length * 733 / 1000 + 1)          // log(58)/log(256) ≈ 0.733
    var length = 0
    for (ch in s) {
      val code = ch.code; if (code >= 128 || INDEX[code] < 0) return null
      var carry = INDEX[code]; var i = 0; var k = b256.size - 1
      while ((carry != 0 || i < length) && k >= 0) { carry += 58 * (b256[k].toInt() and 0xff); b256[k] = (carry % 256).toByte(); carry /= 256; k--; i++ }
      length = i
    }
    var it = b256.size - length; while (it < b256.size && b256[it].toInt() == 0) it++
    return ByteArray(zeros) + b256.copyOfRange(it, b256.size)
  }
}

// Detector.kt: pure
object Detector {
  private val B58 = Regex("(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])")
  private val TICKER = Regex("(?<![A-Za-z0-9])\\$([A-Za-z][A-Za-z0-9]{1,9})(?![A-Za-z0-9])")
  private val DENY_MINTS = setOf("11111111111111111111111111111111", "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
    "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", "ComputeBudget111111111111111111111111111111")
  data class Result(val mints: List<String>, val tickers: List<String>)
  fun detect(text: CharSequence, denyTickers: Set<String> = DEFAULT_DENY_TICKERS): Result {
    val s = if (text.length > 4000) text.subSequence(0, 4000) else text
    val mints = B58.findAll(s).map { it.value }
      .filter { it !in DENY_MINTS && Base58.decode(it)?.size == 32 }.distinct().take(3).toList()
    if (mints.isNotEmpty()) return Result(mints, emptyList())
    val tickers = TICKER.findAll(s).map { "$" + it.groupValues[1].uppercase() }
      .filter { it !in denyTickers }.distinct().take(2).toList()
    return Result(emptyList(), tickers)
  }
  val DEFAULT_DENY_TICKERS = setOf("\$SOL", "\$USDC", "\$USDT", "\$USD", "\$BTC", "\$ETH", "\$EUR")
}
```

## 7. Corpus format (`corpus/messages.jsonl`)

One JSON object per line:

```json
{"id":"m001","source":"org.telegram.messenger","text":"new gem EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm sending now","expect":{"mints":["EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"],"tickers":[]}}
```

| Field | Meaning |
|---|---|
| `text` | Synthetic message text (never real user data) |
| `expect.mints` | Exact expected mints, in order |
| `expect.tickers` | Exact expected tickers (only checked when no mints) |
| `note` | Optional: why the case exists |

Kotlin test (`DetectorCorpusTest`): for every line, `Detector.detect(text)` must equal `expect`. Targets: 0 false positives, ≥ 98% recall. The corpus has 114 cases (the test requires at least 100, per IMPLEMENTATION_PLAN M2.4): link shapes (pump.fun, dexscreener, birdeye, solscan, jup.ag, query values), markdown and code formatting, multi-line call templates, the 4,000-character cap, look-alikes (signatures, Bitcoin and EVM addresses, UUIDs) and ticker edge cases. Mints from m041 on are synthetic keys, apart from a few well-known ones (WIF, BONK, JUP, USDC, wSOL). Keep adding real-world shapes as they appear.
