# Heads Up: Architecture

| | |
|---|---|
| Version | 1.0 (11 Dec 2026) |
| Related | [TRD](TRD.md) · [Detection spec](DETECTION_SPEC.md) · [API](API.md) · [Decisions](DECISIONS.md) |

## 1. System overview

```mermaid
flowchart LR
  subgraph Phone["Android phone (Seeker / emulator)"]
    Chat["Chat apps\n(Telegram, WhatsApp, Discord, X, Signal)"]
    subgraph Listener["headsup-listener (Kotlin, runs without RN)"]
      NLS["HeadsUpListenerService\nNotificationListenerService"]
      Det["Detector + Dedupe\n(pure Kotlin)"]
      Fetch["CardFetcher\n(OkHttp)"]
      Notif["CardNotifier\n(NotificationCompat)"]
      Store[("MentionStore\nSQLite")]
    end
    subgraph RN["Expo app (React Native)"]
      UI["Screens: onboarding, home,\ncard/[token], activity, settings"]
      WalletProv["seeker-wallet-provider\n(useSeekerWallet)"]
    end
    Wallet["Wallet app\n(Seed Vault / Fake Wallet / Mock MWA)"]
  end
  subgraph CF["Cloudflare"]
    Worker["Heads Up Worker\n/v1/card, /v1/token, /v1/quote, /v1/execute"]
    KV[("KV: card cache")]
  end
  CG["CoinGecko Pro API\n(Analyst)"]
  JUP["Jupiter Swap API v2"]
  SOL["Solana RPC\n(devnet / mainnet)"]

  Chat -- "notification posted" --> NLS
  NLS --> Det
  Det -- "token string only" --> Fetch
  Fetch -- "GET /v1/card?token=" --> Worker
  Worker <--> KV
  Worker -- "x-cg-pro-api-key" --> CG
  Fetch --> Notif
  Det --> Store
  Fetch --> Store
  Notif -- "deep link headsup://card/..." --> UI
  UI <--> Store
  UI --> WalletProv
  WalletProv -- "MWA" --> Wallet
  Wallet --> SOL
  UI -- "/v1/quote/exit, /v1/execute" --> Worker
  Worker --> JUP
```

**Design principles**

1. **Sensitive work stays on the phone.** Reading notifications and detecting tokens happen in the listener. The text never leaves it.
2. **The pipeline is native and works when the app is closed.** The system binds the listener independently of React Native. Fetching and notifying in Kotlin means cards arrive even when the app was swiped away (ADR-001).
3. **The Worker is the only holder of secrets** (the CoinGecko key and the optional Jupiter key).
4. **Signing happens only in the wallet**, through MWA (Seeker Connect). Actions that need a wallet open the app first, because MWA needs a foreground Activity.
5. **Facts, not verdicts**, and candidates rather than guesses for tickers.

## 2. Components

| Component | Responsibility | Key files |
|---|---|---|
| `HeadsUpListenerService` | Receive notifications; allowlist filter; extract text; call Detector; drop the text; hand tokens to the pipeline; rebind on disconnect | `HeadsUpListenerService.kt` |
| `Detector` | Find base58 candidates, validate them as 32-byte keys, extract tickers, apply the denylist. Pure function. | `Detector.kt`, `Base58.kt` |
| `Dedupe` | Per-token 60-minute window; per-package flood cap (3 per minute) with a queue | `Dedupe.kt` |
| `CardFetcher` | HTTP GET to the Worker with timeouts and a retry; write the network log | `CardFetcher.kt` |
| `CardNotifier` | Build and post the card notification; action PendingIntents (deep links) | `CardNotifier.kt` |
| `CardModel` / `CardPipeline` | Parse Worker JSON into a card result, build notification text (pure, JVM-tested); run fetch → notify → record for one mention | `CardModel.kt`, `CardPipeline.kt` |
| `MentionStore` | SQLite tables `mentions` and `network_log` (trimmed to 1,000 rows) and `watches` | `MentionStore.kt` |
| `WatchRules` / `WatchChecker` | Watch alerts (FR-A13, ADR-010): compare a watched token's facts with its baseline (pure, JVM-tested); hourly JobScheduler job that re-fetches watched mints and posts "changed since you watched" notifications | `WatchRules.kt`, `WatchChecker.kt` (`WatchJobService`) |
| `Prefs` | Allowlist, workerUrl, personalise and wallet, dedupe map | `Prefs.kt` |
| `HeadsUpListenerModule` | Expo module: JS API (status, settings intents, chat apps, config, test notification, history, `logRequest` for JS-side requests) and events | `HeadsUpListenerModule.kt`, `TestNotifier.kt`, `src/index.ts` |
| Expo app | Onboarding, Home, card details, Activity, Settings, Privacy; Watch (P4) and Exit (P6) flows; debug-only Developer screen keeps the template wallet panels for e2e | `app/app/*`, `app/components/*`, `app/hooks/*` |
| `lib/watch.ts` / `lib/storage.ts` | Watch flow (devnet blockhash → prepare → wallet → cosign → submit → confirm) with plain-words errors; watch list, onboarding and settings in AsyncStorage | `app/lib/watch.ts`, `app/lib/storage.ts`, `app/components/watch-sheet.tsx` |
| `lib/worker.ts` | Parse and validate for the card screen; fetches through the native `fetchCard` (ADR-009) | `app/lib/worker.ts`, `app/lib/worker-transport.ts` |
| `seeker-wallet-provider` | Template provider: `connect`, `disconnect`, `sendTransactions(instructions)`; **we added** `signTransaction(bytes)` (sign without sending, for the sponsored Watch memo) | `app/components/seeker-wallet-provider.tsx` |
| Worker | Validate input; build cards from CoinGecko; cache in KV; build and co-sign the sponsored Watch memo (ADR-008); Jupiter proxy; health | `worker/src/*` (`watch.ts`) |

## 3. Key flows

### 3.1 Passive detection → card (P0)

```mermaid
sequenceDiagram
  participant C as Chat app
  participant S as HeadsUpListenerService
  participant D as Detector/Dedupe
  participant F as CardFetcher
  participant W as Worker
  participant G as CoinGecko
  participant N as CardNotifier
  C->>S: onNotificationPosted(sbn)
  S->>S: package in allowlist? (else return)
  S->>D: detect(extractText(sbn))
  Note over S,D: text dropped here, never stored/sent
  D-->>S: tokens (deduped, flood-capped)
  S->>F: fetch(token) on Dispatchers.IO
  F->>W: GET /v1/card?token=<mint>[&wallet=]
  W->>W: KV card:<mint>? (hit → skip CG)
  W->>G: tokens/{mint}/info ∥ tokens/{mint}/pools
  G-->>W: facts
  W-->>F: {type:"card", facts, lines, attribution}
  F->>F: network_log += (GET /v1/card, token=…, 200)
  F->>N: post(card)
  N-->>C: (user sees) "Heads Up · $XYZ · Liquidity $6.1k …"
```

**Latency budget (p95):**

| Step | Budget |
|---|---|
| Extraction and detection | < 20 ms |
| Worker, cache hit | ≤ 300 ms (network) |
| Worker, cache miss | ≤ 2.5 s (two CoinGecko calls in parallel, 2 s timeout) |
| Notify | < 50 ms |
| **Total** | **≤ 3 s cached, ≤ 5 s uncached** |

### 3.2 Ticker → candidates

```mermaid
sequenceDiagram
  participant S as Listener
  participant W as Worker
  participant G as CoinGecko
  S->>W: GET /v1/card?token=%24WIF
  W->>G: onchain/search/pools?query=WIF&network=solana
  G-->>W: pools[]
  W->>W: group by base token, symbol == WIF, rank by reserve, top 3
  W-->>S: {type:"candidates", candidates:[…3]}
  S->>S: notify "3 tokens called $WIF. Tap to choose"
```

Tapping the card opens `headsup://card/%24WIF`, which shows the candidates screen. Picking one opens `headsup://card/<mint>`.

### 3.3 Watch with MWA (P0, judge path)

```mermaid
sequenceDiagram
  participant U as User
  participant N as Card notification
  participant A as App (card/[token])
  participant P as seeker-wallet-provider
  participant WA as Wallet (Fake/Mock/Seed Vault)
  participant R as Solana devnet
  U->>N: tap [Watch]
  N->>A: headsup://card/<mint>?action=watch
  A->>P: connect() if no account
  A->>P: sendTransactions([memo("headsup:watch:<mint>")])
  P->>WA: signAndSendTransactions(tx)
  WA->>U: approve sheet
  WA->>R: send
  WA-->>P: signature
  P-->>A: signature → explorer link, watchlist += mint
```

### 3.3a Watch alerts (FR-A13, ADR-010)

```
Watch confirmed ──► setWatch(mint, baseline facts) ──► watches (native SQLite)
JobScheduler (≈ hourly, any network, persisted) ──► WatchJobService
   for each watched mint (≤ 25, least recently checked first):
      CardFetcher GET /v1/card?token=<mint>  (same client and network log)
      WatchRules.changes(baseline, now) ──► new change? ──► notification "$WIF changed since you watched"
      record last facts, checked_at, data_at, alerted keys
Home ──► getWatches() "Since you watched" · Check now ──► checkWatchesNow()
```

### 3.4 Exit with Jupiter (P1, mainnet)

```mermaid
sequenceDiagram
  participant A as App
  participant W as Worker
  participant J as Jupiter /swap/v2
  participant P as Wallet provider
  participant WA as Wallet
  A->>W: GET /v1/quote/exit?mint&amount&taker
  W->>J: GET /order?inputMint&outputMint=USDC|SKR&amount&taker
  J-->>W: {transaction(base64), requestId, outAmount, priceImpact…}
  W-->>A: same
  A->>A: show "Estimated output X USDC (or SKR) · impact Y%"
  A->>P: signTransactions([bytes])
  P->>WA: sign
  WA-->>P: signed tx
  A->>W: POST /v1/execute {signedTransaction, requestId}
  W->>J: POST /execute
  J-->>W: {status, signature}
  W-->>A: signature → explorer link
```

### 3.5 Onboarding and permissions

```mermaid
flowchart TD
  A[Open app] --> B{POST_NOTIFICATIONS granted?}
  B -- no --> B1[Request permission] --> B
  B -- yes --> C{Listener enabled?}
  C -- no --> C1[Open notification access settings]
  C1 --> C2{Restricted setting dialog?}
  C2 -- yes --> C3[Guide: App info → ⋮ → Allow restricted settings] --> C1
  C2 -- no --> C
  C -- yes --> D[Choose chat apps]
  D --> E[Connect wallet - optional]
  E --> F[Send test notification → card appears]
```

## 4. Deployment

| Piece | Where | Notes |
|---|---|---|
| APK | GitHub Releases | Release build signed with our keystore; SHA-256 checksum published |
| Worker | Cloudflare Workers (`headsup-worker`) | Secrets: `CG_PRO_API_KEY`, optional `JUP_API_KEY`, `DEVNET_FEE_PAYER_KEY` (devnet only). KV binding `CARDS` (cards, Watch rate-limit counters). |
| Dev Worker | `wrangler dev` on :8787 | The emulator reaches it at `http://10.0.2.2:8787` (debug cleartext allowed) |
| Chain | Devnet (Watch); mainnet (Exit, P1) | Memo program; Jupiter is mainnet only |

## 5. Threat model (summary)

| Threat | Mitigation |
|---|---|
| Our app leaks chat content | Text is never stored, logged, sent or passed to JS. Single code path. Privacy test T6. Network log visible to the user. |
| Malicious notification text (crafted strings) | Only regex matches are used. No links are opened. Tokens are URL-encoded. The Worker validates the format. |
| Key extraction from the APK | No keys in the APK; CI grep step (T11) |
| Worker abuse (credit drain) | Strict parameter validation, KV cache, per-IP rate limit |
| Sponsor key abuse (devnet fee drain) | Co-signs only the exact memo shape; 10 per wallet per hour, 500 per day; devnet-only key with little SOL (ADR-008) |
| Wrong token facts shown (ticker collision) | Candidates only, never auto-pick; the mint prefix is always shown |
| User reads a clean card as "safe" | No verdict language; liquidity and age are always shown; "Facts, not advice" footer on Details |
| Phishing via deep link | Deep-link params are validated with the same token regex. Actions always require explicit approval in the wallet. |
| Supply chain | Open-source module; reproducible build instructions; checksum on the release |

## 6. Failure modes

| Failure | Behaviour |
|---|---|
| Worker unreachable or timeout | Error card ("Couldn't load facts. Tap to retry"); the mention is stored with `error` status |
| CoinGecko 429 or 5xx | The Worker returns `error` with `retry_after`; the card shows an error state |
| Token has no pools or info | `unknown` card: "No market data found for <prefix>…" |
| Listener disconnected | `requestRebind`; Home shows "Heads Up is paused. Tap to fix" |
| POST_NOTIFICATIONS denied | Mentions are still recorded; Home explains how to enable |
| Hidden previews | Hint per app (FR-L11) |
| No wallet installed | Connect shows "Install a Solana wallet (Seed Vault, Fake Wallet or Mock MWA)"; cards still work |
| Exit on devnet | Explains that Exit needs mainnet mode |
