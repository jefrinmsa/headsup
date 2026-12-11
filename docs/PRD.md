# Heads Up: Product Requirements Document

| | |
|---|---|
| Product | Heads Up (Android, Solana Seeker) |
| Track | Long Tail hackathon: Seeker Mobile Apps |
| Deadline | 15 Dec 2026, 23:59 UTC |
| Status | Ready to build (v1.0, 11 Dec 2026) |
| Related | [TRD](TRD.md) · [Architecture](ARCHITECTURE.md) · [Plan](IMPLEMENTATION_PLAN.md) |

## 1. Summary

Shills and scam tokens reach people as chat notifications. Heads Up reads those notifications on the phone (from apps the user selects), spots Solana contract addresses and `$TICKER`s, and pushes back a CoinGecko fact card as its own notification within seconds. The user can act from the card through Mobile Wallet Adapter: watch the token, or exit if they hold it. They never copy, paste or switch apps, and only the token string leaves the phone.

**One-line pitch:** the second notification that saves you from the first.

## 2. Problem

For most Solana users, new tokens arrive as notifications: a contract address in a Telegram group, a `$TICKER` in WhatsApp, a call channel on Discord, a DM on X. The decision to buy often happens within minutes, on the same phone, with a wallet a tap away.

Today, checking a token means copying the address, opening a scanner, pasting, reading and switching back. That takes 15–30 seconds, so people do it rarely.

| Pain | Detail |
|---|---|
| Friction | Copy, switch, paste and read for every mention; most people skip it |
| Timing | The risky moment is when the notification lands, often mid-task |
| Volume | Active group members see dozens of mentions a day |
| Ambiguity | `$WIF` can mean several Solana tokens; scanners that guess can show the wrong token |
| Holdings blind spot | When a token you hold is discussed in panic ("dev is selling"), you find out late |

**Root cause:** checks live in apps, but the risk lives in notifications. Android lets a permitted app read incoming notifications through `NotificationListenerService`, the same mechanism smartwatches and SMS spam filters use. No crypto tool uses it.

**Competition:** about 20 of 67 Seeker entries in this hackathon are scan-before-you-buy apps, and all of them need copy-open-paste. Ray (highlight to check) and Intercept (share sheet) still need the user to think of checking. No entry acts at the notification.

## 3. Goals and non-goals

### Goals (hackathon v1)

| ID | Goal |
|---|---|
| G1 | A token mention in an allowlisted chat notification produces a fact card notification with **no user action**, within **3 s p95** when the card is cached and 5 s when it isn't |
| G2 | **Only the token string** (plus an opt-in public wallet address) leaves the device, and the user can verify this in the app |
| G3 | Judges can run the full flow on an **emulator** with Fake Wallet or Mock MWA in **under 3 minutes** of setup |
| G4 | Every action is **signed with Mobile Wallet Adapter**: Watch (devnet memo) on the judge path, Exit (Jupiter swap) on mainnet |
| G5 | CoinGecko data is core to every card, and the CoinGecko key never ships in the APK |

### Non-goals

- iOS (it has no equivalent notification-access API).
- Reading chat history or messages without a notification.
- Chats with hidden previews (these are detected and explained, not worked around).
- Automatic trading, or any action without user confirmation.
- Telling users a token is safe, or recommending buys or sells.
- Custody of funds or keys.

## 4. Users and personas

| Persona | Context | Need | Heads Up outcome |
|---|---|---|---|
| **Dee, group member** | In 25 crypto Telegram and Discord groups; Seeker owner | Not miss good tokens, not buy bad ones | A quiet card per new token; she opens about one in five |
| **Omar, holder** | 6 small positions | Know immediately when one of his tokens is discussed | "You hold $340 of this" plus one-tap Exit |
| **Ana, newcomer** | Joined a "signals" channel last week | Follow calls safely | Plain words: "Only $6.1k can be traded · Issuer can freeze tokens · Top 10 hold 93%" |
| **Judge** | Emulator, Fake Wallet or Mock MWA | See the passive moment and the wallet flow fast | Test-notification button reproduces the full flow |

## 5. User stories and acceptance criteria

Priority: **P0** = must ship for submission · **P1** = should ship · **P2** = stretch.

| ID | Pri | Story | Acceptance criteria |
|---|---|---|---|
| US-1 | P0 | As a user, I grant notification access with clear guidance, including restricted settings | Onboarding shows live status for each permission. Deep links open the right settings screens. The restricted-settings step has a screenshot. Re-checks when the user returns. |
| US-2 | P0 | As a user, I choose which apps Heads Up watches | Installed chat apps are listed with toggles (Telegram, Telegram X, WhatsApp, WhatsApp Business, Discord, X, Signal, Google Messages). Defaults are on for installed ones. Non-chat apps are never added automatically. |
| US-3 | P0 | As a user, when a contract address arrives in a watched app, I get a fact card without doing anything | Card notification appears ≤ 3 s p95 (cached) or ≤ 5 s (uncached). Shows symbol, liquidity, pool age, mint/freeze authority, top-10 share, 24 h change, source app and "Data by CoinGecko API". |
| US-4 | P0 | As a user, a `$TICKER` gives me candidates, not a guess | Up to 3 Solana candidates ranked by liquidity, each with mint prefix, liquidity and age. Tapping one opens its full card. No auto-selection. |
| US-5 | P0 | As a user, unknown or invalid tokens don't spam me | Tokens with no CoinGecko data get one "No market data found" card per hour. Base58 strings that aren't 32-byte keys are ignored. At most 3 cards per minute per app. |
| US-6 | P0 | As a judge, I can trigger the full flow without a chat app | "Send test notification" posts a chat-style notification with a real mint; the card follows. |
| US-7 | P0 | As a user, I tap **Watch** and sign with my wallet | The app opens on the card screen and runs MWA. A devnet memo `headsup:watch:<mint>` is signed and sent, the explorer link is shown, and the token is added to the watchlist. |
| US-8 | P0 | As a user, I can verify what left my phone | Activity shows detected mentions (token, app, time; no message text) and a network log of every request. |
| US-9 | P0 | As a user, I connect my wallet with MWA | Connect and disconnect work with Fake Wallet, Mock MWA and Seed Vault. The address is shown. |
| US-10 | P1 | As a holder, the card tells me if I hold the token | With the "Personalise cards" opt-in, the card shows "You hold $X" from CoinGecko wallet balances, refreshed within 10 minutes. |
| US-11 | P1 | As a holder, I can exit from the card | In mainnet mode, Exit gets a Jupiter quote to USDC and shows output and impact. The wallet signs, the swap lands, and the explorer link is shown. |
| US-12 | P1 | As a user, I see full details | Details screen: 24 h chart, pools, holders, authorities, recent liquidity removals where available, timestamp and attribution. |
| US-13 | P1 | As a user, busy groups don't flood me | Per-app mute; dedupe of one card per token per hour; flood cap of 3 per minute per app with a queue. |
| US-14 | P2 | As a holder, I get alerts when a held token's liquidity is pulled | Backend monitor plus FCM push; opt-in with device registration. |
| US-15 | P2 | As a user, I can make a capped buy | Buy size limited so a round trip costs ≤ 3%, from Jupiter quotes. |
| US-16 | P2 | As a Seeker user, I install from the dApp Store | Publishing config prepared. |

## 6. Experience

### Screens

1. **Onboarding 1 (what it does):** explanation, privacy promise and a link to the open-source module.
2. **Onboarding 2 (permissions):**
   - Allow notifications (Android 13+).
   - Notification access, with the restricted-settings guide.
   - Live status ticks for both.
3. **Onboarding 3 (apps and wallet):** chat app toggles, Connect wallet (optional) and **Send test notification**.
4. **Home:**
   - Listener status (on, off or needs attention).
   - Recent cards.
   - Test button.
   - Cluster badge (devnet or mainnet).
5. **Card / details (`card/[token]`):**
   - Facts, plain-language lines and the chart (P1).
   - Actions: Watch, Exit (P1, if held).
   - Attribution.
6. **Candidates:** up to 3 rows; tap to open a card.
7. **Activity:** mentions and network log; clear button.
8. **Settings:**
   - Apps.
   - Personalise cards (wallet opt-in).
   - Cluster (devnet or mainnet).
   - Mute list.
   - Clear data.
   - Privacy policy.

### Card notification content (example)

```
Heads Up · from Telegram
$PEPEX · Liquidity $6.1k
Pool 2 h old · Issuer can freeze tokens · Top 10 hold 93% · −12% 24 h
Data by CoinGecko API
[Details]  [Watch]
```

**Copy rules:**
- Plain words, no verdicts.
- Always show liquidity and age.
- Warning lines (freeze, mint, honeypot, low liquidity) come first.

## 7. Success metrics

| Metric | Target | How measured |
|---|---|---|
| Card latency (notification → card) | ≤ 3 s p95 cached; ≤ 5 s uncached | Timestamps in MentionStore (T4) |
| Detection precision | 0 false positives on the corpus | Detector unit test (T1) |
| Detection recall (valid mints) | ≥ 98% | T1 |
| Privacy | 0 requests containing anything except allowed parameters | T6 + Worker request validation |
| Judge setup time | < 3 min to first card on a fresh emulator | T10 |
| Cache hit rate (demo) | ≥ 80% | Worker `/health` |
| Key leakage | 0 matches in the APK | T11 |

## 8. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Restricted settings confuse users and judges | Medium | High | Guided step with screenshot; test notification; README steps |
| Hidden notification previews (Telegram or WhatsApp setting) | Medium | Medium | Detect notifications with empty text from chat apps and explain the setting |
| Users distrust notification access | Medium | Medium | On-device detection, network log, open-source module, privacy policy |
| Listener killed by battery optimisation | Low | Medium | `requestRebind` on disconnect and app open; status on Home |
| CoinGecko latency or limits | Low | Medium | 1 h KV cache, parallel calls, timeouts, degraded card |
| Jupiter keyless rate limit (0.5 requests/s) | Medium | Low | Exit is P1 and mainnet only; optional `JUP_API_KEY` |
| Ticker ambiguity shows wrong facts | Low | High | Candidates only; never auto-pick |

## 9. Release criteria (hackathon submission)

- All P0 stories pass on the emulator with Fake Wallet, and on a physical Android phone with a real Telegram message.
- Release APK on GitHub Releases, with checksum, installs on a clean emulator, and the judge path passes (T10).
- README has the required sections:
  - Setup
  - `.env.example`
  - How Coingecko API is used
  - How Solana Mobile is used
  - Screenshots
- Demo video ≤ 3 minutes.
- No CoinGecko key in the APK (T11).
- Submitted on Superteam Earn before 15 Dec 23:59 UTC; target 18:00 UTC.
