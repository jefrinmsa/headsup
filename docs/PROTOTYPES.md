# Heads Up: Prototype Iterations and Checkpoints

We build Heads Up as **8 prototypes**. Each prototype ends with a **checkpoint**: a fixed list of tests that must all pass, plus the evidence to record. **Don't start the next prototype until its checkpoint is signed off.** After Prototype 7, the product is final and submitted.

| | |
|---|---|
| Deadline | 15 Dec 2026, 23:59 UTC (target: submit by 18:00 UTC) |
| Requirements | [TRD](TRD.md) (FR-/NFR- IDs) · Tests: [TEST_PLAN](TEST_PLAN.md) (T-IDs) · Plan: [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md) |
| Evidence | One file per checkpoint in `docs/checkpoints/CP<n>.md` (template at the end of this page) |

## Overview

| # | Prototype | What it proves | Priority | Target date | Checkpoint |
|---|---|---|---|---|---|
| P0 | **Walking skeleton** | Toolchain, template app, wallet signing and the CoinGecko key all work | P0 | 11 Dec | CP0 |
| P1 | **Ears** | The phone hears notifications and finds tokens on the device, without leaking text | P0 | 12 Dec | CP1 |
| P2 | **Brain** | The Worker turns a token into a correct CoinGecko fact card, fast and cached | P0 | 12 Dec | CP2 |
| P3 | **Voice** | Notification in → card notification out, end to end, even with the app closed | P0 | 13 Dec | CP3 |
| P4 | **Hands** | Onboarding, test button, Watch through MWA, Activity: the full judge path | P0 | 13 Dec | CP4 |
| P5 | **Release candidate** | A signed APK on GitHub that a stranger can install and run; README complete | P0 | 14 Dec | CP5 = **submission-ready** |
| P6 | **Holder** | "You hold this", Exit via Jupiter (mainnet), Details screen, mute | P1 | 14 Dec | CP6 |
| P7 | **Final product** | Real-phone proof, polish, demo video, final release, submitted | P0 | 15 Dec | CP7 = **done** |
| P8 | Stretch | FCM held-token alerts, capped buy, dApp Store config | P2 | after submission | none |

**Order and parallel work:**
- P1 and P2 are independent (the phone and the server), so they can be built the same day.
- P3 needs both.
- P6 may be skipped if CP4 isn't signed off by the end of 13 Dec.
- Once CP5 passes, a submittable build always exists. Every later change must keep CP5 green.

```mermaid
flowchart LR
  P0[P0 Skeleton] --> P1[P1 Ears]
  P0 --> P2[P2 Brain]
  P1 --> P3[P3 Voice]
  P2 --> P3
  P3 --> P4[P4 Hands]
  P4 --> P5[P5 Release candidate]
  P5 --> P6[P6 Holder - P1]
  P5 --> P7[P7 Final]
  P6 --> P7
```

## Rules for every checkpoint

1. **All tests listed for the checkpoint pass.** A failing test blocks the checkpoint. If you deliberately waive one, write the reason in the CP file.
2. **Regression:** the previous checkpoints' quick checks (marked ⟲) still pass.
3. **Invariants re-checked every time:**
   - No message text in logs, storage or network.
   - No CoinGecko key in the app.
   - "Data by CoinGecko API" is visible wherever data is shown.
4. **Evidence recorded** in `docs/checkpoints/CP<n>.md`: date, commit hash, results table, screenshots or logs.
5. **Commit and tag:** `git tag cp<n>` after sign-off, so any prototype can be restored.

---

## P0: Walking skeleton

**Goal:** prove every external piece works before writing feature code: Android toolchain, emulator, official template, Fake Wallet signing, CoinGecko key, Cloudflare Worker.

**Build:**
- Android toolchain: JDK 17, SDK, emulator AVD `headsup_api35` with a PIN lock screen ([SETUP](SETUP.md)).
- Fake Wallet installed on the emulator.
- `app/` from `npx solana-mobile@latest create app --template expo-kit-minimal --skip-git`, with app name **Heads Up**, scheme `headsup` and package `com.headsup.seeker`.
- `worker/` scaffolded (hello world), `wrangler dev` running, `.dev.vars` holding `CG_PRO_API_KEY`.
- Repo: `git init`, `.gitignore`, first commit.
- AI tools: Solana Mobile skills, CoinGecko skills, CoinGecko MCP and docs MCP.

**Out of scope:** any Heads Up feature code.

**Checkpoint CP0:**

| # | Test | How | Pass when |
|---|---|---|---|
| 0.1 | Toolchain | `java -version` (17), `adb version`, `emulator -accel-check`, `npx -y solana-mobile@latest doctor` | All OK; acceleration available |
| 0.2 | Emulator ready | `adb devices`; PIN set (`adb shell locksettings get-disabled` → false) | Device listed; lock screen on |
| 0.3 | Template runs | `cd app && npm run android` | Template app opens on the emulator |
| 0.4 | **Wallet connect** | Template account screen → Connect → Fake Wallet approves | Address shown |
| 0.5 | **Wallet sign** | Template "Sign message" and "Sign transaction" with Fake Wallet | Signature shown for each |
| 0.5b | **Wallet e2e** | `cd app && npm run e2e` (Metro running, only Fake Wallet installed) | All flows pass, including decline, internal-error and unsupported-cluster |
| 0.6 | CoinGecko key | `curl -s ".../onchain/networks/solana/tokens/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm/info" -H "x-cg-pro-api-key: $KEY"` | 200 with `mint_authority`, `freeze_authority` fields |
| 0.7 | Worker runs | `cd worker && npx wrangler dev` → `curl localhost:8787` | Responds |
| 0.8 | Emulator → host | In the template app or via `adb shell`, reach `http://10.0.2.2:8787` | Responds |
| 0.9 | Secrets hygiene | `git status` shows no `.dev.vars` or `.env` | Not tracked |

**Evidence:** screenshot of the connect and sign result; explorer link; `doctor` output.

**If it fails:**
- No acceleration (0.1): enable **Windows Hypervisor Platform** in "Turn Windows features on or off" and reboot.
- Wallet times out: check that only one wallet is installed and that the PIN is set.

---

## P1: Ears (listener + detector, no network)

**Goal:** the phone receives notifications from allowlisted apps, finds Solana mints and `$TICKER`s on the device, records mentions without any message text, and shows them in a temporary screen.

**Build:**
- Local Expo module `app/modules/headsup-listener` (Kotlin):
  - `HeadsUpListenerService` (manifest: BIND permission, intent filter, `<queries>` for chat apps) (FR-L1).
  - Allowlist from Prefs; ignore own package unless `headsup_test=true`; accept `com.android.shell` in debug only (FR-L2).
  - `extractText()` (FR-L3); `Detector` + `Base58` ([DETECTION_SPEC](DETECTION_SPEC.md)) (FR-L4).
  - `Dedupe`: 60 min per token, 3/min per package, queue of 20 (FR-L5, L6).
  - `MentionStore` (SQLite `mentions`, `network_log`) (FR-L8).
  - JS API: `getStatus`, `openNotificationAccessSettings`, `openAppDetailsSettings`, `getChatApps`, `setAllowlist`, `getMentions`, `clearData`; event `onMention` (FR-L9); `requestRebind` on disconnect (FR-L10).
- Temporary Home: listener status + live list of mentions.
- JUnit tests: `DetectorCorpusTest` (reads `corpus/messages.jsonl`), `Base58Test`, `DedupeTest` (fake clock).

**Out of scope:** network calls, card notifications, styling.

**Checkpoint CP1:**

| # | Test | How | Pass when |
|---|---|---|---|
| 1.1 | Detector corpus (T1, T2) | `cd app/android && ./gradlew :headsup-listener:testDebugUnitTest` | All 40+ cases green: 0 false positives, all valid mints found |
| 1.2 | Dedupe and flood (T3) | Unit test with a fake clock | Same mint ×5 in 1 h → 1 emit; 6 mints in 10 s → 3 now + 3 queued |
| 1.3 | Listener enabled | `adb shell cmd notification allow_listener com.headsup.seeker/com.headsup.listener.HeadsUpListenerService`; `getStatus()` | `listenerEnabled: true` on Home |
| 1.4 | Mint detected | `adb shell cmd notification post -t "Calls" t1 "gem EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"` | A mention row appears (token, `com.android.shell`, time) within 1 s |
| 1.5 | Ticker detected | Post `"$WIF to the moon"` | Mention `$WIF` |
| 1.6 | Noise ignored | Post `"gm, meet at 10:30, bring $20"` | No mention |
| 1.7 | Allowlist enforced (T5) | Remove the shell from the allowlist; post again | No mention |
| 1.8 | **No text stored** (T6, part 1) | `adb shell run-as com.headsup.seeker sqlite3 databases/headsup.db ".schema"` + `select * from mentions` | No text, title or conversation columns or values |
| 1.9 | **No text logged** | `adb logcat -d -s HeadsUp` after 1.4 | Only token + package appear; the word "gem" never appears |
| 1.10 | Survives app close (T19, part 1) | Swipe the app away; post again; reopen | New mention recorded while closed |
| ⟲ | CP0 quick | Wallet connect still works | ✓ |

**Evidence:** test report summary; screenshot of the mentions list; logcat excerpt showing no text.

---

## P2: Brain (Worker card builder)

**Goal:** `GET /v1/card?token=` returns a correct, fast, cached CoinGecko fact card for mints, candidates for tickers, and clean `unknown` or `error` cards otherwise.

**Build ([API.md](API.md)):**
- `validate.ts`: token, wallet and amount rules; unknown-param rejection (FR-W1).
- `coingecko.ts`: token info + token pools in parallel; search pools for tickers; 2 s timeouts (FR-W2, W3, W5). **First, check the field names with the CoinGecko MCP** and update API.md if they differ.
- `card.ts`: facts, plain lines (warnings first), formatting, forbidden-words guard.
- KV cache (`card:`, `cands:`; 1 h) with `cache: hit|miss`; `/health` counters (FR-W4, W6).
- Vitest with recorded fixtures (liquid token, fresh token with freeze authority, unknown address).
- Deploy to `*.workers.dev` with `wrangler secret put CG_PRO_API_KEY`.

**Out of scope:** personalisation, details, Jupiter.

**Checkpoint CP2:**

| # | Test | How | Pass when |
|---|---|---|---|
| 2.1 | Unit tests | `cd worker && npm test` | Green (validation, card builder, candidates, cache, errors) |
| 2.2 | Mint card | `curl "$W/v1/card?token=EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"` | `type: card`, symbol WIF, liquidity/age/authorities filled, attribution present |
| 2.3 | Ticker candidates (T7) | `curl "$W/v1/card?token=%24WIF"` | `type: candidates`, ≤ 3, sorted by liquidity |
| 2.4 | Unknown | Random valid 32-byte address | `type: unknown` |
| 2.5 | Validation (T13) | Bad token; extra param `&text=hi`; 45-char base58 | 400 each |
| 2.6 | Forbidden words (T14) | Unit test over fixtures | No "safe/legit/scam/rug/buy/sell/moon/recommend" |
| 2.7 | Cache (T15) | Same mint twice; `/health` | miss then hit; counters move |
| 2.8 | Latency | 10 cold mints, then the same 10 warm (`curl -w "%{time_total}"`) | Cold p95 ≤ 3.5 s; warm p95 ≤ 0.3 s |
| 2.9 | Upstream failure (T16) | Unit test with a mocked 429/timeout | 200 `type: error` + `retry_after_s` |
| 2.10 | Key hygiene | `git grep -n "CG-"` in the repo | No key anywhere |

**Evidence:** curl outputs (cards for 3 tokens), latency table, test summary, deployed URL.

---

## P3: Voice (end-to-end card notification)

**Goal:** a token in a chat notification produces a Heads Up card notification within 3 s, fetched and posted **natively** (works when the app is closed), with deep links into a basic card screen.

**Build:**
- `CardFetcher` (OkHttp, timeouts of 2.5 s + 1 retry, writes `network_log`) (FR-C1, C2).
- `CardNotifier`: channel `cards`; title/text/big text/subtext with "Data by CoinGecko API · from <App>"; content + action PendingIntents `headsup://card/<token>[?action=watch|exit]`; id = hash(token) (FR-C3–C5).
- Pipeline in the service: Detector → Dedupe → fetch → notify → record latency (FR-L7).
- `setConfig({ workerUrl })` from `EXPO_PUBLIC_WORKER_URL`; debug cleartext allowed only to `10.0.2.2`.
- POST_NOTIFICATIONS request (temporary button is fine) (FR-C6).
- `app/app/card/[token].tsx`: fetch via `lib/worker.ts`; render card, candidates, unknown and error, with attribution (FR-A4, A8).

**Out of scope:** onboarding polish, wallet actions.

**Checkpoint CP3:**

| # | Test | How | Pass when |
|---|---|---|---|
| 3.1 | **E2E card** | adb post with the WIF mint | Heads Up card notification shows liquidity, age, authorities and attribution |
| 3.2 | **Latency (T4)** | 20 posts of cached mints; read `card_latency_ms` from `getMentions` | p95 ≤ 3 s cached; ≤ 5 s uncached |
| 3.3 | **App closed (T19)** | Swipe the app away; post | Card still appears |
| 3.4 | Candidates notification | Post `$WIF` | "N tokens called $WIF. Tap to choose"; tap opens the candidates screen |
| 3.5 | Deep links (T17, T18) | `adb shell am start -a android.intent.action.VIEW -d "headsup://card/<mint>?action=watch"`; also `headsup://card/notatoken` | First opens the card screen; second shows "Invalid token" and sends no request |
| 3.6 | **Privacy on the wire (T6)** | Inspect `getNetworkLog()` + Worker dev logs during 3.1–3.4 | Every query matches `^token=[^&]+(&wallet=[^&]+)?$`; no message text anywhere |
| 3.7 | Error card | Stop the Worker; post a new mint | "Couldn't load facts. Tap to retry" card; mention status `error` |
| 3.8 | No duplicate cards | Post the same mint 3× in a minute | One card (dedupe); the notification is replaced, not stacked |
| 3.9 | Notifications denied | Revoke POST_NOTIFICATIONS; post | Mention recorded; Home shows a fix-it hint |
| ⟲ | CP1 1.1, 1.8, 1.9 · CP2 2.2 | | ✓ |

**Evidence:** screen recording of notification → card (shows timing); latency table; network log screenshot.

---

## P4: Hands (onboarding, Watch, Activity: the full judge path)

**Goal:** a judge with a fresh emulator can go from first launch to a card and a signed Watch memo in under 3 minutes, without adb.

**Build:**
- Onboarding (FR-A1):
  - What it does + privacy promise.
  - Permissions with live status: POST_NOTIFICATIONS, notification access, and the **restricted-settings guide with a screenshot**.
  - Apps picker (`getChatApps`, `setAllowlist`) (FR-A2).
  - Connect wallet (optional).
- **Send test notification** (native `postTestNotification`, MessagingStyle, extra `headsup_test=true`) (FR-A3).
- **Watch:**
  - Memo `headsup:watch:<mint>` via `@solana-program/memo` + `useSeekerWallet().sendTransactions` on devnet.
  - **Fee:** Fake Wallet's account starts with 0 SOL, and the public devnet RPC faucet is **closed** (`requestAirdrop` returns 410, verified at CP0). So **the Worker pays the fee**:
    - It holds a devnet fee-payer key, builds the memo transaction with itself as fee payer, and the wallet signs as the memo signer with `signTransactions`.
    - The Worker then co-signs and sends. This works for judges with no airdrop.
    - The key is devnet-only and a Worker secret (`DEVNET_FEE_PAYER_KEY`).
    - Fund the fee payer once via faucet.solana.com.
    - The Worker sponsors only memo transactions that match `headsup:watch:<mint>`, rate-limited.
  - Record it as ADR-008 in DECISIONS.md.
  - Explorer link (`?cluster=devnet`).
  - Watchlist in AsyncStorage (FR-A5).
- **Activity:** mentions + network log + Clear data (FR-A6).
- **Home:** status banner, recent cards, test button, cluster badge.
- **Settings:** apps, personalise toggle (stored, used in P6), privacy policy link.
- Attribution component on every data view (FR-A8).
- Copy pass: plain words, no verdicts.

**Out of scope:** Exit, Details chart, mainnet.

**Checkpoint CP4:**

| # | Test | How | Pass when |
|---|---|---|---|
| 4.1 | **Judge path (T10, debug build)** | Wipe the emulator data (or a new AVD with PIN + Fake Wallet); install the debug build; follow the README judge path **without adb** | First card < 3 min after first launch; every step self-explanatory |
| 4.2 | Restricted settings flow | Install the APK by drag-and-drop (or download), not adb; try enabling access | The guide matches what Android shows; access can be granted |
| 4.3 | **Watch (T8)** | Card → Watch → approve in Fake Wallet | Devnet memo confirmed; explorer shows `headsup:watch:<mint>`; watchlist updated |
| 4.4 | Wallet failure paths | In Fake Wallet: decline; simulate an internal error | The app shows a clear message, stays usable, no crash |
| 4.5 | Activity | Open after 4.1 | Mentions listed (no text); network log shows only token strings; Clear works |
| 4.6 | Attribution (T21) | Visit Home, card, candidates | "Data by CoinGecko API" visible on each |
| 4.7 | Permission-denied states (T20) | Deny notifications; disable the listener | Home shows a precise fix-it for each |
| 4.8 | Copy review | Read every screen and the card | No verdict words; newcomer-readable |
| 4.9 | Accessibility smoke | TalkBack on the card screen | Card facts read out in order |
| ⟲ | CP3 3.1, 3.3, 3.6 · CP1 1.1 | | ✓ |

**Evidence:** screen recording of the full judge path with a visible clock; explorer link of the Watch memo.

---

## P5: Release candidate (submission-ready)

**Goal:** a signed release APK on GitHub that a stranger can install and run; README and docs complete. From here on, a valid submission always exists.

**Build:**
- Release keystore (outside git) and signing config; `./gradlew assembleRelease` (or EAS fallback) ([SETUP §7](SETUP.md#7-release-apk)).
- Release build points at the deployed Worker over HTTPS (no cleartext).
- README:
  - Screenshots (card, candidates, details/card screen, activity).
  - Judge path.
  - Env table.
  - "How Coingecko API is used" and "How Solana Mobile is used".
  - Privacy summary.
- `docs/PRIVACY.md` linked in the app.
- GitHub repo public. Release `v1.0.0-rc` with the APK + SHA-256 (**ask before publishing**).

**Checkpoint CP5:**

| # | Test | How | Pass when |
|---|---|---|---|
| 5.1 | **No key in the APK (T11)** | Unzip the APK; grep for `CG-` and the literal key | No match |
| 5.2 | **Clean install from GitHub (T10, release)** | New AVD; download the APK from the release page; run the judge path | Passes in < 3 min |
| 5.3 | HTTPS only | Release build against the deployed Worker; check `network_log` URLs | All `https://` |
| 5.4 | Checksum | `sha256sum` matches the value in the release notes | ✓ |
| 5.5 | README review | Walk through every section as a judge | Required sections present: setup, `.env.example`, How Coingecko API is used, How Solana Mobile is used, screenshots |
| 5.6 | Requirements checklist | [SUBMISSION §1](SUBMISSION.md#1-hackathon-requirements-checklist) | Rows 1–8 ✓ |
| 5.7 | Size | APK size | ≤ 60 MB (else split ABIs) |
| ⟲ | CP4 4.1, 4.3 on the release build | | ✓ |

**Evidence:** release URL, checksum, screen recording of install + judge path from the release.

> **Safety net:** if anything later goes wrong, this release plus a quick video is a complete submission.

---

## P6: Holder (P1 features)

Start only if CP5 is signed off **and** there's at least half a day before 15 Dec 12:00 UTC. Otherwise skip to P7.

**Goal:** personal cards and the real-value action. "You hold $X", Exit to USDC through Jupiter on mainnet, Details with chart, mute and hidden-preview hints.

**Build:**
- Worker:
  - Personalisation via wallet balances (`bal:<wallet>`, 10 min) merged into the card (FR-W7).
  - `/v1/token/:mint/details` (pools, 24 h OHLCV, liquidity events only for PumpSwap/Meteora DAMM v2 pools) (FR-W8).
  - `/v1/quote/exit` and `/v1/execute` proxying Jupiter `/swap/v2/order` and `/execute` (FR-W9).
  - Per-IP rate limit (FR-W10).
- App:
  - Personalise opt-in → `setConfig({ wallet })` (FR-A7).
  - Mainnet cluster in `AppConfig.networks` + cluster switch (FR-A9).
  - Provider `signTransactions` via `SeekerConnect.signTransactions`.
  - Exit sheet: quote → confirm → sign → execute → explorer (FR-A10).
  - Details screen with chart (FR-A11).
  - Per-app mute (FR-A12).
- Native: hidden-preview counter + hint (FR-L11).

**Checkpoint CP6:**

| # | Test | How | Pass when |
|---|---|---|---|
| 6.1 | "You hold" | Wallet holding a small amount of a token; personalise on; post its mint | Card shows "You hold $X"; the wallet appears in the network log only with personalise on |
| 6.2 | Personalise off | Toggle off; post again | No wallet parameter in requests |
| 6.3 | **Exit (T9)** | Mainnet mode on a phone with Seed Vault or a real wallet; tiny position; card → Exit | Quote shown (output, impact); signed; swap lands; explorer link |
| 6.4 | Exit on devnet | Devnet mode → Exit | Explains that mainnet is required; no request sent |
| 6.5 | No route | Exit on an illiquid token | "No route" with liquidity facts |
| 6.6 | Details | Open any card's details | Chart (24 points), pools; liquidity events or "not available for this DEX" |
| 6.7 | Mute | Mute Telegram; post from it (or simulate) | No mention |
| 6.8 | Rate limit | 70 requests/min from one IP | 429 with `retry_after_s` |
| ⟲ | **Full CP5 on a new release build** (`v1.0.0-rc2`) | | ✓ |

**Evidence:** Exit explorer link (mainnet), "you hold" screenshot, details screenshot.

---

## P7: Final product (proof, polish, video, submit)

**Goal:** prove it on a real phone with a real chat, polish, record the video, publish the final release and submit.

**Build:**
- Polish from the CP4–CP6 notes (copy, spacing, icon, splash, empty states).
- App icon and name; version `1.0.0`.
- Final release `v1.0.0` (APK + checksum) (**ask before publishing**).
- Demo video ≤ 3 min following [SUBMISSION §3](SUBMISSION.md#3-demo-video-script--3-min).
- README final: screenshots, video link.
- Build-in-public post(s).
- Superteam Earn submission (**ask before submitting**).

**Checkpoint CP7 (definition of "final product"):**

| # | Test | How | Pass when |
|---|---|---|---|
| 7.1 | **Real chat (T12)** | Physical Android phone (or Seeker), Telegram previews on; a second account sends a mint while the phone is locked | Card appears without touching the phone |
| 7.2 | Real ticker | Second account sends "$WIF" | Candidates card |
| 7.3 | Full regression | CP1 1.1 · CP2 2.1–2.3 · CP3 3.1–3.3, 3.6 · CP4 4.1, 4.3 · CP5 5.1–5.5 (· CP6 6.3 if built) | All ✓ on the `v1.0.0` APK |
| 7.4 | Video | Watch it end to end | ≤ 3:00; shows the passive card, MWA signing, the network log and CoinGecko attribution |
| 7.5 | Submission checklist | [SUBMISSION §1](SUBMISSION.md#1-hackathon-requirements-checklist) | Every row ✓ |
| 7.6 | Links work logged out | Open the repo, release and video in a private browser window | All public |
| 7.7 | Submitted | Superteam Earn confirmation | Before 15 Dec 23:59 UTC (target 18:00) |

**Evidence:** submission confirmation screenshot, final release URL, video URL.

---

## P8: Stretch (after submission, or if far ahead)

- FCM held-token alerts:
  - Firebase project and `google-services.json`.
  - Worker `/v1/devices` + 2-minute cron on liquidity events for covered DEXes.
  - Push opt-in.
- Capped buy: largest size where a Jupiter round trip costs ≤ 3%.
- `dapp-store/config.yaml` and listing assets.

---

## Checkpoint record template (`docs/checkpoints/CP<n>.md`)

```markdown
# CP<n>: <prototype name>

- Date (UTC):
- Commit: <hash>   Tag: cp<n>
- Build: debug | release <version>   Device: <AVD name / phone>   Wallet: Fake Wallet | Mock MWA | Seed Vault
- Worker URL / version:

## Results
| # | Test | Result (✓/✗/waived) | Notes / evidence link |
|---|---|---|---|
| n.1 | | | |

## Regression (⟲)
| Check | Result |
|---|---|

## Invariants
- [ ] No message text in logs/storage/network
- [ ] No CoinGecko key in app/repo
- [ ] Attribution visible on data screens

## Issues found → fixed / deferred
-

## Sign-off
Checkpoint passed: yes / no. Next prototype may start: yes / no.
```
