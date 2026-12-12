# CLAUDE.md: Heads Up

Instructions for coding agents working in this repository. Read this first, then the doc for the area you're touching.

## What we're building

Heads Up is a native Android app (Expo + a custom Kotlin module) for the Long Tail hackathon, Seeker Mobile Apps track, which closes **15 Dec 2026, 23:59 UTC**.

When a chat notification contains a Solana token address or `$TICKER`, Heads Up detects it on the device and posts a CoinGecko fact card as its own notification within seconds. From the card the user can **Watch** the token (devnet memo signed with Mobile Wallet Adapter) or **Exit** a held token (Jupiter swap to USDC, mainnet, signed with MWA).

- Product: [docs/PRD.md](docs/PRD.md)
- Requirements: [docs/TRD.md](docs/TRD.md)
- Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Plan and current milestone: [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
- UI design system: [docs/DESIGN.md](docs/DESIGN.md)

## Hard invariants (never break these)

1. **Message text never leaves the listener.** The Kotlin service reads notification text, detects tokens, and drops the text.
   - Never log it (no `Log.d(text)`), persist it, pass it to JS, or send it over the network.
   - Only token strings (and an opt-in public wallet address) go to the Worker.
   - The privacy test (T6) must keep passing.
2. **The CoinGecko key never ships in the APK.** It lives only as a Worker secret (`CG_PRO_API_KEY`).
   - The app knows only `EXPO_PUBLIC_WORKER_URL`.
   - Never add a CoinGecko key to `app/`, `app.json`, `.env` files read by Expo, or the Kotlin code.
3. **Facts, not verdicts.** Cards show liquidity, age, authorities, holder share and change. Never write "safe", "legit", "scam" or a buy/sell recommendation.
4. **Never guess a ticker.** A `$TICKER` with one or more matches returns a *candidates* card (up to 3). Never auto-select, even when one candidate dominates.
5. **The pipeline is native.** Detect → fetch → post the card happens in Kotlin inside the listener process, so it works when the React Native app is closed.
   - JS reads history and receives events only when it is running.
   - Don't move the fetch or notify into JS. See ADR-001 in [docs/DECISIONS.md](docs/DECISIONS.md).
6. **All signing goes through Mobile Wallet Adapter** (Seeker Connect, via `useSeekerWallet()`). The app never holds private keys.
7. **"Data by CoinGecko API"** appears on every screen and card that shows CoinGecko data. It's a hackathon requirement.
8. **The judge path must work on an emulator** with Fake Wallet or Mock MWA on devnet, with no mainnet funds.

## Stack

| Layer | Tech |
|---|---|
| App | Expo SDK 58, React Native 0.88, expo-router, TypeScript, `@solana/kit`, `@tanstack/react-query`. Scaffolded with `npx solana-mobile@latest create --template expo-kit-minimal`. |
| Wallet | `@solana-mobile/seeker-connect-react-native` through the template's `components/seeker-wallet-provider.tsx` (`useSeekerWallet()`). Extend that provider; don't replace it. |
| Native module | Local Expo module `app/modules/headsup-listener` (Kotlin, Expo Modules API). It contains `NotificationListenerService`, `Detector`, `CardFetcher` (OkHttp), `CardNotifier` (NotificationCompat) and `MentionStore` (SQLite). |
| Worker | Cloudflare Workers (TypeScript), KV for the card cache. Optional D1 for devices (stretch). |
| Data | CoinGecko Pro API (Analyst), `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key` |
| Swaps | Jupiter Swap API v2: `https://api.jup.ag/swap/v2/order` and `/execute`, proxied by the Worker; output USDC or SKR |
| Tests | Vitest (app and Worker), JUnit (Kotlin detector), manual and instrumented checks from [docs/TEST_PLAN.md](docs/TEST_PLAN.md) |

## Repository map

```
app/                               Expo app (template expo-kit-minimal, keep its structure)
  app/                             expo-router routes
    _layout.tsx                    providers + stack; cold deep links get Home underneath (anchor)
    index.tsx                      Home: status and fix-its, recent cards, Watching, hidden-preview hint
    onboarding.tsx                 one screen: what it does, privacy, setup steps with live status, test button
    card/[token].tsx               card, candidates, unknown, error; Watch, Exit, Details; deep link target
    activity.tsx                   mentions + network log, Clear data
    settings.tsx                   chat apps (mute), permissions, wallet, cluster switch, holdings opt-in
    privacy.tsx                    privacy policy
    dev.tsx                        debug builds only: template wallet/network panels, listener panel (e2e uses it)
  components/
    seeker-wallet-provider.tsx     template wallet provider, extended with signTransaction (via SeekerConnect.signTransactions)
    setup-steps.tsx                setup pieces shared by onboarding, Home and Settings
    card-view.tsx                  card hero, metric grid, "Stands out", facts list; candidates, empty/error states, skeleton
    watch-sheet.tsx                Watch (sponsored devnet memo)
    seeker-check.tsx               Settings → Seeker: Seeker Genesis Token check (ADR-011)
    exit-sheet.tsx                 Exit into USDC or SKR (Jupiter quote → sign → execute, mainnet only)
    token-details.tsx              Details: hourly chart, pools, liquidity events
    card-preferences.tsx           holdings opt-in → setConfig({ wallet })
    attribution.tsx                "Data by CoinGecko API"
    ui.tsx                         design-system components (Screen, Group/Row, Button, Sheet, StatusRow, Callout…)
    icon.tsx                       Material Symbols icons (fonts bundled, loaded in _layout)
  constants/theme.ts               design tokens: colour, type, space, radius (see docs/DESIGN.md)
  features/account|network/        template wallet and network features (network provider holds the cluster)
  features/listener/               debug listener panel shown in dev.tsx
  hooks/use-listener-state.ts      live permissions, chat apps and mentions for Home, onboarding, Settings
  lib/
    worker.ts                      typed card client (pure parsing; transport injected)
    worker-transport.ts            card transport: native fetchCard (same OkHttp client and network log)
    watch.ts                       Watch flow (ADR-008)
    skr-name.ts                    .skr name beside the wallet address (GET /v1/skr/name)
    seeker.ts                      Seeker check flow: challenge → wallet signIn → verify (ADR-011)
    watch-alerts.ts                Watch baseline and "Since you watched" words (rules live in WatchRules.kt)
    exit.ts                        Exit flow
    prototype-six-api.ts           JS transport for Exit and details calls (logged via logRequest)
    storage.ts                     AsyncStorage: onboarding, settings, watchlist
    format.ts                      copy of worker/src/format.ts (keep in sync)
    facts.ts                       fact rows and "Stands out" rules (mirror worker/src/card.ts buildLines)
  utils/time.ts                    relative times ("4 min ago")
  plugins/                         config plugins: debug network security, release signing, compressed native libs
  e2e/                             emulator scripts: Fake Wallet suite, judge path, latency, TalkBack tools
  modules/headsup-listener/        local Expo module
    index.ts                       JS API types (TRD §4.1)
    android/src/main/AndroidManifest.xml
    android/src/main/java/com/headsup/listener/
      HeadsUpListenerService.kt    onNotificationPosted → TextExtractor → Detector → Dedupe → CardPipeline
      TextExtractor.kt             builds the one string the Detector sees (never logged or stored)
      Detector.kt                  regex + base58 32-byte validation + ticker rules (pure, unit-tested)
      Base58.kt                    decoder (no dependency)
      Dedupe.kt                    per-token hour window + per-app flood control
      CardPipeline.kt              fetch → notify → record latency, on Dispatchers.IO
      CardFetcher.kt               OkHttp GET {workerUrl}/v1/card; writes network log
      CardModel.kt                 pure parser of Worker answers for the notification
      CardNotifier.kt              channel "cards"; actions as deep-link PendingIntents
      TestNotifier.kt              "Alpha Calls (test)" sample notification
      MentionStore.kt              SQLite: mentions, network_log, watches (no message text columns)
      WatchRules.kt                Watch alert rules: compare watched facts with the baseline (pure, unit-tested)
      WatchChecker.kt              hourly JobScheduler job (WatchJobService): re-check watched mints, post alerts
      Prefs.kt                     allowlist, workerUrl, wallet (opt-in), dedupe map, hidden-preview counts
      HeadsUpListenerModule.kt     Expo module: JS API + events
    android/src/test/              JUnit: Base58, Detector corpus, Dedupe, CardModel, CardFetcher URL, WatchRules
worker/
  src/index.ts                     entrypoint (default handler only; logs path, status, ms)
  src/app.ts                       router, rate limit, KV cache, card endpoints
  src/card.ts                      card and candidates builders (pure)
  src/coingecko.ts                 CoinGecko client (key header, 2 s timeout)
  src/holder.ts                    holdings and token details
  src/jupiter.ts                   Exit quote / execute proxy (output USDC or SKR, mint pinned)
  src/watch.ts                     Watch prepare and exact-shape co-sign (ADR-008); Seeker allowance per SGT
  src/skr.ts                       .skr reverse lookup with KV cache (ADR-012)
  src/seeker.ts                    Seeker Genesis Token check: SIWS challenge/verify + mainnet SGT lookup (ADR-011)
  src/validate.ts                  token format checks (reject anything else)
  src/format.ts, src/types.ts      line formatting, response types
  scripts/watch-e2e.mjs            Watch check against a running Worker and devnet
  scripts/sgt-check.mjs            live SGT lookup check against mainnet (from a computer)
  wrangler.jsonc                   KV, rate limit, observability (invocation logs off)
dapp-store/                        Solana dApp Store: listing.json, media/, make-media.mjs, check.mjs
corpus/messages.jsonl              labelled detector test messages (114)
docs/                              all specs; docs/checkpoints/ holds the evidence per checkpoint
```

## Commands

```bash
# app
cd app
npm run android            # build + install dev client + start Metro
npm run dev                # Metro only (dev client already installed)
npm run test               # vitest
npm run lint:check && npm run format:check
npx tsc --noEmit
cd android && ./gradlew :headsup-listener:testDebugUnitTest   # Kotlin unit tests (after prebuild)

# worker
cd worker
npx wrangler dev           # local on :8787 (emulator reaches it at http://10.0.2.2:8787)
npm run test
npx wrangler deploy
npx wrangler secret put CG_PRO_API_KEY

# device helpers (dev only)
adb shell cmd notification allow_listener com.headsup.seeker/com.headsup.listener.HeadsUpListenerService
adb shell cmd notification post -t "Alpha Calls" test1 "new gem EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm sending now"
adb logcat -s HeadsUp
```

> `com.android.shell` (the sender of `cmd notification post`) is allowlisted only in **debug** builds.

## Conventions

- **TypeScript:** strict mode. No `any` in Worker response types. Name files after the feature (`features/cards/card-view.tsx`), matching the template style.
- **Kotlin:**
  - No Android dependencies in `Detector`, `Base58` or `Dedupe`, so they stay pure JVM-testable.
  - Use coroutines on `Dispatchers.IO` for network calls, and never block `onNotificationPosted`.
- **Logging:**
  - Tag `HeadsUp`. Log token strings and package names only, never notification text, titles or conversation names.
  - In release builds, logging of tokens is off too.
- **Errors:** every network failure produces a visible state (a card that says "Couldn't load facts, tap to retry"), never a silent drop.
- **Copy:** plain words a newcomer understands, for example "Issuer can freeze tokens" rather than "freeze_authority != null".
- **Commits:** small, one concern each. Run `npm run lint:check && npm run test` in `app/` and `worker/` before committing.

## Working agreements for agents

- **Working alongside Codex:** Codex works on this repo at the same time, in `D:\hu-codex` on `codex/` branches. Follow [AGENTS.md](AGENTS.md) §2 and keep [docs/COLLAB.md](docs/COLLAB.md) current: claim a task and its paths before starting, claim the emulator before using it, and never edit paths Codex has locked.
- **Check facts before coding:**
  - Use the CoinGecko MCP or docs MCP for endpoint and field details. Field names must match [docs/API.md](docs/API.md); update that doc if the API differs.
  - Use the Solana Mobile agent skills for MWA and Seeker Connect usage.
  - If the docs disagree with this file, trust the docs and update this file.
- **Follow [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) in order.** Don't start stretch items (P2) before the P0 gates pass.
- **Wallet first:** before writing feature code, confirm connect and sign work with Fake Wallet on the emulator (the hackathon's own advice).
- **When you change behaviour, update the doc that specifies it in the same change:** detection rules → DETECTION_SPEC, endpoints → API, decisions → DECISIONS.
- **Never commit secrets:** `.env`, `.dev.vars`, keystores and `google-services.json` are gitignored.
- **Ask the user before:** publishing a GitHub release, deploying the Worker to production, spending mainnet funds, or submitting on Superteam Earn.

## Definition of done (per feature)

- [ ] Meets its TRD requirement IDs, with acceptance criteria checked.
- [ ] Tests added or updated (unit where pure; manual steps recorded in TEST_PLAN otherwise).
- [ ] No message text in logs, storage or network (grep `getCharSequence` usages).
- [ ] CoinGecko attribution visible where data is shown.
- [ ] Works on the emulator with Fake Wallet; release build still has no key (T11).
