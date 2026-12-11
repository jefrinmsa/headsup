# CP5 · Signed release candidate

- Date: 11 Dec 2026
- Release: [Heads Up 1.0.0 RC](https://github.com/jefrinmsa/headsup/releases/tag/v1.0.0-rc)
- APK: `heads-up-1.0.0-rc.apk`, package `com.headsup.seeker`, version `1.0.0` (1)
- Tested on: `headsup_api35`, Android 15, Fake Wallet, sponsored Solana devnet Watch
- SHA-256: `1c39f015169fb5a3a3b28a049bca6f1c05970bbec1ac30bfabb98656674419e1`

| Gate | Evidence |
|---|---|
| 5.1 · No CoinGecko key | Archive integrity passed. No APK entry contained the local CoinGecko key or matched the expected `CG-` key pattern. |
| 5.2 · Release install | The [timed run](cp5_release_timeline.txt) installed the signed APK from Downloads (`packageSource=3`) after uninstalling Heads Up and resetting Fake Wallet. First card: 2:41. Watch confirmed: 3:33. T10's three-minute threshold applies to the first card. A second install used the unauthenticated GitHub download of the same APK and verified the full flow through Activity. |
| 5.3 · HTTPS | The APK bundle contains the HTTPS Worker URL, the release manifest uses Android's default cleartext restrictions, and the live Worker returned a WIF card and two BONK candidates over HTTPS. Activity on the downloaded release showed Worker card lookups and Watch requests, plus Solana devnet RPC calls. |
| 5.4 · Checksum | Downloaded the public GitHub asset without authentication and matched its SHA-256 to the local APK, GitHub's asset digest and the published checksum. |
| 5.5 · README | Judge instructions, setup, environment variables, privacy, CoinGecko and Solana Mobile sections, and six screenshots are present. |
| 5.6 · Submission prerequisites | Signed APK and public repository are published. The app connects and signs with Mobile Wallet Adapter on devnet, and shows CoinGecko attribution. |
| 5.7 · APK size | 35,165,536 bytes, below the 60 MB limit. Android's `apksigner` verified the Heads Up release signature. |

The first run's [finalized Watch transaction](https://explorer.solana.com/tx/4CWchpbHKhETwLzrzmL4Q3b7NQrzw3J1qYF4zKpWb6RPjfkaiA25YpZN5kyLz8N3SdZUGdQ8BgZznP2KLzTiK69a?cluster=devnet) contains the expected WIF memo and has no transaction error. Fake Wallet displayed an app-identity verification warning before authorization. Signing and confirmation still succeeded.

On the GitHub-downloaded APK, Android showed the native WIF notification. Opening it led to the attributed token card, Fake Wallet signing, a [second finalized Watch](https://explorer.solana.com/tx/xHspMCJTTzSqAfovw6NWCW4LpNcHkbEiK5o5MrbG4hUrB3cx4EFQYoGnkdVpag3RgFZpBtZ7m8jXmNnbwSpMNyv?cluster=devnet) and [Activity](cp5_github_activity.txt). Activity reported one detected token and eight requests, with no chat text displayed. Android UI automation timed out on permission and settings screens in this run, so the run was completed with targeted taps and is functional evidence rather than a timing result.

The APK bundles its JavaScript and ran without Metro. Both runs reused the test emulator, uninstalled Heads Up, and reset Fake Wallet before installing. Both triggered Play Protect and Android's restricted notification-access prompt. Real-chat verification on a physical phone is a separate P7 checkpoint.

App tests: 68 passed. Worker tests: 41 passed. TypeScript checks passed for both.
