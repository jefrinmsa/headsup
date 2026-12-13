# CP8 · Release 1.2.0

Prepared on 12 Dec 2026. Built jointly by Claude Code and Codex (see [COLLAB.md](../COLLAB.md)).

| Check | Evidence |
|---|---|
| App and Worker | On `main` after merging `codex/stop-watch` (01ea4c3) and the refresh cap (0e2c117): 114 app tests (17 files), lint, format and TypeScript pass. Worker 68 tests and TypeScript pass. Kotlin `:headsup-listener:testDebugUnitTest` passed 41 tests (Base58 3, CardFetcherUrl 3, CardModel 15, Dedupe 7, DetectorCorpus 1, WatchRules 12). |
| Deployed Worker (C2) | Deployed by Codex with the user's approval as version `9a5bd92e-3519-4806-ac24-700148c3055d`, Worker tree identical to 5c1bc17. Checked independently afterwards: `refresh=yes` → 400, `refresh=1` → a fresh card (`cache: miss`), `POST /v1/seeker/challenge` → 503 `seeker_check_unavailable` before any signing (no `MAINNET_RPC_URL`, by the user's choice). |
| T24 Watch alerts, Home open | Debug x86_64 build from `main`, local Worker. Bonk watched; its stored liquidity baseline raised to $400k; the hourly job forced with `cmd jobscheduler run -f com.headsup.seeker 1213530113` while Home stayed in front. The notification "$Bonk changed since you watched" posted, and without any navigation the Watching row changed to "Liquidity fell 54% since you watched ($400k → $183k) · Checked just now". |
| C4 Card freshness | Card showed "Facts from 5 min ago" and "Refresh in 6 min". At 15 min old, **Refresh** made one `GET /v1/card?…&refresh=1` (888 ms, cache miss); the card then read "Facts from just now", the note "Updated with the latest facts." and "Refresh in 10 min". A 1 s phone-clock lag had shown "Refresh in 11 min"; the wait is now capped at 10 min (unit test). |
| C5 Watch receipt | Fake Wallet signed; devnet confirmed. Receipt: "Watched Dec 12, 8:28 PM", "Devnet note 54BVom..MCMHqY", "Status Confirmed", Explorer link, and "How alerts work" (alerts come from this phone; the devnet note is only a record). |
| C6 Privacy before access | With notification access turned off (`cmd notification disallow_listener`), the setup step shows "Before you switch it on" above **Turn on notification access**. Access restored afterwards; Home showed "Listening in 2 apps". |
| X11 Stop watching | On the watched Bonk card: **Stop watching** → dialog "Stop watching $Bonk?" (the public devnet note remains). Cancel kept the watch; confirm removed it. Home and the native `watches` table then held only WIF. |
| Release APK | `heads-up-1.2.0.apk` (35.7 MB, versionName 1.2.0, versionCode 4, `lib/arm64-v8a` and `lib/x86_64`), built from 508eadb with `assembleRelease`. `apksigner verify`: V2 signer `CN=Heads Up, O=Heads Up`, certificate SHA-256 `4fd0e2029175ae1dca0a71b41791f25943ac4cf5bf91db5a9c064585c48886cd`, identical to 1.1.0. **T11:** no `CG-` key pattern and no match for the local CoinGecko key anywhere in the unpacked APK; the JS bundle points at the deployed Worker and has no `10.0.2.2`. APK SHA-256 `f602bc811bc6657071c8bc99d2323356d5a2cebdc37003f753d55464fc550f47`. |
| Judge path | Scripted run of [`app/e2e/judge-path.sh`](../../app/e2e/judge-path.sh) with `heads-up-1.2.0.apk` against the deployed Worker ([timeline](cp8_judge_timeline.txt)): installed from Downloads (`packageSource=3`, Play Protect "Install without scanning"), restricted settings allowed with the PIN, notification access on, **first card ready at 2 min 37 s** with the card shown **1.1 s** after the message, Fake Wallet authorize and sign, **Watch confirmed on devnet** (`headsup:watch:EKpQ…zcjm`), Activity listed 1 token and 9 requests (Worker prepare and co-sign, devnet blockhash, send, status) and no message text. A first attempt lost the adb connection during the APK copy and was rerun from scratch. The run used the f968d29 build (SHA-256 `a17dc2f9…`); the final build adds only two copy fixes (508eadb: "Fetched just now", dates kept capitalised mid-sentence; normal font for the receipt's "Devnet note" label) and was installed over it for the screenshots. |

**Published** with the user's approval on 12 Dec 2026: [Heads Up v1.2.0](https://github.com/jefrinmsa/headsup/releases/tag/v1.2.0) (tag `v1.2.0` on 0fb8009f, docs-only after 508eadb), assets `heads-up-1.2.0.apk` and `heads-up-1.2.0.apk.sha256`. An unauthenticated download of the APK matched SHA-256 `f602bc81…50f47` byte for byte, and the API lists v1.2.0 as the latest release.

Device checks on a physical phone (locked-screen Telegram mint and ticker, hidden previews) remain open, as in [CP7](CP7.md). The Seeker Genesis Token success path needs eligible hardware and a mainnet RPC; the hosted Worker shows the check as unavailable instead.

## Public APK retest

On 13 Dec 2026, Codex downloaded the public GitHub asset without authentication and ran [the judge path](../../app/e2e/judge-path.sh) on an isolated Android 15 emulator. The script uninstalled Heads Up and cleared Fake Wallet before installation from Downloads. Android reported packageSource=3. The installed base APK, download and published checksum all matched the full SHA-256 above. Signature, both ABIs, Worker URL and the unpacked APK key scan passed.

| From launch command | Evidence |
|---|---|
| 0:44–2:18 | Android restricted notification access. The in-app guide led through App info and PIN confirmation. |
| 2:26 | The script detected the WIF card. Activity reported 0.9 s for the card itself. |
| 2:56 | Fake Wallet showed the authorization prompt for devnet. It displayed “Verification failed” for the app identity. The identity URL's Android asset links endpoint returned HTTP 404. |
| 3:05 | Fake Wallet presented the transaction signature prompt. |
| 3:16 | Heads Up displayed “Watching. Devnet confirmed the note.” |
| 4:03 | Activity showed the card lookup, Watch preparation, co-signing, sendTransaction and status polling. |

Times include UI automation and scrolling. The three-minute video limit applies to the recording. The [finalized transaction](https://explorer.solana.com/tx/wQaWZPMu8UijjpBuPsob6ZjaNnqESm2ziFxofCYZAwNgQYbFkapeGPGCD3dtsBUWWSePFvjqr1izqWa8ttzoLij?cluster=devnet) contained one Memo instruction for the WIF mint, signed by the sponsor and the connected test wallet `3fVF…WnR2`. The sponsor paid 10,000 devnet lamports. The test wallet balance was unchanged. The finalized RPC result had no error.

The tested app and Worker source match the release tag. The rerun passed 115 app, 68 Worker and 41 Kotlin tests, plus app TypeScript, lint, formatting and store listing validation. The demo linked in the submission draft was recorded on v1.0.0.

## Verified wallet install

13 December 2026, signed v1.2.1 (5). Installed via Downloads (packageSource=3) on Android 15 after uninstalling Heads Up and clearing Fake Wallet data. The installed APK matched SHA-256 eb4fe99c238275683a9c62070ba5e746b574a0c8f0a11162d0e7a0a37f95b5f6.

Android required the restricted settings guide and PIN. Activity reported 0.7 s to the WIF card. Fake Wallet showed Verification successful for https://heads-up-worker.msajefrin1.workers.dev on devnet before approval. Watch confirmed in the app. Activity showed prepare, cosign, sendTransaction and getSignatureStatuses. The [finalized memo](https://explorer.solana.com/tx/3WgzQ7tSPRX38JCCvae5bmC8wVA6sn2SeXtGW4szCtXGSdwj4gJ9udPzzhvwdCNFT4UZphkxaYNibMUjXSCpERGb?cluster=devnet) had both signatures and the wallet balance stayed unchanged. This test covers the emulator and sponsored devnet Watch only.
