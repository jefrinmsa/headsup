# CP3: Voice (end-to-end card notification)

| | |
|---|---|
| Date | 11 Dec 2026, 12:44–13:22 IST |
| Commit | tagged `cp3` |
| Device | Emulator `headsup_api35` (Android 15), debug build, dev client + Metro |
| Worker | Deployed `https://heads-up-worker.msajefrin1.workers.dev` (v0.2.0, version `d35415fd`) for 3.1–3.5, 3.8, 3.9, 3.2; local `wrangler dev` via `http://10.0.2.2:8787` for 3.6 (Worker side) and 3.7 |
| Trigger | `adb shell cmd notification post` from `com.android.shell` (debug-only source). Every test used its own token, because a token gets one card per hour (dedupe). |

## Results

| # | Test | Result | Notes / evidence |
|---|---|---|---|
| 3.1 | **E2E card** | ✓ | WIF posted → card in **0.79 s**: title `$WIF · Liquidity $3.3M`, text `Pool 3.1 y old · Top 10 hold 45% · −1.6% in 24 h`, header `Heads Up · Data by CoinGecko API · from Shell`, actions **Details** and **Watch**. `img/cp3_1_wif_card*.png`. **Authorities:** the deployed Worker only wrote authority lines as warnings, so a token with revoked authorities showed nothing about them. Fixed in the Worker: `"Issuer can't mint more or freeze tokens"` when both are false; nothing when either is unknown (34 Worker tests). Verified on a real notification through the local Worker: `Pool 2.1 y old · Issuer can't mint more or freeze tokens · Top 10 hold 32%` (`img/cp3_1_authorities_line.png`). **The deployed Worker needs a redeploy for this line** (awaiting approval). |
| 3.2 | **Latency (T4)** | ✓ | Measured by the app (`mentions.card_latency_ms`, notification received → card posted). **Cached:** 20/20 cards, p50 **0.33 s**, p95 **0.51 s**, max 0.58 s (target ≤ 3 s). **Uncached:** 9/9, p50 **1.26 s**, p95 **1.30 s** (target ≤ 5 s). Six more uncached cards during other tests took 1.06–2.09 s. Raw: `cp3_latency_warm.tsv`, `cp3_latency_cold.tsv`; driver `app/e2e/cp3_latency.sh`. |
| 3.3 | **App closed (T19)** | ✓ | Swiped from recents (0 activities) → card in **2.09 s**. Stronger case: process killed (`kill -9`); Android restarted it about 2 s later (new pid) → card in **1.99 s**. Tapping **Watch** on the closed-app card cold-started the UI straight into the card screen; Back returns to Home. `img/cp3_3_app_closed_card.png`. |
| 3.4 | Candidates notification | ✓ | `$WIF` → `1 token called $WIF · Tap to choose` (today the Worker returns one exact match) → candidates screen: dogwifhat · On CoinGecko · liquidity · pool age · "Heads Up never picks for you" · attribution. `$BONK` → `2 tokens called $BONK`. `img/cp3_4_*.png`. |
| 3.5 | Deep links (T17, T18) | ✓ | `headsup://card/<WIF>?action=watch` → card screen (the Watch sheet is P4). `headsup://card/notatoken` → "Invalid token" screen, and `network_log` gained **0 rows**. Notification **Details** and **Watch** actions open the card. `img/cp3_5_*.png`. |
| 3.6 | **Privacy on the wire (T6)** | ✓ | All **43** `network_log` rows: `GET /v1/card`, query matches `^token=[^&]+(&wallet=[^&]+)?$`. Worker dev logs show only `{"path":"/v1/card","status":200,"ms":…}`. The DB and prefs contain none of the posted words (`gem`, `look`, `Calls`, `Alpha`, `again`, `strong`, `Latency`). The app process's 70 log lines contain none of them (`cp3_logcat_excerpt.txt`). |
| 3.7 | Error card | ✓ | Local Worker stopped → `J8xJDF… · Couldn't load facts`, text `Couldn't load facts. Tap to retry`, subtext `from Shell` (no data, so no data credit). Mention stored as `error`; two log rows with status 0 (request + one retry). Tapping the card opens the error screen with **Retry**; after restarting the Worker, Retry loaded the card. `img/cp3_7_*.png`. Note: the stopped Worker left an orphaned `workerd` holding the port, so the phone saw "accepts, never answers" rather than "refused". Both are status 0 to the app. |
| 3.8 | No duplicate cards | ✓ | WIF ×3 more within a minute → 1 mention, 1 request, 1 notification; 3 `duplicate` decisions. Notification id = hash(token), so a later refresh replaces it. |
| 3.9 | Notifications denied | ✓ | Fresh install (POST_NOTIFICATIONS denied) → mention recorded, card fetched (`card` in 1.24 s), `posted=false`, 0 Heads Up notifications. Home shows "Notifications are off, so cards can't be shown. Tokens are still recorded below." plus an **Allow notifications** button, which opened the system prompt; after Allow, Home shows "Cards can be shown". `img/cp3_home_notif_denied.png`. |
| ⟲ | CP1 1.1 | ✓ | `:headsup-listener:testDebugUnitTest`: 26/26 (Detector corpus, Base58 3, Dedupe 7, **CardModel 15** new). |
| ⟲ | CP1 1.8 | ✓ | Schema unchanged: `mentions(id, token, source_package, detected_at, card_status, card_latency_ms)`, `network_log(id, at, method, path, query, status)`. No text columns. |
| ⟲ | CP1 1.9 | ✓ | See 3.6: no message words in logcat. |
| ⟲ | CP2 2.2 | ✓ | Live WIF card: `type: card`, lines and attribution present. |
| ⟲ | CP0 wallet | ✓ | `npm run e2e` (Fake Wallet): **11/11** (`cp3_regression_e2e.log`). |

## Invariants

| Invariant | Result | How |
|---|---|---|
| No message text in logs, storage or network | ✓ | 3.6 |
| No CoinGecko key in the app | ✓ | Key absent from all 1,325 entries of the debug APK (decompressed), from the 12 MB JS bundle and from git. No `x-cg-pro-api-key` string in the APK. |
| "Data by CoinGecko API" wherever data is shown | ✓ | Card, candidate and unknown notifications (subtext); card screen, candidates screen and Home recent list. Error states show no data and no credit. |
| HTTPS only, except debug → `10.0.2.2`/localhost | ✓ | Debug build with an `http://…workers.dev` URL → refused in 0.2 s, status 0 (platform cleartext policy). `http://10.0.2.2:8787` allowed. Release builds get no network-security config (targetSdk ≥ 28 forbids cleartext); verified at CP5 with the release APK. |

## Built in P3

- **Native** (`app/modules/headsup-listener`):
  - `CardFetcher`: OkHttp 4.9.2 (same as React Native), 2.5 s connect/read timeouts, one logged retry, no silent retries or redirects, one keep-alive client.
  - `CardModel`: pure parser, notification text and `Format.usd` ported from the Worker.
  - `CardNotifier`: channel `cards`, high importance, deep-link PendingIntents, id = hash(token).
  - `CardPipeline`: runs on `Dispatchers.IO` in the listener's process.
  - Module: `fetchCard` (validated natively; ADR-009), `dismissCard`; `clearData` now also resets the in-memory dedupe (closes the CP1 known issue); `onCard` event; DB rows trimmed to 1,000.
- **App:**
  - `lib/worker.ts`: parse and validate; 13 tests including format parity with the Worker.
  - `app/card/[token].tsx`: card, candidates, unknown, error with Retry, invalid.
  - The root layout sends the Worker URL to native on start; `anchor: 'index'` gives cold deep links Home underneath.
  - Home panel: notification permission state, Allow button, tap-through rows with latency.
- **Build:** `plugins/with-debug-network-security.js`, a debug-only network security config.
- **Worker:** revoked-authorities line (local only until the redeploy is approved).

## Issues found → fixed / deferred

1. **Action buttons did not dismiss the card** (Android auto-cancels only on a body tap). Fixed: the card screen calls `dismissCard(token)` on open. Verified: 0 cards left after tapping Watch.
2. **Revoked authorities were invisible on cards.** Fixed in the Worker; **redeploy pending the user's approval**.
3. **The latency script missed the first mint of each run**, because the emulator clock lags the PC clock. Fixed in the script (2-minute margin; the tokens are unique to the run). The app had recorded both cards (0.19 s and 1.30 s).
4. **expo-router `NAVIGATE … '__root'` warning** happened once, on the first notification tap right after a fresh dev bundle load. It did not reproduce in 4 later taps (warm and cold). Mitigated with `unstable_settings.anchor`; recheck in the release build (CP5).
5. **Deferred, OS behaviour:** with 4 or more cards, Android bundles them under a system summary. Tapping the summary opens Home and clears the bundle. Each card works when the bundle is expanded. Consider our own group summary in P4 (the Activity screen lists every card anyway).
6. **Build environment:** real-time antivirus (Reason Cybersecurity) intermittently denies `clang++`/`ld.lld` launches during full C++ rebuilds. Worked around by running ninja per directory; see SETUP troubleshooting.

## Sign-off

Checkpoint passed: **yes**. Every test in the CP3 table and every regression check passed. One follow-up sits outside the checkpoint: the revoked-authorities Worker line goes live only after an approved redeploy (CP3 3.1 passes on what the notification shows: liquidity, age, attribution, and authority facts on the card screen).
