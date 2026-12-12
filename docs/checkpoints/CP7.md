# CP7 · Hackathon release and demo

Prepared on 12 Dec 2026.

| Check | Evidence |
|---|---|
| Final release | [Heads Up v1.0.0](https://github.com/jefrinmsa/headsup/releases/tag/v1.0.0) includes the signed APK and SHA-256 checksum. The unauthenticated download, emulator-installed APK, and tested RC2 matched byte for byte. APK signature and archive integrity passed. The archive contained no match for the local CoinGecko key or the key format. |
| App and Worker | 72 app tests and 46 Worker tests passed, as did both TypeScript checks and app lint. RC2's Kotlin test build passed with 29 tests, and the final APK uses the same bytes. The deployed Worker returned a WIF mint card, ticker candidates, and 24 hourly closes. |
| Notification and details | The recording shows a labeled sample triggering the native Android notification and opening CoinGecko facts, the hourly chart, and the pool list. The app shows attribution and reported the sample card in 0.9 seconds. |
| Wallet and Activity | Fake Wallet signed the sponsored Watch memo, the app displayed devnet confirmation, and Activity listed the Solana submission. The [recorded Watch transaction](https://explorer.solana.com/tx/4oXN2FQBZ3stMLMo3GWyfZ85i6CuxatqS9MVRXSM3ZDcPVbaWXu7oLimwANmifYiUkjHYxBri4JwPMnQ3A1rsEvK?cluster=devnet) was finalized with the expected WIF memo and no transaction error. |
| Demo | [YouTube demo](https://youtu.be/9r1cOYN7QJc), 1:28. Shows an emulator and uses generated narration. The track permits an emulator with Fake Wallet for the signing demonstration. |
| Device checks | The physical locked-phone Telegram mint and ticker checks are open. The recording uses the built-in sample and identifies it on screen. The Android emulator SMS mute test was inconclusive as documented in [CP6](CP6.md). |
| Submission | The [submission package](../SUBMISSION.md) contains the public links and form copy. Superteam submission awaits the user's review. |

## Follow-up on 12 Dec 2026

- **Detector corpus** grew from 40 to 114 cases. A fresh Kotlin run passed 29 tests; the corpus found 53 of 53 mints with 0 false positives. The test now requires at least 100 cases.
- **Worker logging.** Cloudflare's automatic invocation logs stored full request URLs, and their redaction missed the opt-in `wallet` and the Exit `mint`, `amount` and `taker` values. They are now off (`observability.logs.invocation_logs: false`). The Worker's own log line (path, status, ms) remains. Deployed with the user's approval as version `db3d8dc3-3bd8-40ec-b0fb-61350d7bb63c`. Live checks after the deploy: `/health` 200, a WIF card with attribution, two `$BONK` candidates, and 400 for `token=hello`. The app and APK are unchanged.
- **Tags** `cp5`, `cp6` and `cp7` were added afterwards, on the last commit recording each checkpoint.

The demo stays on Solana devnet. Live Jupiter quote and simulation evidence is in [CP6](CP6.md). Mainnet settlement testing was deferred at the user's direction.
