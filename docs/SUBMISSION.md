# Heads Up: Submission Package

Deadline: **15 Dec 2026, 23:59 UTC** on Superteam Earn. Target **18:00 UTC**.

## 1. Hackathon requirements checklist

| # | Requirement (Seeker Mobile Apps track) | How Heads Up meets it | Done |
|---|---|---|---|
| 1 | Native Android app built from the official template (`npx solana-mobile@latest create`); no PWAs or wrapped web apps | `expo-kit-minimal` + Kotlin Expo module | ✓ |
| 2 | Mobile Wallet Adapter connect + sign that judges can run (Fake Wallet / Mock MWA on an emulator) | Watch signs a [confirmed devnet memo](checkpoints/CP5.md) | ✓ |
| 3 | CoinGecko API is core | Every card comes from CoinGecko onchain endpoints | ✓ |
| 4 | No CoinGecko key in the APK | Worker secret and [APK scan](checkpoints/CP5.md) | ✓ |
| 5 | Deployed (devnet or mainnet) | Sponsored devnet memo (Watch) | ✓ |
| 6 | APK published as a GitHub release | [`v1.0.0-rc2` and SHA-256](https://github.com/jefrinmsa/headsup/releases/tag/v1.0.0-rc2) | ✓ |
| 7 | Public repo with README sections: setup, `.env.example`, **How Coingecko API is used**, **How Solana Mobile is used**, screenshots | [README](../README.md) | ✓ |
| 8 | "Data by CoinGecko API" credit on every screen showing data | Attribution component + card subtext | ✓ |
| 9 | Demo video ≤ 3 minutes | Script below | ☐ |
| 10 | Submitted on Superteam Earn before the deadline | Links: repo, release, video | ☐ |
| 11 | (Encouraged) Build in public on X, tagging `@solanamobile`, `@coingecko_api`, `@superteam` | 2–3 progress posts | ☐ |

## 2. Judge path (copy into the README and the submission form)

1. Install `heads-up-1.0.0-rc2.apk` from GitHub Releases on an Android 14/15 emulator with a PIN lock screen and Fake Wallet or Mock MWA installed.
2. Open Heads Up and set it up:
   1. Allow notifications.
   2. Open notification access settings. If Android says the setting is restricted, go to Settings → Apps → Heads Up → ⋮ → **Allow restricted settings**, then turn access on.
   3. Keep the default apps.
   4. Connect the wallet (devnet).
3. Tap **Send test notification**. The Heads Up card appears about 3 seconds later, with no tap needed.
4. Tap **Watch** on the card and approve in the wallet. The devnet memo signature and explorer link appear.
5. Open **Activity**. The log shows the token lookup and separate wallet and RPC requests for Watch. Chat text stays on the device.

## 3. Demo video script (≤ 3 min)

| Time | On screen | Voice-over | Proves |
|---|---|---|---|
| 0:00 | Phone on a table; a Telegram notification lands with a contract address | "Scam tokens arrive as notifications. So does Heads Up." | Hook |
| 0:10 | 3 s later the Heads Up card appears: *Liquidity $6.1k · Issuer can freeze tokens · Top 10 hold 93%* | "I didn't touch the phone. Heads Up spotted the address on the device and fetched the CoinGecko facts." | Passive moment |
| 0:35 | "$WIF to the moon" in WhatsApp → candidates card | "Tickers are ambiguous, so it shows candidates and never guesses." | Collision guard |
| 0:55 | Open Details and show the hourly chart and top pools | "I can check where the token trades and how its price has moved." | CoinGecko data |
| 1:20 | Tap Watch → Fake Wallet approval on devnet | "The wallet signs a sponsored devnet memo. No SOL is needed." | Mobile Wallet Adapter signing |
| 1:45 | Devnet memo on the explorer | "On the judge path, Watch signs a devnet memo you can verify." | Judge-runnable |
| 2:05 | Activity → token lookup and Watch requests | "Activity shows the lookup and the Watch requests. The chat text stays on the phone." | Privacy proof |
| 2:30 | Architecture slide (listener → Worker → CoinGecko) + "Data by CoinGecko API" | "Built on CoinGecko's onchain API and Solana Mobile." | Tech fit |
| 2:45 | Logo + tagline | "Heads Up. No copy, no paste, no app switching." | Close |

**Recording tips:**
- Use `adb shell screenrecord /sdcard/demo.mp4` (max 3 min per file) or the emulator's screen record.
- For the real Telegram shot, record a physical phone with `scrcpy --record demo.mp4`.
- Keep the token in the shill shot real but obviously illiquid (any fresh pump.fun token). Don't promote it.

## 4. Submission form content (draft)

- **Name:** Heads Up
- **One-liner:** The second notification that saves you from the first. Passive, on-device detection of token shills in chat notifications, with CoinGecko fact cards and Mobile Wallet Adapter actions.
- **Track:** Seeker Mobile Apps
- **Links:** GitHub repo · APK release · demo video · (optional) X thread
- **CoinGecko usage:**
  - Token info: authorities, honeypot flag, holders, GT score.
  - Token pools: liquidity, age, 24 h change.
  - Search pools: ticker candidates.
  - Wallet balances: "you hold this".
  - OHLCV and liquidity events: details.
- **Solana Mobile usage:** official template; Seeker Connect / MWA for connect and sponsored devnet Watch; Android NotificationListenerService for passive token detection.

## 5. Build-in-public posts (drafts)

1. "Building Heads Up for #LongTail: your Seeker reads token shills in your chat notifications (on-device) and replies with @coingecko_api facts in 3 s. Day 1: the listener works. @solanamobile @superteam"
2. "Day 3: tickers like $WIF never get guessed. Heads Up shows candidates ranked by liquidity. Watch → Mobile Wallet Adapter signs a devnet memo. #LongTail"
3. "Shipped: Heads Up v1.0. APK + repo: <link>. Only the token string ever leaves your phone, and the app shows you the network log to prove it."
