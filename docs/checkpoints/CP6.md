# CP6 · Holdings, token details, and Exit

Worker deployed on 11 Dec 2026. Version `9e24459e-a398-4ba6-95c6-93306561f56c`.

[RC2](https://github.com/jefrinmsa/headsup/releases/tag/v1.0.0-rc2) was published on 12 Dec. An unauthenticated download of the APK matched its published SHA-256 checksum.

| Gate | Evidence |
|---|---|
| 6.1 Holdings | The deployed card endpoint returned WIF holdings for a public WIF holder, including the exact raw amount and decimals. Worker tests cover separate wallet and public card cache entries. |
| 6.2 Opt-out | Repeating the WIF lookup without the wallet returned the public card with no `held` field. On the signed app, Activity showed the fake wallet on an opted-in mint request and omitted it from the next mint request after opt-out. Ticker requests skip the balance lookup. |
| 6.3 Mainnet Exit | Jupiter returned an unsigned WIF-to-USDC transaction for the exact test amount and wallet. Solana Mainnet RPC simulated the transaction without errors and logged Jupiter program success. The application tests cover the signing handoff and submission, including refusal to execute a changed transaction or a declined signature. Real settlement was deferred at the user's direction on 12 Dec. The hackathon demo uses sponsored devnet Watch. |
| 6.4 Devnet | On the signed app, the Exit sheet explained that Mainnet was required and exposed no quote action. Settings switched to Mainnet and back to devnet. |
| 6.5 No route | A live quote for an address without a route produced HTTP 422 and `no_route`. |
| 6.6 Details | The deployed Worker returned 24 hourly USD closes and three WIF pools. A PumpSwap token returned a liquidity-event array. The Raydium pool returned `unavailable`. The release app rendered the WIF chart, pool section and unavailable message on the emulator. |
| 6.7 Mute | The listener checks the native per-app allowlist before reading text and counts empty previews without saving content. Both muted and enabled synthetic SMS controls produced no mention, including a second run with a ticker instead of a mint. Android's notification records marked both controls as sensitive. [Android 15 redacts sensitive notification content for ordinary listeners](https://developer.android.com/about/versions/15/behavior-changes-all#otp-redaction), so this SMS comparison cannot establish mute behavior. A chat notification with a visible, non-sensitive preview is still needed for the device check. |
| 6.8 Rate limit | The deployed Worker returned HTTP 429 with `Retry-After: 60` in a single-connection burst against `/health`. |

App tests: 72 passed. Worker tests: 46 passed. Kotlin: 29 checks passed. Both TypeScript checks passed.

The signed version-code-2 APK is 35,190,264 bytes and includes ARM64 and x86-64. Its SHA-256 is `d2f1da709f00413212533846cb10b76ddb8283a6bdcc5b8a160408ba0d05ff8c`. Its signature matches the CP5 Heads Up key, and scanning the archive found no CoinGecko key. The build installed on the emulator and a [sponsored Watch](https://explorer.solana.com/tx/4jmPZRUibek8SsSq2usDAUfbnRbZz3P8jfW3DjNPPiLEJSwB2ViU6M58y3xppVdQ8NVJocXXnmmTJioJxXuFjk1J?cluster=devnet) finalized.

A fresh install from Downloads reached the first card in 2:34 and opened it from the native notification at 2:48. The emulator lost Android's window service during the wallet portion. After a cold restart of the same AVD, the installed APK confirmed another [Watch memo](https://explorer.solana.com/tx/dmUoXQn79gN2BSegLBmN8ktWJXEHhbu5Em4H3v6e3zgWV53g8acSMKAih5uQURtEPPZ8p2NiSMWhahEatqfE2FM?cluster=devnet) and Activity displayed the submission. This verifies the stages on the same release APK across two runs. It does not provide a continuous full-flow timing.

The 12 Dec read-only simulation also verified the test wallet's pre- and post-transaction token balances. The wallet would spend exactly 10 WIF and receive 1.144208 USDC, above the quote's 1.132760 USDC minimum. The quote estimated 0.000845792 SOL in wallet-paid costs. These figures describe that simulation. No transaction was signed or broadcast. A funded wallet's separate approval is needed to verify mainnet settlement and the wallet's actual USDC receipt. The sponsored Watch flow remains available for the devnet judge demo.
