# Heads Up: Architecture Decision Records

Format: context → decision → consequences. Add new ADRs at the end. Don't rewrite accepted ones; supersede them.

---

## ADR-001: Detect → fetch → notify runs natively in Kotlin

**Status:** accepted (11 Dec 2026). This supersedes the dossier's flow, where the listener emitted to JS and JS fetched the card.

**Context:**
- Android binds a `NotificationListenerService` independently of the React Native runtime.
- When the user swipes the app away, or after a reboot, the JS runtime isn't running.
- A JS-based fetch would silently miss exactly the moment Heads Up exists for.

**Decision:** the listener service runs the whole passive pipeline in Kotlin:
1. Detector and Dedupe.
2. OkHttp call to the Worker.
3. NotificationCompat card.
4. SQLite log.

JS only configures the native side, reads history, and handles screens and wallet actions.

**Consequences:**
- Cards work with the app closed (T19).
- Some card-formatting logic lives in Kotlin. Keep it thin: the Worker sends ready-made `lines`, and Kotlin maps them to fields.
- Wallet actions can't run from the notification itself, because MWA needs a foreground Activity. Notification actions therefore deep-link into the app.

## ADR-002: Base template is `expo-kit-minimal`

**Status:** accepted.

**Context:**
- The track requires starting from `npx solana-mobile@latest create`.
- Templates include `expo-kit-minimal` (Expo, `@solana/kit`, Seeker Connect), `expo-kit-wallet`, `expo-web3js-*` and `kotlin-compose-minimal`.
- The Solana Mobile docs recommend `@wallet-ui/react-native-kit` for new apps.

**Decision:** use `expo-kit-minimal`, and extend its `seeker-wallet-provider.tsx` with `signTransactions` (Seeker Connect supports it) for Jupiter.

**Consequences:**
- Modern `@solana/kit`, a small surface, and template tests included.
- We write the UI ourselves, with no UI kit.
- `kotlin-compose-minimal` was rejected: it would make the listener simpler but would slow down UI work and lose the Expo toolchain.

## ADR-003: Facts, not verdicts; candidates, not guesses

**Status:** accepted.

**Context:** a "safe" label creates liability, and a wrong verdict is worse than none. Tickers collide often (`$WIF` and copycats).

**Decision:**
- Cards show facts with plain-language lines.
- The forbidden-words test enforces no verdict language.
- A ticker always yields a candidates card (≤ 3, ranked by liquidity).

**Consequences:** this is honest and defensible with judges. A ticker needs one extra tap before the user sees full facts.

## ADR-004: CoinGecko access only through our Worker

**Status:** accepted.

**Context:** the track forbids shipping the API key in the APK. Caching across users also cuts credits and latency.

**Decision:**
- A Cloudflare Worker with the KV cache (1 h cards, 10 min balances) holds the key as a secret.
- The app talks only to the Worker.
- Jupiter is also proxied, so an optional key stays server-side.

**Consequences:**
- One more deployable.
- The Worker is a public endpoint, so it needs strict validation and rate limiting.

## ADR-005: Watch signs a devnet memo; Exit uses mainnet Jupiter

**Status:** accepted.

**Context:**
- Judges use emulators with Fake Wallet or Mock MWA and no funds.
- Jupiter swaps exist only on mainnet.

**Decision:**
- The judge path (Watch) signs `headsup:watch:<mint>` as a devnet memo.
- Exit (P1) runs in mainnet mode, selected in Settings.

**Consequences:**
- The MWA signing path is always demonstrable.
- The real-value action is shown in the video on a phone, not by judges.

## ADR-006: Liquidity events only for covered DEXes

**Status:** accepted.

**Context:** CoinGecko liquidity events on Solana cover only PumpSwap and Meteora DAMM v2 (history from May 2026). Other DEXes return 400.

**Decision:**
- Details shows liquidity removals only when the top pool is on a covered DEX.
- Otherwise it shows "not available for this DEX".
- No P0 feature depends on liquidity events.

**Consequences:** honest coverage, and no silent gaps.

## ADR-007: Test notification from Heads Up itself, marked with an extra

**Status:** accepted.

**Context:**
- Judges need a reliable trigger without a chat app.
- The listener ignores its own package to avoid loops.

**Decision:**
- `postTestNotification()` posts a MessagingStyle notification with extra `headsup_test=true`.
- The listener accepts its own notifications only with that extra.
- Debug builds also accept `com.android.shell`, for `adb shell cmd notification post`.

**Consequences:**
- The judge path doesn't depend on Telegram.
- The real-chat proof is the T12 video shot.

## ADR-008: The Worker pays the devnet fee for Watch; the app talks to Solana

**Status:** accepted (P4, 11 Dec 2026).

**Context:**
- Watch (ADR-005) signs a devnet memo. Fake Wallet's account has 0 SOL, and the public devnet RPC faucet is closed (`requestAirdrop` → 410, CP0), so a judge's wallet can't pay the fee.
- The public devnet RPC answers **403 "Your IP or provider is blocked"** to any request that carries the `CF-Worker` header, so a Cloudflare Worker can't send to devnet itself (verified 11 Dec 2026 with curl, with and without that header).

**Decision:**
- The Worker holds a devnet-only fee-payer key (secret `DEVNET_FEE_PAYER_KEY`, base58 64-byte; address `9dyywXoUhFYGcqbVgxSBTnYdWPiUeGWvLnUoTZ9Rjdmm`), funded once from faucet.solana.com.
- Flow: the app reads a blockhash from devnet → `POST /v1/watch/prepare {mint, wallet, blockhash}` (the Worker builds a v0 tx: fee payer = Worker, one memo instruction `headsup:watch:<mint>` with the wallet as its only signer) → the wallet signs with `signTransactions` → `POST /v1/watch/cosign {transaction}` → the app submits to devnet and polls for confirmation.
- `cosign` signs only that exact shape: v0, no lookup tables, accounts exactly [fee payer, wallet, memo program], header 2 signers / 1 read-only signer / 1 read-only non-signer, one instruction to the memo program whose only account is the wallet, data `headsup:watch:<valid mint>`, a valid wallet signature over the message, and an empty fee-payer slot. Anything else → 400 without signing.
- Limits: 10 per wallet per hour, 500 per day overall (KV counters). The worst case is 500 × 10,000 lamports = 0.005 devnet SOL a day.
- The Worker makes no network calls for Watch.

**Consequences:**
- Watch works with a 0-SOL wallet. The wallet signs a memo only, so no funds move.
- The sponsor key can be misused only to post more `headsup:watch:<mint>` memos, within the limits.
- If the sponsor runs out of devnet SOL, the app says "Watch isn't available right now" (devnet's error: "This account may not be used to pay transaction fees").
- The app's devnet calls appear in Activity next to the Worker calls (`logRequest`).

## ADR-009: The card screen fetches through the native CardFetcher

**Status:** accepted (P3, 11 Dec).

**Context:**
- The listener fetches cards natively (ADR-001). The card screen (`card/[token]`) also needs the Worker.
- FR-C2 promises that every request appears in `network_log`, and T6/T18 need proof that only tokens are sent and that invalid tokens send nothing.

**Decision:**
- `lib/worker.ts` parses responses and validates tokens; its transport is `HeadsUpListener.fetchCard(token)`, which re-validates natively and uses the same OkHttp client and network log as the listener.
- The card screen calls `HeadsUpListener.dismissCard(token)` on open, because Android auto-cancels a notification only when its body is tapped, not an action button.

**Consequences:**
- One HTTP client, one log, one validation rule on both paths; the Activity screen (P4) shows every request the app made.
- `lib/worker.ts` stays pure and unit-tested with an injected transport.
