# Heads Up

**The second notification that saves you from the first.**

Heads Up is a native Android app for Solana Seeker. When a token address or `$TICKER` shows up in a chat notification (Telegram, WhatsApp, Discord, X, Signal and others), Heads Up spots it on the phone and, about a second later, posts its own notification with facts from CoinGecko: liquidity, pool age, whether the issuer can mint more or freeze tokens, how much the top 10 holders own, and the 24 h change. From the card you can **Watch** the token, which records a note on Solana devnet that you sign with your wallet through Mobile Wallet Adapter.

You don't copy, paste or switch apps. Only the detected token string leaves the phone; message text is never stored, logged or sent.

Facts, not verdicts: Heads Up never calls a token good or bad and never picks one for you.

<p align="center">
  <img src="docs/screenshots/message-to-card.gif" width="300" alt="A chat message mentioning a token address arrives in the notification shade. Less than a second later Heads Up posts its own notification: $POPCAT, liquidity $2M, pool 3 years old, issuer can't mint more or freeze tokens, top 10 hold 42%, +2.9% in 24 h, with Details and Watch buttons.">
</p>

> Built for the Long Tail hackathon (CoinGecko API × Solana Mobile × Superteam), Seeker Mobile Apps track.

[Watch the 1:28 demo](https://youtu.be/9r1cOYN7QJc) · [Download the signed APK and checksum (v1.1.0)](https://github.com/jefrinmsa/headsup/releases/tag/v1.1.0)

**What to look for in 3 minutes** ([full steps](#try-it-as-a-judge-emulator-about-3-minutes)):

1. Finish onboarding and tap **Send test notification**. About a second later the Heads Up card arrives as its own notification, with no tap from you.
2. Tap **Watch** and sign in Fake Wallet. It's a real devnet transaction, and Heads Up pays the fee.
3. Open **Activity**. It lists every request the app made, and never the message text.

---

## Contents

- [Screenshots](#screenshots)
- [Try it as a judge (emulator, about 3 minutes)](#try-it-as-a-judge-emulator-about-3-minutes)
- [How it works](#how-it-works)
- [How Coingecko API is used](#how-coingecko-api-is-used)
- [How Solana Mobile is used](#how-solana-mobile-is-used)
- [More features](#more-features)
- [Privacy](#privacy)
- [Setup for developers](#setup-for-developers)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [License](#license)

---

## Screenshots

| Card notification | Card screen | Candidates for a `$TICKER` |
|---|---|---|
| <img src="docs/screenshots/card-notification.png" width="240" alt="Heads Up card notification for $POPCAT above the chat message that mentioned it"> | <img src="docs/screenshots/card-screen.png" width="240" alt="Card for $JUP: liquidity, pool age, 24 h change, and the top-10 holder share of 65% marked in amber under Stands out"> | <img src="docs/screenshots/candidates.png" width="240" alt="2 tokens called $BONK, each with liquidity and pool age; Heads Up never picks for you"> |

| Details | Watch: explained before you sign | Watch: signed on devnet |
|---|---|---|
| <img src="docs/screenshots/details.png" width="240" alt="Details: price over the last 24 hours as hourly bars, and the top pools by liquidity"> | <img src="docs/screenshots/watch-sheet.png" width="240" alt="Watch sheet: the exact memo, your wallet signs, Heads Up pays the devnet fee, nothing else is signed and no funds move"> | <img src="docs/screenshots/watch-confirmed.png" width="240" alt="Watching. Devnet confirmed the note, with a link to Solana Explorer"> |

| Home | Onboarding | Activity: what was sent |
|---|---|---|
| <img src="docs/screenshots/home.png" width="240" alt="Home: listening status, a test button, recent tokens and the Watching list"> | <img src="docs/screenshots/onboarding.png" width="240" alt="Onboarding: what Heads Up does, the privacy promise and setup progress, 3 of 3 done"> | <img src="docs/screenshots/activity.png" width="240" alt="Activity: tokens seen, never the message, and every network request the app made"> |

---

## Try it as a judge (emulator, about 3 minutes)

**You need:** an Android emulator (Android 13+), with a **screen lock PIN** set and a test wallet installed: [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases) (`fakewallet-*.apk`) or [Mock MWA Wallet](https://github.com/solana-mobile/mock-mwa-wallet). No SOL is needed: Heads Up pays the devnet fee.

1. **Install.** Download `heads-up-1.1.0.apk` and its SHA-256 checksum from the [latest release](https://github.com/jefrinmsa/headsup/releases/tag/v1.1.0). Open the APK in Files/Downloads to follow the same install path tested for the release.
2. **Open Heads Up** and follow the five onboarding steps:
   1. **Allow notifications.** Cards arrive as notifications.
   2. **Turn on notification access** and switch on Heads Up.
      - If you installed from a file, Android 13+ says **"App was denied access"** (a "restricted setting"). Tap **"Android says … Restricted setting?"** in the app: it shows the three steps (App info → ⋮ → **Allow restricted settings** → your PIN), with a button for each. `adb install` skips this step.
   3. **Choose chat apps.** The defaults are fine; Messages is on.
   4. **Connect a wallet** (optional now; Watch will ask anyway).
   5. **Try it: Send test notification.** A message from "Alpha Calls (test)" mentions a real token (WIF). About a second later the **Heads Up card** appears under it, with no tap from you.
3. **Tap the card**, then **Watch**. In Fake Wallet, check that the cluster is **devnet**, then authorize and sign the test memo. Fake Wallet may show an app-identity verification warning for this sideloaded candidate. Heads Up shows **"Watching. Devnet confirmed the note."** and a link to the transaction on Solana Explorer, with the memo `headsup:watch:<mint>`.
4. **Open Activity.** It lists every token seen (never the message) and every network request the app made: one card lookup, and the Watch calls to the Heads Up server and Solana devnet.

To try a `$TICKER`, send a message such as `$BONK` from a chat app you switched on (Telegram, WhatsApp, Discord, Signal and others): you get "2 tokens called $BONK" and choose one yourself. SMS won't work for this on Android 15: Google Messages notifications reach other apps with the text removed, and Home then explains that Android hides SMS text from other apps.

On a fresh emulator install, the 1.1.0 APK reached the first card in **2 min 6 s**, including Android's restricted-settings prompts, and the card itself appeared **1.0 s** after the message (scripted run of [`app/e2e/judge-path.sh`](app/e2e/judge-path.sh)). Verification for 1.0.0: [CP7](docs/checkpoints/CP7.md).

---

## How it works

```
Chat app notification ──► HeadsUpListener (Kotlin, on device, works with the app closed)
                            │  switched-on app? → read text in memory → find mints / $TICKERs
                            │  drop the text → dedupe (one card per token per hour)
                            ▼
                         token string only ──► Heads Up Worker (Cloudflare) ──► CoinGecko API
                            ▲                                          │
                            └───────────── fact card JSON ◄────────────┘
                            ▼
              Heads Up notification: "$WIF · Liquidity $3.2M"
              "Pool 3.1 y old · Issuer can't mint more or freeze tokens · Top 10 hold 45%"
              [Details] [Watch]  →  card screen → Watch → wallet signs (Mobile Wallet Adapter)
```

1. **Detect.** A Kotlin `NotificationListenerService` reads notifications only from the chat apps you switch on. It finds Solana addresses (base58 that decodes to 32 bytes) and `$TICKER`s, then drops the message text.
2. **Look up.** Only the token string goes to the Heads Up Worker, which holds the CoinGecko key, calls CoinGecko and caches the card for an hour.
3. **Notify.** Heads Up posts the facts as a notification. A `$TICKER` shared by several tokens gets a list of candidates, never a guess.
4. **Watch.** The app asks the Worker to prepare a memo transaction, your wallet signs it through Mobile Wallet Adapter, the Worker checks its exact shape and adds the fee payer's signature, and the app sends it to devnet ([ADR-008](docs/DECISIONS.md)).
5. **Alert.** About once an hour, even with the app closed, Heads Up re-checks every token you watch and notifies you when something changes a lot since you watched: the issuer can now mint or freeze, liquidity fell 30% or more, the top 10 holders gained 10 points, or the price moved 50% either way ([ADR-010](docs/DECISIONS.md)).

---

## How Coingecko API is used

Every card is built from CoinGecko's onchain (GeckoTerminal) data. The API key lives only in the Worker as a secret and is never in the app. Every screen and notification that shows data says **"Data by CoinGecko API"**.

| Endpoint | What Heads Up uses it for |
|---|---|
| `GET /onchain/networks/solana/tokens/{address}/info` | Name and symbol, mint authority, freeze authority, honeypot flag, top-10 holder share |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Liquidity (`reserve_in_usd`), pool age (`pool_created_at`), price, 24 h change, number of pools |
| `GET /onchain/search/pools?query={ticker}&network=solana` | Turns a `$TICKER` into Solana candidates with liquidity, pool age and whether CoinGecko lists the coin; ranked, never auto-picked |

**Caching:** a card is cached per token for 1 hour in Workers KV, so a token posted in ten groups costs one lookup. The two token calls run in parallel with a 2 s timeout each. Details: [docs/API.md](docs/API.md).

---

## How Solana Mobile is used

- **Official template:** created with `npx solana-mobile@latest create` (template `expo-kit-minimal`: Expo, React Native, `@solana/kit`, Seeker Connect).
- **Mobile Wallet Adapter (Seeker Connect):** connect, and sign the **Watch** memo transaction. Keys stay in the wallet (Seed Vault on Seeker); the app never sees them, and Watch moves no funds.
- **SKR and `.skr` names:** Exit can swap into SKR as well as USDC, and the wallet step shows your `.skr` name beside the shortened address, resolved on mainnet with `@solana-mobile/skr-domain` ([ADR-012](docs/DECISIONS.md)).
- **Seeker Genesis Token perk:** Settings → Seeker → **Verify my Seeker** signs a Sign-In With Solana message; the Worker checks the signature for that address and reads its Seeker Genesis Token on mainnet with `@solana-mobile/skr-genesis-token`. Verified Seekers get 30 sponsored Watches an hour per phone (counted per SGT, so one phone counts once) instead of 10. Without an SGT, as on the emulator, it says so and Watch works as before ([ADR-011](docs/DECISIONS.md)).
- **Deployed on devnet:** each Watch is a real devnet transaction: the user's wallet signs, and the Worker pays the fee from a devnet-only sponsor account.
- **Phone-only capability:** an Android `NotificationListenerService` in a custom Kotlin Expo module does detection, lookup and the card notification natively, so cards arrive even when the app is closed. This couldn't exist as a web app.
- **Judge path:** works on an emulator with Fake Wallet or Mock MWA Wallet.
- **Ready for the Solana dApp Store:** listing text within the portal's limits, a 512 px icon, a 1200×600 banner, seven 9:16 previews, public privacy and terms pages, and a checker that verifies the listing and the release APK (package, versions, arm64-v8a, release key). See [dapp-store/](dapp-store/README.md).

---

## More features

- **Watch alerts.** Every token you watch is re-checked about once an hour by an Android background job, so alerts arrive even when the app is closed: "$WIF changed since you watched · Liquidity fell 45% since you watched ($2M → $1.1M)". Home shows what moved since you watched and when it was checked, with **Check now** to check on demand.
- **Details.** Open a token card and tap **Details** for hourly USD closes, up to three pools, and recent liquidity removals for supported venues.
- **Holdings.** Connect a wallet and turn on **Show what I hold** in Settings. Cards for an address then show how much of that token the wallet holds on mainnet and its USD value. It's off until you turn it on.
- **Exit.** Switch to **Solana Mainnet** in Settings, open the card of a token you hold, choose **USDC** or **SKR** (Solana Mobile's token), enter an amount and review the Jupiter quote. The swap needs its own approval in your wallet. Exit needs real funds, so the judge path uses devnet Watch instead.

---

## Privacy

- Notifications are read **only from apps you switch on**. Banking and authenticator apps are never offered.
- Detection runs **on the phone**. Message text is never logged, stored or sent.
- Card lookups send the detected token string and include a public wallet address only with holdings enabled and a connected wallet. Watch alerts look up each watched token's address the same way, about once an hour. Watch and Exit use their own wallet approval flows.
- **Activity** shows every request the app made, so you can check this yourself. **Clear data** deletes everything Heads Up stored.

Full policy: [docs/PRIVACY.md](docs/PRIVACY.md), also in the app under Settings → Privacy policy.

---

## Setup for developers

The full guide (Android SDK, emulator, wallets, release signing, troubleshooting) is [docs/SETUP.md](docs/SETUP.md). Short version:

```bash
# Prerequisites: Node 20+, Android SDK + emulator, JDK 17
npx -y solana-mobile@latest doctor

# Worker (Cloudflare)
cd worker
npm install
cp .dev.vars.example .dev.vars     # set CG_PRO_API_KEY (and DEVNET_FEE_PAYER_KEY for Watch)
npx wrangler dev --ip 0.0.0.0      # http://localhost:8787 (the emulator reaches it as http://10.0.2.2:8787)
npm test

# App
cd ../app
npm install
cp ../.env.example .env            # EXPO_PUBLIC_WORKER_URL
npm run android                    # dev build (Expo Go can't load the native listener module)
npm test

# Release APK (signed with your key from ~/.gradle/gradle.properties)
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64
```

---

## Environment variables

Examples: [.env.example](.env.example) (app) and [worker/.dev.vars.example](worker/.dev.vars.example) (Worker).

| Variable | Where | Purpose |
|---|---|---|
| `EXPO_PUBLIC_WORKER_URL` | app, build time | The only backend URL inside the APK. Release builds allow HTTPS only. |
| `CG_PRO_API_KEY` | Worker secret | CoinGecko API key. **Never in the APK.** |
| `DEVNET_FEE_PAYER_KEY` | Worker secret | Devnet-only account that pays Watch fees. |
| `HEADSUP_STORE_FILE`, `HEADSUP_STORE_PASSWORD`, `HEADSUP_KEY_ALIAS`, `HEADSUP_KEY_PASSWORD` | `~/.gradle/gradle.properties` | Release signing. Without them, release builds are signed with the debug key. |

---

## Project structure

```
.
├─ app/                          Expo app (from npx solana-mobile@latest create, template expo-kit-minimal)
│  ├─ app/                       screens: onboarding, home, card/[token], activity, settings, privacy
│  ├─ components/                design-system components, card view, setup steps, Watch sheet, Seeker wallet provider
│  ├─ lib/                       Worker client, Watch flow, storage (with tests)
│  ├─ modules/headsup-listener/  local Expo module (Kotlin): listener, detector, card fetcher, notifier
│  ├─ plugins/                   config plugins: debug-only network config, release signing
│  └─ e2e/                       emulator tests: Fake Wallet, judge path, TalkBack tools
├─ worker/                       Cloudflare Worker: CoinGecko card builder, Watch prepare/co-sign
├─ dapp-store/                   Solana dApp Store listing, media, checker
├─ corpus/messages.jsonl         labelled test messages for the detector
├─ docs/                         PRD, TRD, architecture, API, tests, setup, privacy, decisions, checkpoints
└─ .env.example
```

## Documentation

| Doc | What's in it |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, data flow, threat model |
| [docs/API.md](docs/API.md) | Worker API contract and CoinGecko calls |
| [docs/DETECTION_SPEC.md](docs/DETECTION_SPEC.md) | Detection, validation, dedupe and flood-control rules |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architecture decision records |
| [docs/DESIGN.md](docs/DESIGN.md) | Design system: tokens, components, screen patterns, copy rules |
| [docs/SETUP.md](docs/SETUP.md) | Dev environment, emulator, wallets, release build, troubleshooting |
| [docs/PRIVACY.md](docs/PRIVACY.md) | Privacy policy for notification access |
| [docs/TERMS.md](docs/TERMS.md) | Terms of use |
| [dapp-store/](dapp-store/README.md) | Solana dApp Store listing, media and submission steps |
| [docs/TEST_PLAN.md](docs/TEST_PLAN.md) and [docs/checkpoints/](docs/checkpoints/) | Test plan and the evidence for each checkpoint |
| [docs/PRD.md](docs/PRD.md), [docs/TRD.md](docs/TRD.md) | Product and technical requirements |
| [docs/PROTOTYPES.md](docs/PROTOTYPES.md) | Build plan by prototype and checkpoint |

## License

MIT
