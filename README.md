# Heads Up

**The second notification that saves you from the first.**

Heads Up is a native Android app for Solana Seeker. When a contract address or `$TICKER` arrives in a Telegram, WhatsApp, Discord, X or Signal notification, Heads Up detects it on the phone and posts its own notification a few seconds later with the CoinGecko facts: liquidity, pool age, mint and freeze authority, top-10 holder share and 24 h change. From that card you can watch the token, or exit it if you hold it, with every action signed through Mobile Wallet Adapter.

You never copy, paste or switch apps. Only the detected token string ever leaves the phone; message text is never stored or sent.

> Built for the Long Tail hackathon (CoinGecko API × Solana Mobile × Superteam), Seeker Mobile Apps track.

---

## Contents

- [How it works](#how-it-works)
- [Try it as a judge (emulator, about 3 minutes)](#try-it-as-a-judge-emulator-about-3-minutes)
- [Setup for developers](#setup-for-developers)
- [Environment variables](#environment-variables)
- [How Coingecko API is used](#how-coingecko-api-is-used)
- [How Solana Mobile is used](#how-solana-mobile-is-used)
- [Privacy](#privacy)
- [Screenshots](#screenshots)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [License](#license)

---

## How it works

```
Chat app notification ──► HeadsUpListener (Kotlin, on device)
                            │  allowlisted app? → extract text → detect mints / $TICKERs
                            │  discard the text → dedupe (1 card per token per hour)
                            ▼
                         token string only ──► Heads Up Worker (Cloudflare) ──► CoinGecko API
                            ▲                                         │
                            └──────────── fact card JSON ◄────────────┘
                            ▼
                Heads Up notification: "$XYZ · Liquidity $6.1k · Pool 2 h old · Issuer can freeze"
                [Details] [Watch] [Exit (if held)]  →  opens the app → Mobile Wallet Adapter
```

1. **Detect.** A Kotlin `NotificationListenerService` reads notifications only from the chat apps you choose. It looks for Solana addresses (base58, validated as 32-byte public keys) and `$TICKER`s, then discards the message text.
2. **Look up.** The token string goes to the Heads Up Worker, which holds the CoinGecko key and calls the CoinGecko API.
3. **Notify.** Heads Up posts a fact card as a notification. It states facts and never labels a token safe. An ambiguous ticker gets a list of candidates, never a guess.
4. **Act.** Tap **Watch** to record the token with a devnet memo signed through Mobile Wallet Adapter. Tap **Exit** to sell a held token for USDC through Jupiter (mainnet).

---

## Try it as a judge (emulator, about 3 minutes)

**You need:** an Android emulator with a screen lock (PIN) set, and a test wallet: [Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases) or [Mock MWA Wallet](https://github.com/solana-mobile/mock-mwa-wallet).

1. Download `heads-up-<version>.apk` from [Releases](../../releases) and install it: `adb install -r heads-up-<version>.apk`.
2. Open Heads Up and follow the onboarding:
   1. **Allow notifications** (Android 13+).
   2. **Notification access:** tap *Open settings* and turn on Heads Up.
      - If Android says the setting is restricted (sideloaded apps on Android 13+), go to **Settings → Apps → Heads Up → ⋮ → Allow restricted settings**, then try again. The onboarding screen shows this step.
   3. **Choose apps:** keep the defaults.
   4. **Connect wallet:** pick Fake Wallet or Mock MWA. The app uses devnet by default.
3. Tap **Send test notification**. A chat-style notification containing a real Solana token address appears. About 3 seconds later the **Heads Up card** follows, without any tap from you.
4. Tap **Watch** on the card. The app opens and asks the wallet to sign a devnet memo `headsup:watch:<mint>`. Approve it, and an explorer link appears.
5. Open **Activity**. The network log lists every string that left the phone: only token strings.

> A real chat test: send yourself a message containing a token address from a second account in Telegram, with message previews turned on.

---

## Setup for developers

The full guide, including Android Studio, the emulator and the wallets, is [docs/SETUP.md](docs/SETUP.md). Short version:

```bash
# 1. Prerequisites: Node 20+, Android Studio (SDK + emulator), JDK 17 (bundled with Android Studio)
npx -y solana-mobile@latest doctor

# 2. App
cd app
npm install
cp ../.env.example .env            # set EXPO_PUBLIC_WORKER_URL
npm run android                    # custom dev build (Expo Go is not supported: MWA uses native modules)

# 3. Worker
cd ../worker
npm install
cp .dev.vars.example .dev.vars     # set CG_PRO_API_KEY
npx wrangler dev                   # local Worker on http://localhost:8787

# Emulator → local Worker: use http://10.0.2.2:8787 as EXPO_PUBLIC_WORKER_URL
```

Release APK: see [docs/SETUP.md#release-apk](docs/SETUP.md#release-apk).

---

## Environment variables

See [.env.example](.env.example) (app) and [worker/.dev.vars.example](worker/.dev.vars.example) (Worker).

| Variable | Where | Purpose |
|---|---|---|
| `EXPO_PUBLIC_WORKER_URL` | app (build time) | The only backend URL inside the APK |
| `EXPO_PUBLIC_DEFAULT_CLUSTER` | app | `devnet` (default) or `mainnet` |
| `EXPO_PUBLIC_MAINNET_RPC_URL` | app | RPC for mainnet mode (Exit) |
| `CG_PRO_API_KEY` | Worker secret | CoinGecko Analyst key. **Never in the APK.** |
| `JUP_API_KEY` | Worker secret (optional) | Jupiter key; keyless works at 0.5 requests/s |

---

## How Coingecko API is used

Every card is built from CoinGecko data, and the key lives only in the Worker. Each card and data screen shows **"Data by CoinGecko API"**.

| Endpoint | What Heads Up uses it for | Plan |
|---|---|---|
| `GET /onchain/networks/solana/tokens/{address}/info` | Card facts: mint authority, freeze authority, `is_honeypot`, top-10 holder share, `gt_score` | Paid |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Liquidity (`reserve_in_usd`), pool age (`pool_created_at`), 24 h change and price, top pool | Demo+ |
| `GET /onchain/search/pools?query={ticker}&network=solana` | Turns a `$TICKER` into up to 3 Solana candidates ranked by liquidity (never auto-picked) | Demo+ |
| `GET /onchain/wallets/{address}/balances?networks=solana` | "You hold $340 of this" when you opt in to personalised cards | Analyst |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` | 24 h price chart on the Details screen | Demo+ |
| `GET /onchain/networks/solana/pools/{pool}/liquidity_events` | Recent liquidity removals on Details (PumpSwap and Meteora DAMM v2 pools only) | Analyst |

**Caching:** cards are cached per token for 1 hour, so a token posted in ten groups costs one lookup. Wallet balances are cached for 10 minutes. See [docs/API.md](docs/API.md).

---

## How Solana Mobile is used

- **Built from the official template:** `npx solana-mobile@latest create --template expo-kit-minimal` (Expo, React Native, `@solana/kit`, Seeker Connect).
- **Mobile Wallet Adapter (Seeker Connect):** connect, sign and send the devnet **Watch** memo, and sign Jupiter swap transactions for **Exit**. Keys stay in the wallet (Seed Vault on Seeker); the app never sees them.
- **Phone-only capability:** Android `NotificationListenerService` in a custom Kotlin Expo module. That's why Heads Up works passively. It couldn't exist as a web app.
- **Seeker:** designed for the phone where crypto people already live in group chats. The dApp Store config is prepared (`dapp-store/`).
- **Judge path:** works on an emulator with Fake Wallet or Mock MWA on devnet.

---

## Privacy

- Notifications are read **only from apps you select**. Banking and two-factor apps are never on the list.
- Detection runs **on the device**. The message text is held in memory for a few milliseconds and never logged, stored or sent.
- Only the detected token string (and your public wallet address, if you opt in to "You hold this") is sent to the Worker.
- The **Activity → Network log** screen shows every request the app made, so you can check this yourself.

Full policy: [docs/PRIVACY.md](docs/PRIVACY.md).

---

## Screenshots

| Card notification | Candidates | Details | Activity / network log |
|---|---|---|---|
| `docs/screenshots/card.png` | `docs/screenshots/candidates.png` | `docs/screenshots/details.png` | `docs/screenshots/activity.png` |

*(Added before submission.)*

---

## Project structure

```
heads-up/
├─ app/                        # Expo app (from npx solana-mobile@latest create, template expo-kit-minimal)
│  ├─ app/                     # expo-router screens: onboarding, home, card/[token], activity, settings
│  ├─ components/              # UI + seeker-wallet-provider (from template, extended)
│  ├─ features/                # cards, watch, exit, onboarding
│  └─ modules/headsup-listener/  # local Expo module (Kotlin): listener, detector, fetcher, notifier
├─ worker/                     # Cloudflare Worker: CoinGecko proxy, card builder, Jupiter proxy
├─ corpus/messages.jsonl       # labelled test messages for the detector
├─ docs/                       # PRD, TRD, architecture, plan, API, tests, setup, submission
├─ CLAUDE.md                   # instructions for coding agents
└─ .env.example
```

## Documentation

| Doc | What's in it |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Product requirements: problem, users, scope, success metrics |
| [docs/TRD.md](docs/TRD.md) | Technical requirements: functional, non-functional, interfaces |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, data flow, sequence diagrams, threat model |
| [docs/DETECTION_SPEC.md](docs/DETECTION_SPEC.md) | Exact detection, validation, dedupe and flood-control rules |
| [docs/API.md](docs/API.md) | Worker API contract, CoinGecko and Jupiter calls |
| [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) | Milestones, day-by-day plan to 15 Dec, task checklist |
| [docs/TEST_PLAN.md](docs/TEST_PLAN.md) | Unit, instrumented, privacy, release and judge-path tests |
| [docs/SETUP.md](docs/SETUP.md) | Dev environment, emulator, wallets, AI tools, release build |
| [docs/SUBMISSION.md](docs/SUBMISSION.md) | Hackathon checklist, demo video script, judge path |
| [docs/PRIVACY.md](docs/PRIVACY.md) | Privacy policy for notification access |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architecture decision records |

## License

MIT
