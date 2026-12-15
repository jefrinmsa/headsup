# Heads Up: Submission Package

Deadline: **15 Dec 2026, 23:59 UTC** on Superteam Earn. Target **18:00 UTC**.

**Release versions.** The narrated demo shows the signed v1.2.3 APK linked below.

## 1. Hackathon requirements checklist

| # | Requirement (Seeker Mobile Apps track) | How Heads Up meets it | Done |
|---|---|---|---|
| 1 | Native Android app built from the official template (`npx solana-mobile@latest create`); no PWAs or wrapped web apps | `expo-kit-minimal` + Kotlin Expo module | ✓ |
| 2 | Mobile Wallet Adapter connect + sign that judges can run (Fake Wallet / Mock MWA on an emulator) | Watch signs a [confirmed devnet memo](checkpoints/V123.md) | ✓ |
| 3 | CoinGecko API is core | Every card comes from CoinGecko onchain endpoints | ✓ |
| 4 | No CoinGecko key in the APK | Worker secret and [APK scan](checkpoints/V123.md) | ✓ |
| 5 | Deployed (devnet or mainnet) | Sponsored devnet memo (Watch) | ✓ |
| 6 | APK published as a GitHub release | [`v1.2.3` and SHA-256](https://github.com/jefrinmsa/headsup/releases/tag/v1.2.3) | ✓ |
| 7 | Public repo with README sections: setup, `.env.example`, **How Coingecko API is used**, **How Solana Mobile is used**, screenshots | [README](../README.md) | ✓ |
| 8 | "Data by CoinGecko API" credit on every screen showing data | Attribution component + card subtext | ✓ |
| 9 | Demo video ≤ 3 minutes | [2:53 narrated demo](https://youtu.be/imJDvCJy1ow) | ✓ |
| 10 | Submitted on Superteam Earn before the deadline | Links: repo, release, video | ☐ |
| 11 | (Bonus) Ready to submit to the dApp Store | [dapp-store/](../dapp-store/README.md): listing, media, privacy and terms links, `check.mjs` | ✓ |
| 12 | (Bonus) Seeker-specific feature | Genesis Token verification and `.skr` resolution require a mainnet RPC provider. The devnet judge path uses the standard Watch allowance. | Unavailable in hosted demo |
| 13 | (Encouraged) Build in public on X, tagging `@solanamobile`, `@coingecko_api`, `@superteam` | 2–3 progress posts | ☐ |

## 2. Judge path (copy into the README and the submission form)

1. Install `heads-up-1.2.3.apk` from GitHub Releases on an Android 14/15 emulator with a PIN lock screen and Fake Wallet or Mock MWA installed.
2. Open Heads Up and set it up:
   1. Allow notifications.
   2. Open notification access settings. If Android says the setting is restricted, tap **OK**, go back to Heads Up and follow the three steps it shows (App info → ⋮ → **Allow restricted settings** → your PIN), then turn access on.
   3. Review the chat apps. Supported ones start switched on.
   4. Connect the wallet (optional now; Watch asks anyway).
3. Tap **Send test notification**. The Heads Up card appears about a second later, with no tap needed.
4. Tap **Watch** on the card. Check the Watch memo in Heads Up. In Fake Wallet, authorize and sign only after you see **Verification successful**, **https://heads-up-worker.msajefrin1.workers.dev** and **devnet**. The devnet memo signature and explorer link appear.
5. Open **Activity**. The log shows the token lookup and separate wallet and RPC requests for Watch. Chat text stays on the device.

## 3. Demo video (2:53)

[Watch the narrated demo](https://youtu.be/imJDvCJy1ow) on YouTube. The unlisted recording uses a labeled sample chat on an Android emulator and Fake Wallet. Watch runs on Solana devnet.

- [0:00](https://youtu.be/imJDvCJy1ow?t=0) A token address arrives in chat
- [0:13](https://youtu.be/imJDvCJy1ow?t=13) Heads Up answers with a second notification
- [0:25](https://youtu.be/imJDvCJy1ow?t=25) Read liquidity, pool age, mint authority and holder concentration
- [0:51](https://youtu.be/imJDvCJy1ow?t=51) See what stays on the phone
- [1:13](https://youtu.be/imJDvCJy1ow?t=73) Explore CoinGecko data and choose between tokens with the same ticker
- [1:39](https://youtu.be/imJDvCJy1ow?t=99) Approve Watch in Fake Wallet and verify the sponsored devnet memo in Solana Explorer
- [2:10](https://youtu.be/imJDvCJy1ow?t=130) Check Watch and Activity, including an example liquidity alert
- [2:27](https://youtu.be/imJDvCJy1ow?t=147) See the lock-screen card with the app closed
- [2:37](https://youtu.be/imJDvCJy1ow?t=157) Find the signed APK and judge guide

## 4. Submission form content (draft)

- **Name:** Heads Up
- **One-liner:** Heads Up reads a Solana token address from a chat notification on your phone and shows CoinGecko facts in a second notification.
- **Track:** Seeker Mobile Apps
- **Team on X:** [@jefrinmsa](https://x.com/jefrinmsa)
- **Links:** [GitHub repo](https://github.com/jefrinmsa/headsup) · [APK release](https://github.com/jefrinmsa/headsup/releases/tag/v1.2.3) · [demo video](https://youtu.be/imJDvCJy1ow)
- **CoinGecko usage:**
  - Token info: authorities, honeypot flag, holders, GT score.
  - Token pools: liquidity, age, 24 h change.
  - Search pools: ticker candidates.
  - Wallet balances: "you hold this".
  - OHLCV and liquidity events: details.
- **Solana Mobile usage:** official template; Seeker Connect / MWA for connect and sponsored devnet Watch; Android NotificationListenerService for passive token detection.
- **Watch in v1.2.3:** The wallet signs a public devnet memo recording the mint. The phone periodically compares CoinGecko facts with the original card and alerts on changes such as a 30% liquidity drop. Timing depends on Android scheduling, connectivity and cached data.
- **Seeker features in v1.2.3:** The hosted demo leaves Genesis Token verification and .skr resolution unavailable. The optional integrations require a configured mainnet RPC provider. Judges can complete Watch on devnet without funding a wallet.

## 5. Build-in-public posts (drafts)

1. "Building Heads Up for #LongTail: your Seeker reads token shills in your chat notifications (on-device) and replies with @coingecko_api facts in 3 s. Day 1: the listener works. @solanamobile @superteam"
2. "Day 3: tickers like $WIF never get guessed. Heads Up shows candidates ranked by liquidity. Watch → Mobile Wallet Adapter signs a devnet memo. #LongTail"
3. "Heads Up v1.2.3 turns token mentions into CoinGecko fact cards. The demo shows sponsored devnet Watch and Activity. APK and repo: https://github.com/jefrinmsa/headsup"
