# CP4: Judge path, onboarding and Watch

| | |
|---|---|
| Date | 11 Dec 2026 |
| Commit | tagged `cp4` (Watch sign fix in `229c035`) |
| Device | Emulator `headsup_api35` (Android 15, PIN lock), debug build, dev client + Metro, Fake Wallet |
| Worker | Deployed `https://heads-up-worker.msajefrin1.workers.dev`, version `31113045-e409-4841-b0f2-de38764d493c` (user-approved deploy; adds `/v1/watch/prepare` and `/v1/watch/cosign`, secret `DEVNET_FEE_PAYER_KEY`) |
| Sponsor | Devnet fee payer `9dyywXoUhFYGcqbVgxSBTnYdWPiUeGWvLnUoTZ9Rjdmm`, funded with 1 devnet SOL by the user |

## Results

| # | Test | Result | Notes / evidence |
|---|---|---|---|
| 4.1 | **Judge path (T10)** | ✓ | Fresh install from Downloads plus fresh Fake Wallet data. Timeline (`cp4_judge_timeline.txt`): launch 0 s → onboarding 10.0 s → notifications allowed 22.5 s → Android "App was denied access" 36.7 s → restricted settings allowed (PIN) 86.9 s → access on 124.7 s → **Send test notification** 144.9 s → **first card 149.0 s** (target < 180 s) → card screen 156.0 s → wallet authorize 171.4 s → sign 181.6 s → **Watch confirmed 192.0 s**. See the notes below this table on how this run differs from the test as written. `img/cp4_1_onboarding.png`. |
| 4.2 | Restricted settings flow | ✓ | APK opened from the Downloads app, not installed with adb (`packageSource=3`). Android first asks to allow installs from this source (`img/cp4_2_unknown_sources_prompt.png`). Turning on access then shows "Controlled by Restricted Setting" and "App was denied access". The in-app guide (Android 15 wording plus a real App info screenshot) matches: App info → ⋮ → **Allow restricted settings** → PIN. After that, access could be turned on. |
| 4.3 | **Watch (T8)** | ✓ | Card → **Watch** → approve and sign in Fake Wallet → "Watching. Devnet confirmed the note." (`img/cp4_3_watch_confirmed.png`). Tx [`44gisr31…ZA651g`](https://explorer.solana.com/tx/44gisr31JtkUWQCHN1Fd2sntjT8kMW8RFmEVSdkteYkeAqV7YaUkWgCMAeLCdWSnhShUhqU4WCn7RVWiM5ZA651g?cluster=devnet): slot 531860184, `err: null`, fee 10,000 lamports paid by the sponsor. Accounts: `[sponsor, wallet 77bg…Wu8N, Memo program]`. Log: `Memo: "headsup:watch:EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"`. Watchlist in AsyncStorage updated; the card shows "Watching since …" and Home lists it under Watching. The production endpoints were also checked with `worker/scripts/watch-e2e.mjs --send`: tx [`2ntdXS61…UGQHsP1qPUD`](https://explorer.solana.com/tx/2ntdXS61i6BSgySc25gQ65FSMv5iXqxLied5qEi6DRQPEYNpwdiV718rE9cm9VhzbvKDktS3sxXavUGQHsP1qPUD?cluster=devnet), confirmed in about 1 s. |
| 4.4 | Wallet failure paths | ✓ | **Decline** in the wallet → "You declined in your wallet. Nothing was sent." with **Try again** and **Cancel** (`img/cp4_4_declined.png`). **Internal error** → a clear message; the app stays usable and doesn't crash. Neither sends a transaction. |
| 4.5 | Activity | ✓ | Mentions listed with token, source app, time and card status; no message text. The network log after the judge run had 7 rows: `GET /v1/card`, RPC `getLatestBlockhash`, `POST /v1/watch/prepare`, `POST /v1/watch/cosign`, RPC `sendTransaction`, RPC `getSignatureStatuses`. Every row passes the format check (0 bad rows) and none contains message text. **Clear data** empties both lists and re-sends the listener config. |
| 4.6 | Attribution (T21) | ✓ | "Data by CoinGecko API" is on Home (recent tokens), the card screen, the candidates screen ("2 tokens called $BONK", `img/cp4_6_candidates_attribution.png`), Activity and Settings. |
| 4.7 | Permission-denied states (T20) | ✓ | Notifications denied and listener off → Home shows "Heads Up can't show cards yet" with one fix-it per problem: **Allow notifications** and **Turn on notification access**, plus the restricted-setting guide (`img/cp4_7_home_fixits.png`). |
| 4.8 | Copy review | ✓ | Grep for `safe|legit|scam|rug|buy|sell|moon|recommend` across screens, components, hooks, the Watch and storage libraries, and native sources: the only hits are `SafeAreaView` imports and a "thread-safe" code comment. Screens were read in full and use plain language, e.g. "Several tokens can share a name. Pick the one you mean: Heads Up never picks for you." |
| 4.9 | Accessibility smoke | ◐ partial | TalkBack on, card screen. Injected adb gestures don't drive TalkBack's swipe navigation, so no one heard it read aloud. Instead the accessibility tree was dumped with TalkBack on (`cp4_a11y_tree.txt`). The traversal order is title → mint → summary lines → each fact row as one focusable unit ("Liquidity: $3.2M", "Pool age: 3.1 y", …) → attribution link, labelled "Opens the CoinGecko API website". The order is correct. **Still to do on a device with a person:** listen to TalkBack (CP5). |
| ⟲ | CP1 1.1 | ✓ | `:headsup-listener:testDebugUnitTest`: 26/26. |
| ⟲ | CP3 3.1 | ✓ | WIF card in 578 ms, with all lines and attribution. |
| ⟲ | CP3 3.3 | ✓ | Process killed, then the card arrived in 669 ms. |
| ⟲ | CP3 3.6 | ✓ | See 4.5. No message words in the DB, logcat or the Worker log. |
| ⟲ | CP0 wallet | ✓ | `npm run e2e` (Fake Wallet) **after the sign fix**: **11/11** (`cp4_regression_e2e.log`). |
| ⟲ | Unit tests | ✓ | Worker: 41/41 (7 new Watch tests, including forged transactions). App: 69/69 of our tests (`lib/watch` 19, `lib/storage`, `lib/worker`, …). The template's `scripts/reset-project.test.ts` still fails 22/22 with the Windows symlink `EPERM`, as recorded in CP1; it's an environment issue, not our code. |
| ⟲ | Static checks | ✓ | `tsc --noEmit` clean; `expo lint` clean; `prettier --check .` clean. |

### How the 4.1 run differs from the test as written

- **Taps were injected by a script** (`adb shell input`, driven by `judge.sh`), so the timeline is repeatable. The APK itself was **not** installed with adb. The script's pauses and screen polling are part of the times above.
- **One driver wait timed out** (100.0 s, "waiting for Notification access is off"). The script looked for a Home-screen label that onboarding doesn't use, waited about 13 s, then continued. This is a script issue, not an app error.
- **A debug dev client needs Metro.** The bundle was loaded with a `headsup://expo-development-client/?url=…` intent. Judges will get a release APK with the bundle inside, which is checked at CP5.
- **"Every step self-explanatory"** was judged by reading the screenshots and the screen text. A first run by a real person is still worth doing before submission.

## Invariants

| Invariant | Result | How |
|---|---|---|
| No message text in logs, storage or network | ✓ | 4.5, plus the logcat and Worker log check |
| No CoinGecko key in the app | ✓ | The key exists only as the Worker secret `CG_PRO_API_KEY`. The sponsor key is only the Worker secret `DEVNET_FEE_PAYER_KEY`. `git ls-files` shows no `.env`, `.dev.vars`, keystore or `google-services.json`. |
| Watch moves no user funds | ✓ | The Worker co-signs only a transaction of the exact expected shape: v0, accounts `[payer, wallet, Memo]`, one memo instruction `headsup:watch:<valid mint>`, the wallet already signed, the payer slot empty. Anything else gets 400. Limits: 10 per wallet per hour, 500 per day. |
| "Data by CoinGecko API" wherever data is shown | ✓ | 4.6 |
| Facts, not verdicts | ✓ | 4.8 |

## Built in P4

- **Worker:** `src/watch.ts` (prepare, exact-shape verify, co-sign, KV rate limits) and strict JSON body parsing in `app.ts`. ADR-008 explains why the app, not the Worker, talks to devnet RPC: the public RPC returns 403 to Workers.
- **App:**
  - Screens: onboarding (4 steps plus Try it), Home (status and fix-its, recent tokens, Watching), Activity, Settings and Privacy.
  - Card screen: a **Watch** sheet, "Watching since", and `action=watch` deep links.
  - `lib/watch.ts` and `lib/storage.ts`.
  - `signTransaction` on the Seeker wallet provider.
- **Native:**
  - `TestNotifier` (the "Alpha Calls (test)" sample message).
  - `logRequest`, so RPC and Watch calls appear in Activity.
- **Docs:** ADR-008; API, ARCHITECTURE and SETUP updated (sponsor key, `watch-e2e.mjs`, troubleshooting).

## Issues found → fixed / deferred

1. **Watch failed on first use when the wallet wasn't connected yet.** In judge run 2 the sheet showed "Something went wrong". The cause: `signTransaction` checked `connected()` through a stale closure that predated the connect. Fixed in `229c035`, then the whole judge path was re-run from a fresh install (the timeline above) and e2e passed 11/11 again.
2. **Devnet's "no record of a prior credit" showed a generic error.** It is now mapped to "Watch isn't available right now. Nothing was recorded. Try again later."
3. **The SeekerConnectButton (Compose) crashed when mounted during a screen transition.** Fixed with the `NativeViewsReady` gate.
4. **The restricted-settings guide image overflowed narrow screens.** It is now sized from the window width.
5. **Known, not fixed:** after the app sits idle, the first card request against local `wrangler dev` sometimes logs a "no response" row and then a 200 (a stale keep-alive connection; the single retry covers it). This didn't happen against the deployed Worker. A shorter OkHttp keep-alive may be considered later.
6. **Deferred to CP5:** listening to TalkBack (4.9); the `__root` warning check in the release build; the app identity URI placeholder.

Screen recordings of the successful judge run and the failed run 2 are kept locally (`D:\dev\dl\cp4_judge_part1.mp4`, `cp4_judge_part2.mp4`, `cp4_judge_run2_failed.mp4`, about 44 MB together) and aren't committed.
