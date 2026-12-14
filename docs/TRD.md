# Heads Up: Technical Requirements Document

| | |
|---|---|
| Version | 1.0 (11 Dec 2026) |
| Inputs | [PRD](PRD.md) |
| Details | [Architecture](ARCHITECTURE.md) · [Detection spec](DETECTION_SPEC.md) · [API](API.md) · [Tests](TEST_PLAN.md) |

Requirement IDs are referenced by tasks in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) and tests in [TEST_PLAN.md](TEST_PLAN.md).

## 1. Platform and constraints

| ID | Requirement |
|---|---|
| C-1 | Native Android app scaffolded with `npx solana-mobile@latest create --template expo-kit-minimal` (Expo SDK 58, React Native 0.88, expo-router, `@solana/kit`, Seeker Connect). Wrapped web apps and PWAs are not allowed by the track. |
| C-2 | Custom dev build (`expo run:android`); Expo Go is not supported because MWA and our listener are native modules. |
| C-3 | minSdk and targetSdk as set by the template (Expo SDK 58). Must run on Android 13+ emulators (restricted settings and POST_NOTIFICATIONS apply) and on Seeker. |
| C-4 | Application id: `com.headsup.seeker`. Listener package: `com.headsup.listener`. Deep-link scheme: `headsup`. |
| C-5 | The CoinGecko key exists only as a Worker secret. The APK contains only the Worker URL. |
| C-6 | The judge path runs on devnet with Fake Wallet or Mock MWA; mainnet is needed only for Exit (P1). |

## 2. Functional requirements

### 2.1 Notification listener (Kotlin module)

| ID | Pri | Requirement |
|---|---|---|
| FR-L1 | P0 | Declare `HeadsUpListenerService` extending `NotificationListenerService` in the module manifest, with `android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"`, `android:exported="true"` and an intent filter for `android.service.notification.NotificationListenerService`. |
| FR-L2 | P0 | In `onNotificationPosted`, ignore notifications whose package isn't in the allowlist. Ignore Heads Up's own notifications, except the test notification, which carries extra `headsup_test=true`. In debug builds also accept `com.android.shell` (for `adb shell cmd notification post`). |
| FR-L3 | P0 | From structured `EXTRA_MESSAGES`, use the newest message and those sent within 10 s before it, each on its own; nothing when the newest is empty. Without structured messages use title, text, big text and text lines. The title is used only for detection and never stored. |
| FR-L4 | P0 | Run the `Detector` ([DETECTION_SPEC](DETECTION_SPEC.md)), then drop all text references before any I/O. |
| FR-L5 | P0 | Dedupe: emit a token at most once per 60 minutes, across all apps. |
| FR-L6 | P0 | Flood control: at most 3 card requests per minute per source package. Queue extras (max 20, drop oldest) and drain once a minute. |
| FR-L7 | P0 | For each emitted token, on `Dispatchers.IO`, call `CardFetcher` and then `CardNotifier`, independent of whether React Native is running. |
| FR-L8 | P0 | Persist each mention to `MentionStore` with fields token, source_package, detected_at, card_status, card_latency_ms. Never store text, title or conversation name. |
| FR-L9 | P0 | Emit a JS event `onMention` and `onCard` when the React context is alive. |
| FR-L10 | P0 | `onListenerDisconnected`: call `requestRebind(ComponentName)`. The JS `getStatus()` reports whether the listener is enabled (`NotificationManagerCompat.getEnabledListenerPackages`). |
| FR-L11 | P1 | Detect "empty" notifications (chat package, no text extras) and count them per package. If more than 3 occur in a day, Home shows a "previews hidden" hint for that app. |

### 2.2 Card fetch and notification (Kotlin)

| ID | Pri | Requirement |
|---|---|---|
| FR-C1 | P0 | `CardFetcher` calls `GET {workerUrl}/v1/card?token=<token>[&wallet=<address>]`, with connect and read timeouts of 2.5 s each and one retry on network error. The wallet is sent only when the opt-in is on. |
| FR-C2 | P0 | Every request is appended to `network_log`: timestamp, method, path, query string and status. No headers or body. |
| FR-C3 | P0 | `CardNotifier` posts to channel `cards` (importance high; user-adjustable) with: title, text, big text, subtext `"Data by CoinGecko API · from <AppLabel>"`, and a content intent. Content and action intents use the deep links `headsup://card/<token>`, `headsup://card/<token>?action=watch` and `headsup://card/<token>?action=exit`. |
| FR-C4 | P0 | Card types: `card`, `candidates` and `unknown`, plus `error` ("Couldn't load facts. Tap to retry"). |
| FR-C5 | P0 | Notification id = hash(token), so a refresh replaces rather than duplicates. Cards auto-cancel on tap. On Android 7+ use a stable group for token cards only. Once multiple cards are active, show a silent summary with the current count. Children retain channel alert behavior. |
| FR-C6 | P0 | Request POST_NOTIFICATIONS at runtime (Android 13+) during onboarding. If it's denied, Home shows that cards can't be shown. A refusal stays on the same screen; Android's notification settings are offered only once Android stops showing the question. |

### 2.3 App (React Native)

| ID | Pri | Requirement |
|---|---|---|
| FR-A1 | P0 | Onboarding flow with live status. It deep-links to `Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS` (on API 30+, prefer `ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS` with our component) and to App details for restricted settings. Before the user opens notification access, the step explains Android's warning: only chat apps switched on in Heads Up are read, and message text is dropped and never stored or sent. If the user comes back with access still off (Android 13+), the restricted-settings steps open by themselves. With no supported chat app installed, the Chat apps step is optional and not counted. |
| FR-A2 | P0 | Source picker: list installed chat apps (see the package list in DETECTION_SPEC §6) using `<queries>` in the module manifest for package visibility. Save the allowlist to native prefs. |
| FR-A3 | P0 | Send test notification: native `postTestNotification()` posts a MessagingStyle notification from Heads Up with a known mint and extra `headsup_test=true`. The test is optional and needs no chat app or wallet. "Card ready" is said only when facts loaded; a failed lookup, or no card within 20 s, says so and offers another try. |
| FR-A4 | P0 | Handle deep links `headsup://card/<token>`: fetch the card via `lib/worker.ts` and render details. The card shows how old its facts are (`fetched_at`, cached up to 1 h) under the address. **Refresh** asks for newer facts (`refresh=1`) once they are at least 10 min old; before that it shows "Refresh in N min" (never more than 10), and afterwards a note says whether newer facts arrived. `action=watch` or `action=exit` opens the action sheet automatically. |
| FR-A5 | P0 | Watch: build a Memo instruction (`@solana-program/memo`) with text `headsup:watch:<mint>` and call `useSeekerWallet().sendTransactions([ix])` on the current cluster (devnet by default). Show a receipt: watch time, short signature, confirmation status and an explorer link, and explain that alerts run on the phone while the memo is only a public record. Save to the watchlist (AsyncStorage). |
| FR-A6 | P0 | Activity: show `getMentions(200)` and `getNetworkLog(200)` from native, with Clear data. |
| FR-A7 | P0 | Wallet connect and disconnect through the template provider. On connect, if "Personalise cards" is on, call `setConfig({ wallet })` so native includes it in card requests. |
| FR-A8 | P0 | Show "Data by CoinGecko API" on Home recent cards, the card/details screen and candidates. |
| FR-A9 | P1 | Cluster switch (devnet or mainnet) in Settings, persisted. Exit requires mainnet. Add a mainnet cluster to `AppConfig.networks`; check the `@wallet-ui/react-native-kit` mainnet helper name. |
| FR-A10 | P1 | Exit flow:<br>1. `GET /v1/quote/exit?mint&amount&taker`<br>2. The user chooses USDC or SKR (Solana Mobile's token; not offered when selling SKR itself) and sees the output and price impact<br>3. Decode the base64 transaction<br>4. Call `signTransactions([bytes])` (add it to the provider via `SeekerConnect.signTransactions`)<br>5. `POST /v1/execute`<br>6. Show the signature and explorer link |
| FR-A11 | P1 | Details: 24 h hourly chart (`/v1/token/<mint>/details`), pools, authorities, holders, liquidity removals where available (PumpSwap or Meteora DAMM v2 pools), and the fetched_at timestamp. |
| FR-A12 | P1 | Settings: per-app mute (removes from the allowlist), personalise opt-in, clear data, privacy policy link. |
| FR-A14 | P1 | Seeker Genesis Token check (ADR-011):<br>1. Settings → Seeker → **Verify my Seeker**: `POST /v1/seeker/challenge`, then `useSeekerWallet().signIn({ ...payload, address })` (no transaction), then `POST /v1/seeker/verify`.<br>2. The Worker verifies the signature for that address and reads its SGTs on mainnet; it alone decides the allowance.<br>3. Verified: Watch is counted per phone at 30 an hour from a Seeker pool. Not verified or no SGT: 10 per wallet an hour, unchanged.<br>4. No SGT shows "No Seeker Genesis Token found" and that Watch still works; an outage shows "isn't available right now", never "no Seeker". Each request gives up after 15 s. |
| FR-A15 | P1 | `.skr` names (ADR-012): with a wallet connected, the wallet step shows its `.skr` name beside the shortened address ("alice.skr · 9dyy…dmm"), from `GET /v1/skr/name` (primary name, else the first owned name; cached 1 h). No name or an outage shows the address alone. |
| FR-A13 | P1 | Watch alerts (ADR-010):<br>1. On a confirmed Watch, the app passes the card's facts (liquidity, price, mint and freeze authority, top-10 share) to native `setWatch` as the baseline.<br>2. A JobScheduler job (`WatchJobService`, about hourly, any network, persisted) re-fetches each watched mint with the same `GET /v1/card` and network log, at most 25 per run, least recently attempted first among due tokens. Failed attempts rotate without advancing the displayed check time. Home flags attempts without a newer result and distinguishes alerts sent from changes detected.<br>3. `WatchRules` compares with the baseline: issuer gains mint or freeze authority; liquidity down ≥ 30 %; top-10 share up ≥ 10 points; price up or down ≥ 50 %. Unknown facts are never compared.<br>4. New changes post one notification per token on channel `watch` ("$WIF changed since you watched"), with "Data by CoinGecko API". A change alerts once until it stops holding.<br>5. Home shows "Since you watched" (the first change in amber, else liquidity and price moves), when it was checked, and **Check now**. While focused, Home reloads saved results after a posted alert and at the end of a batch with other attempts. Home reloads saved facts when Android resumes the app without starting a network check. Older reads cannot replace a later result.<br>6. Stop watching on a watched card removes only that local watch and its alert after confirmation, including when offline. The public memo remains. |

### 2.4 Worker (Cloudflare)

| ID | Pri | Requirement |
|---|---|---|
| FR-W1 | P0 | `GET /v1/card?token&wallet?` validates the token: base58 32–44 characters that decodes to 32 bytes, or `$` plus 2–10 alphanumeric characters starting with a letter. The wallet is base58 and 32 bytes. Rejects unknown query parameters and any request body with 400. |
| FR-W2 | P0 | Mint card: calls `tokens/{mint}/info` and `tokens/{mint}/pools` in parallel. Top pool = max `reserve_in_usd`. Builds facts plus plain lines ([API.md](API.md) §3). |
| FR-W3 | P0 | Ticker: `onchain/search/pools?query=<TICKER>&network=solana`. Groups by base token, keeps symbols that match case-insensitively, ranks by max reserve, returns up to 3 candidates. 0 matches → `unknown`. |
| FR-W4 | P0 | Cache in KV: `card:<mint>` and `cands:<TICKER>` for 3600 s; `bal:<wallet>` for 600 s. Personalisation is merged after the cache read, so cached cards stay wallet-agnostic. |
| FR-W5 | P0 | CoinGecko calls use the `x-cg-pro-api-key` header with a 2 s timeout. On failure, return `error` with a retry hint. Log status codes only. |
| FR-W6 | P0 | `GET /health` returns `{ ok, cg_ok, cache_hits, cache_misses }`. |
| FR-W7 | P1 | Personalisation: `onchain/wallets/{wallet}/balances?networks=solana`. If the mint is held, `held = { amount, value_usd }`. |
| FR-W8 | P1 | `GET /v1/token/:mint/details` returns pools (top 3), 24 h hourly OHLCV of the top pool, and liquidity removals in the last 24 h (only if the pool's DEX is PumpSwap or Meteora DAMM v2; otherwise `liquidity_events: "unavailable"`). |
| FR-W9 | P1 | `GET /v1/quote/exit?mint&amount&taker[&output=usdc\|skr]` proxies Jupiter `GET /swap/v2/order` (inputMint=mint, outputMint=USDC or SKR as pinned by the Worker, amount=raw, taker). `POST /v1/execute` proxies `/swap/v2/execute`. Uses `JUP_API_KEY` if set. |
| FR-W10 | P1 | Basic abuse protection: per-IP limit of 60 requests per minute (KV counter or Cloudflare rate limiting). |
| FR-W11 | P2 | `POST /v1/devices` and `DELETE /v1/devices/:token`, a 2-minute cron for held-token liquidity removals, and FCM push. |

## 3. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-1 | Latency | Notification → card: ≤ 3 s p95 cached, ≤ 5 s uncached (Worker p95 ≤ 1.5 s cached, ≤ 3.5 s uncached) |
| NFR-2 | Privacy | No notification text in logs, storage, IPC to JS, or network. Worker accepts only validated token and wallet parameters. |
| NFR-3 | Security | No CoinGecko or Jupiter key in the APK. HTTPS only in release (cleartext allowed only for `10.0.2.2` in debug via network security config). |
| NFR-4 | Battery | No foreground service, no polling in the app. The listener does work only per notification; network calls run only for new tokens. |
| NFR-5 | Reliability | The listener survives app swipe-away (it's system-bound). It rebinds on disconnect. The Home status reflects the real state. |
| NFR-6 | Resilience | Every failure gives a visible state (error card, settings hint). Nothing crashes in `onNotificationPosted` (top-level try/catch). |
| NFR-7 | Accessibility | Card text readable by TalkBack. Contrast meets WCAG AA. No information by colour alone. |
| NFR-8 | Size | Release APK ≤ 60 MB (arm64-v8a; split ABIs if needed). |
| NFR-9 | Compliance | "Data by CoinGecko API" on all data screens. Privacy policy in the app and repo. |
| NFR-10 | Cost | CoinGecko usage < 5,000 calls for the hackathon; about 3 calls per new token, cached for 1 h. |

## 4. Interfaces

### 4.1 Native module JS API (`modules/headsup-listener/src/index.ts`)

```ts
export type ListenerStatus = {
  listenerEnabled: boolean;        // our component is in enabled listeners
  notificationsAllowed: boolean;   // POST_NOTIFICATIONS granted / channel enabled
  sdkInt: number;
  hiddenPreviewApps: string[];     // FR-L11
};
export type ChatApp = { packageName: string; label: string; installed: boolean; enabled: boolean };
export type Mention = { id: number; token: string; sourcePackage: string; detectedAt: number;
  cardStatus: 'pending' | 'card' | 'candidates' | 'unknown' | 'error' | 'queued'; cardLatencyMs?: number };
export type NetworkLogEntry = { id: number; at: number; method: 'GET' | 'POST'; path: string; query: string; status: number };

getStatus(): Promise<ListenerStatus>;
openNotificationAccessSettings(): void;
openAppDetailsSettings(): void;          // for "Allow restricted settings"
getChatApps(): Promise<ChatApp[]>;
setAllowlist(packages: string[]): Promise<void>;
setConfig(cfg: { workerUrl: string; wallet?: string | null; personalise: boolean }): Promise<void>;
postTestNotification(): Promise<void>;
getMentions(limit: number): Promise<Mention[]>;
getNetworkLog(limit: number): Promise<NetworkLogEntry[]>;
clearData(): Promise<void>;
// FR-A13 Watch alerts
setWatch(w: { mint: string; symbol: string | null; at: number; base: CardFacts | null }): Promise<void>;
removeWatch(mint: string): Promise<void>;
syncWatches(list: { mint: string; symbol: string | null; at: number }[]): Promise<void>;
getWatches(): Promise<NativeWatch[]>;       // base and last facts, checkedAt, dataAt, changes (alert lines)
checkWatchesNow(): Promise<{ busy: boolean; checked: number; alerts: number; watches: NativeWatch[] }>;
addListener('onMention' | 'onCard', cb): Subscription;
```

### 4.2 Worker HTTP API

Specified in [API.md](API.md).

### 4.3 Deep links

| URI | Opens |
|---|---|
| `headsup://card/<mint>` | Details for a mint |
| `headsup://card/<$TICKER>` | Candidates for a ticker (URL-encode `$` as `%24`) |
| `headsup://card/<mint>?action=watch` | Details + Watch sheet |
| `headsup://card/<mint>?action=exit` | Details + Exit sheet (mainnet only; otherwise explains) |

## 5. Data

| Store | Where | Contents | Retention |
|---|---|---|---|
| `mentions` | Native SQLite | id, token, source_package, detected_at, card_status, card_latency_ms | Last 1,000 rows |
| `network_log` | Native SQLite | id, at, method, path, query, status | Last 1,000 rows |
| `watches` | Native SQLite | mint, symbol, watched_at, base and last facts (JSON), checked_at, data_at, alerted change keys | Until unwatched or cleared |
| Prefs | Native SharedPreferences | allowlist, workerUrl, personalise, wallet, dedupe map (token → last_emit_ms) | Until cleared |
| Watchlist | AsyncStorage | mint, added_at, memo_sig, cluster | Until cleared |
| Card cache | Worker KV | `card:<mint>`, `cands:<TICKER>` (1 h); `bal:<wallet>` (10 min) | TTL |

## 6. Security and privacy requirements

1. The text-handling code path is a single function (`extractText → Detector.detect → discard`). Code review checks that no text reference escapes it.
2. Unit test: `Detector.detect` returns only token strings. An instrumented test intercepts `CardFetcher` requests and asserts that the query contains only `token` and optional `wallet`.
3. Worker: strict parameter allowlist. 400 on anything else. Never log query values in production; log the path and status.
4. A release CI step unzips the APK and greps for the CoinGecko key pattern (`CG-`) and the actual key value. The build fails on a match.
5. Signing happens only in the wallet via MWA. No private keys anywhere in the app.

## 7. Dependencies and versions

| Dependency | Version / source | Notes |
|---|---|---|
| Template | `expo-kit-minimal` (solana-mobile/templates) | Expo ~58, RN 0.88, `@wallet-ui/react-native-kit` ^4.4, `@solana-mobile/seeker-connect-react-native` ^0.2, `@solana/kit` ^8.4, `@solana-program/memo` ^0.15 |
| Kotlin HTTP | OkHttp 4.x | Add to the module's `build.gradle` |
| Notifications | `androidx.core:core-ktx` (NotificationCompat) | Already on the classpath via React Native |
| Worker | `wrangler` 4.x, TypeScript | KV namespace `CARDS` |
| Test wallets | Fake Wallet (solana-mobile/mobile-wallet-adapter releases), Mock MWA Wallet | Mock MWA needs a secure lock screen |

## 8. Open items to verify while building

| Item | How to verify |
|---|---|
| Exact mainnet cluster helper in `@wallet-ui/react-native-kit` | Check the package exports |
| Type of `is_honeypot` in token info (bool vs tri-state) | **Resolved 11 Dec:** tri-state string `"yes"/"no"/"unknown"`, same for the mint and freeze authorities (see API.md §CoinGecko) |
| `adb shell cmd notification post` flags on the emulator image | `adb shell cmd notification help` |
| Restricted settings behaviour for `adb install` vs a browser-downloaded APK on the emulator's Android version | Test both on the emulator; document in the README |
| Search pools response shape for `base_token` relationship | Live call with the Analyst key |
