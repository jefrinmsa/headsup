# Heads Up: Test Plan

| Level | Tooling | Runs |
|---|---|---|
| Unit (Kotlin) | JUnit via `./gradlew :headsup-listener:testDebugUnitTest` | Every commit touching the module |
| Unit (Worker) | Vitest | Every Worker commit |
| Unit (app) | Vitest (template setup) | Every app commit |
| Instrumented / manual | Emulator + adb + Fake Wallet / Mock MWA | Each gate |
| Release | Release APK on a clean emulator | Before publishing |
| Real device | Physical Android phone (or Seeker) + Telegram | Before the video |

## Test cases

| ID | Level | Case | Steps | Expected | Req |
|---|---|---|---|---|---|
| T1 | Unit (Kotlin) | Detector on corpus | Run `DetectorCorpusTest` over `corpus/messages.jsonl` | Every line matches `expect`. **0 false positives; ≥ 98% recall** on valid mints. | FR-L4 |
| T2 | Unit (Kotlin) | Base58 strings of 32–44 characters that don't decode to 32 bytes | Corpus negatives + generated cases | Rejected | FR-L4 |
| T3 | Unit (Kotlin) | Dedupe + flood | Fake clock: same mint ×5 in 60 min; 6 different mints in 10 s from one package | 1 emit; 3 immediate + 3 queued (drained next minute) | FR-L5, L6 |
| T4 | Instrumented | Latency | `adb shell cmd notification post` with a cached mint, ×20 | Card notification ≤ 3 s p95 (`card_latency_ms`); uncached ≤ 5 s | NFR-1 |
| T5 | Instrumented | Non-allowlisted package | Remove the shell from the allowlist (or use a release build) and post | No mention, no request | FR-L2 |
| T6 | Privacy | Only token strings leave the phone | Run T4, then use Refresh on a mint. In `network_log`, filter to `/v1/card`. Requests must match `^token=[^&]+(&wallet=[^&]+)?(&refresh=1)?$`. Verify the refresh flag appears only for manual mint refresh, and the wallet only with holdings enabled. Check Worker logs (dev) for path, status and duration only. Grep the Kotlin code for `Log.` calls with text variables. | Only the token, opt-in address and optional refresh flag. No chat text. | NFR-2 |
| T7 | Worker | Ticker candidates | `curl /v1/card?token=%24WIF` | `type: candidates`, ≤ 3, sorted by liquidity, no auto-pick | FR-W3 |
| T8 | Wallet | Watch via Fake Wallet / Mock MWA (on a clean release install verify the displayed Worker host and successful package verification before signing) | Card → Watch → approve | Devnet memo `headsup:watch:<mint>` confirmed; explorer link opens; watchlist updated | FR-A5 |
| T9 | Wallet (P1) | Exit on mainnet (small) | Mainnet mode, hold a small amount of a liquid token, card → Exit → approve | Swap lands; signature and explorer link; USDC received | FR-A10 |
| T10 | E2E (judge path) | Fresh emulator, release APK | Wipe → install → onboarding (notifications, notification access incl. restricted settings, apps, connect wallet) → test notification → Watch → Activity | First card < 3 min from first launch; every step works without adb | G3 |
| T11 | Release | No key in the APK | Unzip; grep `CG-` and the literal key | No match | C-5 |
| T12 | Device | Real chat | Second Telegram account sends a mint to the test phone (previews on), phone locked | Card appears without touching the phone | G1 |
| T13 | Worker | Validation | Unknown param, bad token, body on GET, 45-char base58 | 400 each | FR-W1 |
| T14 | Worker | Forbidden words | Card builder over fixtures | No line contains safe/legit/scam/rug/buy/sell/moon/recommend | API §3 |
| T15 | Worker | Cache | Fetch an uncached mint twice. Try `refresh=1` before and after ten minutes, then repeat immediately. Simulate a failed refresh in `worker/test/handler.spec.ts`. | First miss, then hit. Early refresh keeps the timestamp. Successful refresh at ten minutes advances it. Immediate repeat and failed refresh keep the latest cached facts. | FR-W4 |
| T16 | Worker | CoinGecko failure | Mock 429/timeout | 200 `type: error` with `retry_after_s` | FR-W5 |
| T17 | App | Deep links | `adb shell am start -a android.intent.action.VIEW -d "headsup://card/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm?action=watch"` | Details opens with the Watch sheet | FR-A4 |
| T18 | App | Invalid deep link | `headsup://card/notatoken` | Friendly "Invalid token" screen; no request sent | Threat model |
| T19 | Instrumented | Listener after swipe-away | Swipe the app away from recents; post a notification | Card still appears (native pipeline) | ADR-001 |
| T20 | Instrumented | Permission denied paths | Deny POST_NOTIFICATIONS; disable the listener | Home shows a clear fix-it state for each | FR-C6, FR-L10 |
| T21 | App | Attribution | Visit Home, card, candidates, details | "Data by CoinGecko API" visible on each | FR-A8 |
| T22 | Unit (app) | `lib/worker.ts` parsing | Fixtures for each card type | Typed objects; unknown type → error state | FR-A4 |
| T26 | Worker + app | Exit into SKR; `.skr` names | `test/holder.spec.ts` (output=skr pins the SKR mint; unknown output, raw mint, duplicates, SKR→SKR and USDC refused; mismatched Jupiter output → 502); `test/skr.spec.ts` (name, cache incl. negatives, 503 on outage, odd names dropped, validation); `lib/exit.test.ts`, `lib/skr-name.test.ts` | All pass; on mainnet the Exit sheet offers USDC and SKR; Settings shows "alice.skr · 9dyy…dmm" for a wallet with a name | FR-A10, FR-A15 |
| T25 | Worker + app | Seeker check | `test/seeker.spec.ts` (issued payload, real SIWS signature, replayed nonce, signer ≠ address, edited message, expired nonce, RPC down → 503, per-phone allowance shared across wallets, 10 an hour unverified); `lib/seeker.test.ts`; `node worker/scripts/sgt-check.mjs` finds a real holder's SGT and none for an ordinary wallet | All pass; emulator: Settings → Seeker → Verify shows "No Seeker Genesis Token found" (or "isn't available right now" without `MAINNET_RPC_URL`), and Watch still works. On challenge 503, verify no sign-in prompt or verify request, no stale verification badge, and a retry option | FR-A14 |
| T27 | Unit + emulator | Setup recovery | `lib/setup-flow.test.ts`, `lib/with-timeout.test.ts`. On a fresh release install from Downloads: refuse notifications once (stay on the step), refuse again (button becomes **Open notification settings** and opens them); open notification access, get "App was denied access", go back (the restricted-settings steps are already open, both buttons above the screenshot); send the test offline (says facts couldn't load, not "Card ready"), then online | All pass; every step reachable without leaving the guide | FR-A1, FR-A3, FR-C6 |
| T23 | Unit (Kotlin + app) | Watch alert rules | `WatchRulesTest` (thresholds, wording, unknown facts, alert once, forbidden words, card parsing); `lib/watch-alerts.test.ts` | All pass | FR-A13 |
| T24 | Instrumented | Watch alerts | After a successful check go offline and force a check. Verify the previous time remains visible with no newer result. Retry online and verify the warning clears. With alerts blocked, verify Home never claims nothing changed.  Watch a token → Home shows "Waiting for the first check" → **Check now** → "Checked just now"; `adb shell cmd jobscheduler run -f com.headsup.seeker 1213530113` runs the hourly job; Activity lists the `GET /v1/card` per watched mint | Leave Home visible during a scheduled alert and verify the new change appears without navigation. Repeat after leaving and returning to Home. Keep Home selected, background the app, run the job, then resume. Check the new time appears without a duplicate network request. Delay a response, clear data or re-watch the mint, then release the response. Verify no stale alert or comparison and no old attempt timestamp. Upgrade from DB v2 and confirm existing baselines survive. With two tokens watched, go offline, open one card, cancel Stop watching, then confirm it. Verify only that alert and row disappear after restart. Removing the last watch cancels the job. Row shows the moves and check time; the job runs without the app open; only the mint is sent | FR-A13 |

## Fixtures

- `corpus/messages.jsonl`: detector cases (synthetic text only).
- `worker/test/fixtures/*.json`: recorded CoinGecko responses (info, pools, search pools, balances) for one liquid token, one fresh token with freeze authority, and one unknown address. Record them once with the Analyst key and strip nothing sensitive (they're public market data).

## Gate checklist

| Gate | Tests that must pass |
|---|---|
| G1 | Manual adb post → mention row |
| G2 | T1, T2, T3 |
| G3a | T7, T13, T14, T15, T16 |
| G3 | T4 (cached), T17, T19 |
| G4 | T8, T10 (debug build), T20, T21 |
| G5 | T10 (release from GitHub), T11, T6 |
| Pre-video | T12 |

### v1.2.3 notification regression (FR-L3, FR-C5)

Emulator: `app/e2e/tools/chat-sender/build.sh <out-dir>` installs a sender that posts grouped chats to the release build. Results: [V123](checkpoints/V123.md).

Send a mint then a ticker as separate messages in one unread conversation. Verify a new picker, no old mint replay and no fallback from an empty latest message. Send two more distinct tokens, expand the group, open a child and dismiss another. Check the count, the remaining child and final removal. Confirm no summary alert sound, no summary recursion, and no interference with Watch alerts. Repeat on OnePlus with the screen locked and with chat previews hidden. Record only timings and outcomes.
