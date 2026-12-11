# Heads Up: Implementation Plan

| | |
|---|---|
| Start | 11 Dec 2026 |
| Submission deadline | **15 Dec 2026, 23:59 UTC**. Target: submit by **15 Dec, 18:00 UTC** |
| Hard external deadline | **CoinGecko Analyst access form: 12 Dec, 23:59 UTC** ([form](https://tally.so/r/4arjxO)) |
| Requirement IDs | [TRD](TRD.md) · Tests: [TEST_PLAN](TEST_PLAN.md) |

## 0. Ground rules

- Build in milestone order. **Don't start P1 before gate G3 passes, or P2 before the submission package (M7) is done.**
- Each milestone ends with a **gate**: a demonstrable check. If a gate fails, fix it before moving on.
- Keep the app runnable at every step. Commit at each green gate.
- Wallet first: connect and sign with Fake Wallet before writing feature code (hackathon advice).

## 1. Milestones overview

| # | Milestone | Priority | Gate (definition of done) |
|---|---|---|---|
| M0 | Environment, key, scaffold, wallet | P0 | **G0:** template app on the emulator; Fake Wallet connect + sign memo works; CoinGecko key claimed |
| M1 | Listener module skeleton | P0 | **G1:** `adb shell cmd notification post …` with a mint creates a row in `mentions` (seen in logcat and Activity) |
| M2 | Detector + dedupe + corpus | P0 | **G2:** `DetectorCorpusTest` green (0 FP, ≥ 98% recall); dedupe and flood tests green |
| M3 | Worker cards | P0 | **G3a:** `curl /v1/card?token=<WIF mint>` returns a card in < 3.5 s cold and < 300 ms warm; tickers return candidates |
| M4 | Native fetch + card notification + deep links | P0 | **G3:** notification → card on the emulator in ≤ 3 s cached; tapping opens `card/[token]` |
| M5 | Onboarding, Watch (MWA), Activity, attribution | P0 | **G4:** fresh emulator judge path (T10) passes in < 3 min |
| M6 | Release APK + README + screenshots | P0 | **G5:** APK from GitHub Releases installs on a clean emulator; T10 and T11 pass |
| M7 | Demo video + submission | P0 | **G6:** video ≤ 3 min uploaded; Superteam Earn submission done |
| M8 | Held + Exit + Details + mute | P1 | **G7:** T9 (small mainnet exit) passes on a phone |
| M9 | FCM alerts, capped buy, dApp Store config | P2 | Optional |

> M8 (P1) items may go between M5 and M6 **only if** G4 passes by the end of 13 Dec.

## 2. Day-by-day schedule

| Day | Date | Focus | End-of-day gate |
|---|---|---|---|
| D0 | 11 Dec | **Claim the CoinGecko key now.** Install Android Studio, SDK and emulator (with PIN). Install Fake Wallet and Mock MWA. AI tools setup. Scaffold the template. Wallet connect + sign. Create the Expo module skeleton and manifest. | G0, plus the module builds |
| D1 | 12 Dec | M1 listener + M2 detector and corpus tests. Start the M3 Worker (`/v1/card` mint path). | G1, G2 |
| D2 | 13 Dec | Finish M3 (tickers, cache, errors). M4 native fetch, notifier, deep links. M5 onboarding + Watch. | G3; G4 if possible |
| D3 | 14 Dec | Finish M5 (Activity, attribution, polish). P1 if G4 passed (held + Exit). M6 release APK, GitHub release, README, screenshots. | G4, G5 |
| D4 | 15 Dec | Real-phone Telegram test (T12). Record and edit the demo video. Final README pass. **Submit by 18:00 UTC.** Leave a 6 h buffer. | G6 |

## 3. Task breakdown

### M0: Environment, key, scaffold, wallet (D0)

| Task | Detail | Done when |
|---|---|---|
| M0.1 | Claim CoinGecko Analyst access ([form](https://tally.so/r/4arjxO)); store the key in a password manager | Key received; `curl /onchain/networks/solana/tokens/<mint>/info` works |
| M0.2 | Install Android Studio (SDK Platform, Build-Tools, Emulator, a Pixel image with an Android 14/15 Google Play image); set `ANDROID_HOME`; add `platform-tools` to PATH | `adb devices` lists the emulator; `npx -y solana-mobile@latest doctor` passes |
| M0.3 | Set a **PIN lock screen** on the emulator (Mock MWA needs one). Install Fake Wallet (`fakewallet-v1-debug.apk` from mobile-wallet-adapter releases) and Mock MWA Wallet. | Both wallets open |
| M0.4 | AI tools: Solana Mobile skills, CoinGecko skills, CoinGecko MCP and docs MCP ([SETUP §4](SETUP.md#4-ai-tools-for-claude-code)) | `claude mcp list` shows both MCP servers |
| M0.5 | Scaffold: `npx solana-mobile@latest create app --template expo-kit-minimal --skip-git` in the repo root; set app name, scheme `headsup`, package `com.headsup.seeker` in `app.json` | `npm run android` launches the template |
| M0.6 | Connect + sign memo with Fake Wallet using the template's account screens | Signature shown (devnet) |
| M0.7 | `git init` at the repo root; `.gitignore` (node_modules, .env, .dev.vars, android/ build outputs, keystores) | First commit |
| M0.8 | Create the local module: `cd app && npx create-expo-module@latest --local headsup-listener` (Kotlin; delete the iOS and web stubs) | `npm run android` still builds |

### M1: Listener skeleton (FR-L1–L3, L8–L10)

| Task | Detail |
|---|---|
| M1.1 | Manifest: service with BIND permission + intent filter; `<queries>` for chat packages ([DETECTION_SPEC §5](DETECTION_SPEC.md#5-sources)) |
| M1.2 | `HeadsUpListenerService.onNotificationPosted`: allowlist check (Prefs), test-extra and debug-shell exceptions, `extractText()` (FR-L3) |
| M1.3 | `MentionStore` (SQLiteOpenHelper): tables `mentions` and `network_log`; insert and query; trim to 1,000 rows |
| M1.4 | Module JS API: `getStatus`, `openNotificationAccessSettings`, `openAppDetailsSettings`, `getChatApps`, `setAllowlist`, `getMentions`, `clearData`; events `onMention` |
| M1.5 | `onListenerDisconnected` → `requestRebind`; status reports enabled listeners |
| M1.6 | Temporary Home screen: status + mentions list |
| **Gate G1** | `adb shell cmd notification allow_listener com.headsup.seeker/com.headsup.listener.HeadsUpListenerService`, then `adb shell cmd notification post -t "Calls" t1 "gem EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"` → a row appears |

### M2: Detector, dedupe, corpus (FR-L4–L6)

| Task | Detail |
|---|---|
| M2.1 | `Base58.kt`, `Detector.kt` per [DETECTION_SPEC §6](DETECTION_SPEC.md#6-reference-implementation-kotlin) |
| M2.2 | JUnit `DetectorCorpusTest` reading `corpus/messages.jsonl` (copy into test resources in Gradle) |
| M2.3 | `Dedupe.kt`: hour window + per-package 3/min cap + queue (inject a clock for tests) |
| M2.4 | Grow the corpus to ≥ 100 cases (pump.fun links, multi-line calls, emoji, Discord embeds) |
| **Gate G2** | `./gradlew :headsup-listener:testDebugUnitTest` green |

### M3: Worker (FR-W1–W6)

| Task | Detail |
|---|---|
| M3.1 | `npm create cloudflare@latest worker` (TypeScript, no framework or Hono); KV namespace `CARDS`; secret `CG_PRO_API_KEY` |
| M3.2 | `validate.ts` (token, wallet, amount; unknown-param rejection) + tests |
| M3.3 | `coingecko.ts` typed client: info, pools, search pools; 2 s timeout; parallel calls |
| M3.4 | `card.ts`: facts, plain lines, forbidden-words test, formatting ([API §3](API.md#3-card-building-rules)) |
| M3.5 | Candidates for tickers; `unknown`; `error` |
| M3.6 | KV cache with `cache: hit/miss`; `/health` counters |
| M3.7 | Deploy: `npx wrangler deploy`; note the URL in `.env` |
| **Gate G3a** | curl checks; vitest green |

### M4: Native fetch, notify, deep links (FR-L7, FR-C1–C6, FR-A4)

| Task | Detail |
|---|---|
| M4.1 | OkHttp dependency in the module `build.gradle`; `CardFetcher` with timeouts, retry, network log |
| M4.2 | `CardNotifier`: channel `cards`; title/text/big text/subtext; content + action PendingIntents (`headsup://card/<token>?action=…`); id = hash(token) |
| M4.3 | Pipeline: coroutine scope in the service (`SupervisorJob + Dispatchers.IO`); Detector → Dedupe → fetch → notify → store latency |
| M4.4 | `setConfig({ workerUrl, personalise, wallet })` from JS; read `EXPO_PUBLIC_WORKER_URL` on app start |
| M4.5 | Debug network security config allowing cleartext to `10.0.2.2` only |
| M4.6 | expo-router `card/[token].tsx`: fetch via `lib/worker.ts`; render card, candidates, unknown, error; attribution |
| **Gate G3** | adb-posted notification → card ≤ 3 s (cached); tap → details |

### M5: Onboarding, Watch, Activity (FR-A1–A3, A5–A8, FR-C6)

| Task | Detail |
|---|---|
| M5.1 | Onboarding screens with live status (re-check on `AppState` active); POST_NOTIFICATIONS request; restricted-settings guide with screenshot |
| M5.2 | Source picker (`getChatApps`, `setAllowlist`) |
| M5.3 | `postTestNotification()`: MessagingStyle notification from "Alpha Calls (test)" with the WIF mint and extra `headsup_test=true` |
| M5.4 | Watch: memo instruction via `getAddMemoInstruction` from `@solana-program/memo`; `sendTransactions`; explorer link (`?cluster=devnet`); watchlist in AsyncStorage |
| M5.5 | Activity: mentions + network log + clear |
| M5.6 | Home: status banner, recent cards, test button, cluster badge |
| M5.7 | Attribution component on every data view |
| **Gate G4** | T10 on a fresh emulator (wipe data) passes in < 3 min |

### M6: Release package (D3)

| Task | Detail |
|---|---|
| M6.1 | Release keystore (keep it out of git); configure signing ([SETUP §7](SETUP.md#7-release-apk)) |
| M6.2 | `cd app && npx expo prebuild -p android && cd android && ./gradlew assembleRelease` |
| M6.3 | T11: unzip the APK and grep for the key → no match. Compute SHA-256. |
| M6.4 | GitHub repo (public), release `v1.0.0` with the APK + checksum (**ask the user before publishing**) |
| M6.5 | README: screenshots, judge path, env table, the required sections; PRIVACY.md linked |
| **Gate G5** | Clean emulator: install from the release → T10 passes |

### M7: Demo + submission (D4)

| Task | Detail |
|---|---|
| M7.1 | T12: real Telegram message from a second account on a physical phone (previews on) |
| M7.2 | Record with `adb shell screenrecord` or the emulator recorder; follow [SUBMISSION §3](SUBMISSION.md#3-demo-video-script--3-min) |
| M7.3 | Final checklist ([SUBMISSION §1](SUBMISSION.md#1-hackathon-requirements-checklist)) |
| M7.4 | Submit on Superteam Earn (**ask the user before submitting**); post the build-in-public thread tagging `@solanamobile`, `@coingecko_api` and `@superteam` |

### M8 (P1): Held + Exit + Details + mute

| Task | Detail |
|---|---|
| M8.1 | Worker personalisation (`bal:<wallet>` cache, `held`) + app opt-in toggle → `setConfig({ wallet })` |
| M8.2 | Add a mainnet cluster to `AppConfig.networks`; cluster switch in Settings |
| M8.3 | Provider: add `signTransactions(payloads)` → `SeekerConnect.signTransactions` |
| M8.4 | Worker `/v1/quote/exit` and `/v1/execute` (Jupiter proxy) |
| M8.5 | Exit sheet: quote → confirm → sign → execute → explorer |
| M8.6 | `/v1/token/:mint/details` + chart + liquidity removals (covered DEXes) |
| M8.7 | Per-app mute; hidden-preview hint (FR-L11) |

### M9 (P2): Stretch

FCM held-token alerts (Firebase project, `google-services.json`, Worker cron); capped buy (q* from Jupiter quotes); `dapp-store/config.yaml`.

## 4. Critical path and risks

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  title Heads Up critical path (UTC)
  section P0
  M0 env+key+scaffold      :m0, 2026-12-11, 1d
  M1 listener              :m1, 2026-12-12, 0.5d
  M2 detector              :m2, 2026-12-12, 0.5d
  M3 worker                :m3, 2026-12-12, 1d
  M4 fetch+notify          :m4, 2026-12-13, 0.5d
  M5 onboarding+watch      :m5, 2026-12-13, 1d
  M6 release               :m6, 2026-12-14, 0.5d
  M7 video+submit          :m7, 2026-12-15, 0.6d
  section P1
  M8 held+exit             :m8, 2026-12-14, 0.5d
```

| Risk | Early signal | Response |
|---|---|---|
| Android SDK setup takes long | M0.2 not done by mid-D0 | Use Android Studio's SDK Manager defaults; skip optional images |
| Expo module build errors | M0.8 fails | Keep the module minimal (one function) until it builds; then add the service |
| Restricted settings block access on the emulator | G1 blocked | Use `adb shell cmd notification allow_listener …` for development; document the UI path for judges |
| CoinGecko field differences | M3 curl output differs | Adjust `coingecko.ts` and update API.md |
| Notification posting blocked (POST_NOTIFICATIONS) | No cards | Request at onboarding; check the channel importance |
| Time overrun | G4 not passed by the end of D2 | Cut P1 entirely; ship P0 |
