# Heads Up: Submission Package

Deadline: **15 Dec 2026, 23:59 UTC** on Superteam Earn. Target **18:00 UTC**.

**Release versions.** The current APK is v1.2.1. The linked video demonstrates the sponsored Watch flow in v1.0.0.

## 1. Hackathon requirements checklist

| # | Requirement (Seeker Mobile Apps track) | How Heads Up meets it | Done |
|---|---|---|---|
| 1 | Native Android app built from the official template (`npx solana-mobile@latest create`); no PWAs or wrapped web apps | `expo-kit-minimal` + Kotlin Expo module | ✓ |
| 2 | Mobile Wallet Adapter connect + sign that judges can run (Fake Wallet / Mock MWA on an emulator) | Watch signs a [confirmed devnet memo](checkpoints/CP8.md#public-apk-retest) | ✓ |
| 3 | CoinGecko API is core | Every card comes from CoinGecko onchain endpoints | ✓ |
| 4 | No CoinGecko key in the APK | Worker secret and [APK scan](checkpoints/CP8.md#public-apk-retest) | ✓ |
| 5 | Deployed (devnet or mainnet) | Sponsored devnet memo (Watch) | ✓ |
| 6 | APK published as a GitHub release | [`v1.2.1` and SHA-256](https://github.com/jefrinmsa/headsup/releases/tag/v1.2.1) | ✓ |
| 7 | Public repo with README sections: setup, `.env.example`, **How Coingecko API is used**, **How Solana Mobile is used**, screenshots | [README](../README.md) | ✓ |
| 8 | "Data by CoinGecko API" credit on every screen showing data | Attribution component + card subtext | ✓ |
| 9 | Demo video ≤ 3 minutes | [1:28 emulator demo](https://youtu.be/9r1cOYN7QJc) | ✓ |
| 10 | Submitted on Superteam Earn before the deadline | Links: repo, release, video | ☐ |
| 11 | (Bonus) Ready to submit to the dApp Store | [dapp-store/](../dapp-store/README.md): listing, media, privacy and terms links, `check.mjs` | ✓ |
| 12 | (Bonus) Seeker-specific feature | Genesis Token verification and `.skr` resolution require a mainnet RPC provider. The devnet judge path uses the standard Watch allowance. | Unavailable in hosted demo |
| 13 | (Encouraged) Build in public on X, tagging `@solanamobile`, `@coingecko_api`, `@superteam` | 2–3 progress posts | ☐ |

## 2. Judge path (copy into the README and the submission form)

1. Install `heads-up-1.2.1.apk` from GitHub Releases on an Android 14/15 emulator with a PIN lock screen and Fake Wallet or Mock MWA installed.
2. Open Heads Up and set it up:
   1. Allow notifications.
   2. Open notification access settings. If Android says the setting is restricted, tap **"Android says … Restricted setting?"** in the app and follow its three steps (App info → ⋮ → **Allow restricted settings** → your PIN), then turn access on.
   3. Keep the default apps.
   4. Connect the wallet (optional now; Watch asks anyway).
3. Tap **Send test notification**. The Heads Up card appears about a second later, with no tap needed.
4. Tap **Watch** on the card. Check the Watch memo in Heads Up. In Fake Wallet, authorize and sign only after you see **Verification successful**, **https://heads-up-worker.msajefrin1.workers.dev** and **devnet**. The devnet memo signature and explorer link appear.
5. Open **Activity**. The log shows the token lookup and separate wallet and RPC requests for Watch. Chat text stays on the device.

## 3. Demo video (1:28)

The [unlisted recording](https://youtu.be/9r1cOYN7QJc) uses a labeled sample chat notification on an Android emulator and the signed production APK.

| Time | On screen |
|---|---|
| 0:00 | Heads Up and the notification shade |
| 0:14 | The sample arrives and the native listener posts a second notification with CoinGecko data |
| 0:31 | Token facts, hourly chart, and top pools |
| 0:48 | Sponsored Watch and Fake Wallet signing |
| 1:05 | Devnet confirmation and the Activity log |
| 1:20 | GitHub repo and signed APK |

## 4. Submission form content (draft)

- **Name:** Heads Up
- **One-liner:** Heads Up reads a Solana token address from a chat notification on your phone and shows CoinGecko facts in a second notification.
- **Track:** Seeker Mobile Apps
- **Team on X:** [@jefrinmsa](https://x.com/jefrinmsa)
- **Links:** [GitHub repo](https://github.com/jefrinmsa/headsup) · [APK release](https://github.com/jefrinmsa/headsup/releases/tag/v1.2.1) · [demo video](https://youtu.be/9r1cOYN7QJc)
- **CoinGecko usage:**
  - Token info: authorities, honeypot flag, holders, GT score.
  - Token pools: liquidity, age, 24 h change.
  - Search pools: ticker candidates.
  - Wallet balances: "you hold this".
  - OHLCV and liquidity events: details.
- **Solana Mobile usage:** official template; Seeker Connect / MWA for connect and sponsored devnet Watch; Android NotificationListenerService for passive token detection.
- **Watch in the release candidate:** The wallet signs a public devnet memo recording the mint. The phone periodically compares CoinGecko facts with the original card and alerts on changes such as a 30% liquidity drop. Timing depends on Android scheduling, connectivity and cached data.
- **Seeker features in the release candidate:** The hosted demo leaves Genesis Token verification and .skr resolution unavailable. The optional integrations require a configured mainnet RPC provider. Judges can complete Watch on devnet without funding a wallet.

## 5. Build-in-public posts (drafts)

1. "Building Heads Up for #LongTail: your Seeker reads token shills in your chat notifications (on-device) and replies with @coingecko_api facts in 3 s. Day 1: the listener works. @solanamobile @superteam"
2. "Day 3: tickers like $WIF never get guessed. Heads Up shows candidates ranked by liquidity. Watch → Mobile Wallet Adapter signs a devnet memo. #LongTail"
3. "Heads Up v1.1 turns token mentions into CoinGecko fact cards. The demo shows sponsored devnet Watch and Activity. APK and repo: https://github.com/jefrinmsa/headsup"
