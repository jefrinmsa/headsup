# Heads Up: API Contract

| | |
|---|---|
| Version | 1.0 (11 Dec 2026) |
| Base URL (prod) | `https://heads-up-worker.msajefrin1.workers.dev` |
| Base URL (dev) | `http://localhost:8787`, which is `http://10.0.2.2:8787` from the emulator |
| Auth | None (public, read-only, rate-limited). All secrets stay in the Worker. |

Contents:
1. [Worker endpoints](#1-worker-endpoints)
2. [Response schemas](#2-response-schemas)
3. [Card building rules](#3-card-building-rules)
4. [CoinGecko calls](#4-coingecko-calls)
5. [Jupiter calls](#5-jupiter-calls)
6. [Errors and limits](#6-errors-and-limits)

---

## 1. Worker endpoints

| Method | Path | Query / body | Response | Pri |
|---|---|---|---|---|
| GET | `/v1/card` | `token` (mint or `$TICKER`, required), `wallet` (optional, base58 32-byte), `refresh` (optional, exactly `1`) | `Card` \| `Candidates` \| `Unknown` \| `ErrorCard` | P0 |
| GET | `/.well-known/assetlinks.json` | none | Android Digital Asset Links statement for the release signing certificate | P0 |
| GET | `/health` | none | `{ ok, cg_ok, cache_hits, cache_misses, version }` | P0 |
| POST | `/v1/watch/prepare` | JSON `{ mint, wallet, blockhash }` (exactly these keys, ≤ 4 KB) | `{ transaction: base64 (unsigned v0 wire tx), fee_payer, memo }` | P0 (P4) |
| POST | `/v1/watch/cosign` | JSON `{ transaction: base64 }` (wallet-signed tx from `prepare`) | `{ transaction: base64 (fully signed), mint }` | P0 (P4) |
| POST | `/v1/seeker/challenge` | JSON `{}` | `SiwsPayload`: `{ domain: "heads-up-worker.msajefrin1.workers.dev", statement, uri, version: "1", chainId: "solana:mainnet", nonce (32 hex), issuedAt, expirationTime (+5 min) }`, stored single-use under the nonce for 5 min | P1 (ADR-011) |
| POST | `/v1/seeker/verify` | JSON `{ address, nonce, signature: base64 (64 bytes), signedMessage: base64 }` (exactly these keys) | `{ seeker: boolean, devices: number, expires_at: string \| null, watch_limit_per_hour: 10 \| 30 }` | P1 (ADR-011) |
| GET | `/v1/token/:mint/details` | none | `Details` | P1 |
| GET | `/v1/quote/exit` | `mint`, `amount` (raw integer, token base units), `taker`, optional `output` = `usdc` (default) \| `skr` | `ExitQuote` (adds `outputMint`, `output`) | P1 |
| GET | `/v1/skr/name` | `address` (mint rule) | `{ domain: "alice.skr" \| null, primary: boolean }`; 503 when mainnet can't be read or `MAINNET_RPC_URL` is unset | P1 (ADR-012) |
| POST | `/v1/execute` | `{ signedTransaction: base64, requestId: string, lastValidBlockHeight: string }` | `{ signature, received } or { error, signature? }` | P1 |
| POST | `/v1/devices` | `{ fcmToken, wallet? }` | `{ ok }` | P2 |
| DELETE | `/v1/devices/:fcmToken` | none | `{ ok }` | P2 |

**Validation (all endpoints):**
- Unknown query parameters cause **400**. GET requests with a body cause **400**.
- `token`: matches the mint rule (base58, 32–44 characters, decodes to 32 bytes) or the ticker rule (`^\$[A-Za-z][A-Za-z0-9]{1,9}$`).
- `wallet`, `taker` and `mint`: mint rule.
- `amount`: positive u64 in base units, encoded as a decimal string.
- Query values are never logged in production. Logs hold the path, status and duration only. Cloudflare's automatic invocation logs are off (`observability.logs.invocation_logs: false` in `wrangler.jsonc`), because they store the full request URL and their redaction only hides parameters whose names look secret (`token`, `key`, …), not `wallet`, `mint`, `taker` or `amount`.
- `/v1/watch/*`: POST only (others → 405), `content-type: application/json`, no query parameters. `blockhash`: base58 of 32 bytes. The shape checks for `cosign` are listed in ADR-008. The Worker never sends to Solana: the app submits the co-signed transaction to devnet itself.
- `/v1/seeker/*` (ADR-011): POST only, JSON, no query parameters. `verify` consumes the nonce first, then checks the Sign-In With Solana message against the stored payload plus `address` with `verifySignIn` (`@solana/wallet-standard-util`), using the public key **derived from `address`**, never one from the request. Only then does it read that same address's Seeker Genesis Tokens on mainnet with `getSeekerGenesisTokens` (`@solana-mobile/skr-genesis-token`) through the `MAINNET_RPC_URL` secret. A verified wallet is stored as `seeker:<address>` → `{ mints, verified_at, expires_at }` for 7 days; a wallet without one has its record removed.

## 2. Response schemas

```ts
type Attribution = { text: "Data by CoinGecko API"; url: "https://www.coingecko.com/en/api" };

type Fact = { key: string; label: string; value: string | number | boolean | null };

type Card = {
  type: "card";
  token: string;                 // mint
  symbol: string | null;
  name: string | null;
  facts: {
    liquidity_usd: number | null;      // top pool reserve_in_usd
    pool_age_hours: number | null;     // now − top pool pool_created_at
    price_usd: number | null;
    change_24h_pct: number | null;
    mint_authority: boolean | null;    // true = issuer can mint more
    freeze_authority: boolean | null;  // true = issuer can freeze
    top10_pct: number | null;          // holders.distribution_percentage.top_10 (Beta)
    honeypot: "yes" | "no" | "unknown";
    gt_score: number | null;
    pools_count: number;
    top_pool: { address: string; dex: string | null } | null;
  };
  lines: string[];               // plain-language, warnings first (see §3)
  held?: { amount: number; amount_raw: string; decimals: number; value_usd: number | null };   // only when wallet given and token held
  attribution: Attribution;
  fetched_at: string;            // ISO time of CoinGecko fetch (cache time)
  cache: "hit" | "miss";
};

type Candidates = {
  type: "candidates";
  token: string;                 // "$WIF"
  candidates: Array<{ mint: string; symbol: string; name: string | null;
                      liquidity_usd: number | null; pool_age_hours: number | null;
                      listed: boolean }>;   // ≤ 3; listed-on-CoinGecko first, then by liquidity
  attribution: Attribution; fetched_at: string; cache: "hit" | "miss";
};

type Unknown = { type: "unknown"; token: string; message: string; attribution: Attribution };

type ErrorCard = { type: "error"; token: string; message: string; retry_after_s?: number };

type Details = {
  type: "details"; mint: string; fetched_at: string; attribution: Attribution;
  pools: Array<{ address: string; name: string | null; dex: string | null; liquidity_usd: number | null; side: "base" | "quote" }>;
  candles: Array<{ at: number; close: number }> | null;  // hourly USD closes, timestamp in seconds
  liquidity_events: "unavailable" | "error" | Array<{ usd: number | null; at: string; tx: string }>;
};

type ExitQuote = {
  inputMint: string; taker: string; inAmount: string; outAmount: string; minimumOutAmount: string;
  priceImpact: number | null; feeBps: number | null; solFeeLamports: number;
  requestId: string; transaction: string; expireAt: string | null; lastValidBlockHeight: string | null;
};
```

### Example: card

```json
{
  "type": "card",
  "token": "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  "symbol": "WIF",
  "name": "dogwifhat",
  "facts": {
    "liquidity_usd": 4210000, "pool_age_hours": 17520, "price_usd": 1.23, "change_24h_pct": -3.1,
    "mint_authority": false, "freeze_authority": false, "top10_pct": 31.2, "honeypot": "no",
    "gt_score": 87.5, "pools_count": 12, "top_pool": { "address": "…", "dex": "raydium" }
  },
  "lines": ["Liquidity $4.2M", "Pool 2 y old", "Top 10 hold 31%", "−3.1% in 24 h"],
  "attribution": { "text": "Data by CoinGecko API", "url": "https://www.coingecko.com/en/api" },
  "fetched_at": "2026-12-12T10:00:00Z",
  "cache": "hit"
}
```

*(Values are illustrative.)*

## 3. Card building rules

**Top pool:** the pool with the highest `reserve_in_usd` among `tokens/{mint}/pools`. It gives `liquidity_usd`, `pool_age_hours` and `top_pool`.

**Price and 24 h change** come from the deepest pool where the token is the **base** side. `tokens/{mint}/pools` also returns pools where it is the quote token (e.g. "wifout / $WIF"), whose `price_change_percentage` describes the other token. If the token appears only as a quote, `price_usd` = `quote_token_price_usd` and `change_24h_pct` = null.

**Ticker candidates:**
- Group `search/pools` results by base token.
- Keep only exact (case-insensitive, `$`-stripped) symbol matches.
- Order: tokens with a CoinGecko coin page (`included[].attributes.coingecko_coin_id` not null → `listed: true`) first, then by deepest pool in the search results.
- Why: search liquidity is pool-level and can favour copycats. On 11 Dec, `$BONK` ranked an unlisted `BonkUg9t…` ($1.7M) above the real `DezXAZ8z…` ($188k in the search results).
- Every candidate is still returned. The user always chooses.

**Plain lines,** in this order (warnings first, at most 5):

| Condition | Line |
|---|---|
| `honeypot == "yes"` | "Flagged as a honeypot: you may not be able to exit" |
| `freeze_authority == true` | "Issuer can freeze tokens" |
| `mint_authority == true` | "Issuer can mint more tokens" |
| `liquidity_usd < 25,000` | "Only $X can be traded" |
| always | "Liquidity $X" (if not already shown) |
| `pool_age_hours < 24` | "Pool N h old"; otherwise "Pool N d old" or "N y old" |
| `mint_authority == false` and `freeze_authority == false` | "Issuer can't mint more or freeze tokens" (added 11 Dec, CP3: otherwise "no warning" and "not checked" look the same; omitted when either is unknown) |
| `top10_pct ≥ 50` | "Top 10 hold N%" (shown in any case, but with the warnings if ≥ 50) |
| no pools | "No trading pools found" (warning) |
| `change_24h_pct` present | "±N% in 24 h" |

**Notification mapping (CardNotifier; `CardModel.kt`, tested against recorded Worker responses):**
- **card:**
  - Title: `"$SYMBOL · Liquidity $X"`, or `"<first 6 chars>… · Liquidity $X"` when there's no symbol. No liquidity → just the symbol.
  - Text: the first 3 lines that are not the `"Liquidity $X"` line (already in the title), joined with `" · "`. Warnings therefore stay first.
  - Big text: all lines.
  - If held: prefix text and big text with `"You hold $V · "`.
  - Actions: Details, Watch (`?action=watch`), and Exit (`?action=exit`) only when held.
- **candidates:** title `"N tokens called $TICKER"`, text `"Tap to choose"`, big text one row per candidate (name · mint prefix…suffix · liquidity · "on CoinGecko" when listed). No token is ever picked automatically.
- **unknown:** title `"<prefix>… · No market data"`, text = the Worker's message.
- **error** (non-200, no response, bad JSON, unknown type): title `"<prefix>… · Couldn't load facts"`, text `"Couldn't load facts. Tap to retry"`; tapping opens the card screen, which fetches again.
- Subtext: `"Data by CoinGecko API · from <App>"` (error cards show no data, so only `"from <App>"`).
- Identity: the requested token, never the token named in the response. Notification id = `token.hashCode()`.
- Third-party text (symbol, name) is stripped of control and bidi-override characters and length-capped.

**Forbidden words** in any line: safe, legit, scam, rug, buy, sell, moon, recommend, including inflections such as "selling" and "sellable". A Worker unit test checks this.

**Formatting:** USD uses compact notation ($6.1k, $4.2M). Percentages have 0 decimals when ≥ 10 and 1 decimal otherwise.

**Pool fallback (P1):** if `tokens/{addr}/info` returns 404 *and* `tokens/{addr}/pools` is empty, try `pools/{addr}`, because people paste pair addresses from DEX screeners. If that finds a pool, build the card for its base token and add the line "Pool address. Showing its token".

## 4. CoinGecko calls

**Base:** `https://pro-api.coingecko.com/api/v3`. **Header:** `x-cg-pro-api-key: $CG_PRO_API_KEY`. **Timeout:** 2 s. **Plan:** Analyst (complimentary for the hackathon until 31 Dec).

| Use | Request | Fields used | Cache |
|---|---|---|---|
| Token facts | `GET /onchain/networks/solana/tokens/{mint}/info` | `attributes.symbol`, `name`, `mint_authority`, `freeze_authority`, `is_honeypot`, `holders.distribution_percentage.top_10` (holders data is **Beta**), `gt_score` | `card:<mint>` 1 h |

**Verified against a live response (11 Dec 2026, WIF mint):**
- `mint_authority`, `freeze_authority` and `is_honeypot` are **strings** (`"yes"`, `"no"`, `"unknown"`), not booleans. Map `"yes"` → `true`, `"no"` → `false`, anything else → `null`.
- `symbol` can include a leading `$` (`"$WIF"`). Strip it before display and before comparing candidates.
- `holders.distribution_percentage.top_10` is a **string** (`"44.9141"`). Parse it as a float.
- `gt_score` is a float (`78.07…`).
- `holders.count` is available too. Typical latency is about 1.2 s cold.
| Liquidity, age, change | `GET /onchain/networks/solana/tokens/{mint}/pools` | `data[].attributes.address`, `reserve_in_usd`, `pool_created_at`, `price_change_percentage.h24`, `base_token_price_usd`, `volume_usd.h24`; `relationships.dex.data.id` | same |
| Ticker candidates | `GET /onchain/search/pools?query={TICKER}&network=solana&include=base_token` | `data[].attributes.reserve_in_usd`, `pool_created_at`; `relationships.base_token.data.id` (`solana_<mint>`); `included[].attributes.symbol`, `name` | `cands:<TICKER>` 1 h |
| "You hold this" (P1) | `GET /onchain/wallets/{wallet}/balances?networks=solana` | `data.attributes.balances[]`: `network`, `address`, `balance`, `balance_raw`, `decimals`, `value_usd` | `bal:<wallet>` 10 min |
| Chart (P1) | `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour?limit=24` | `ohlcv_list` | `ohlcv:<pool>` 10 min |
| Liquidity removals (P1) | `GET /onchain/networks/solana/pools/{pool}/liquidity_events` | `kind`, amounts in USD, `tx_hash`, `block_timestamp` | `liq:<pool>` 5 min |
| Pool fallback (P1) | `GET /onchain/networks/solana/pools/{addr}` | `relationships.base_token.data.id` | `card:<addr>` 1 h |

> **Liquidity events coverage:** on Solana they cover **PumpSwap and Meteora DAMM v2 only** (history from May 2026). Other DEXes return 400. The Worker calls the endpoint only when the top pool's DEX id is one of those two (check the exact DEX ids with a live call) and returns `"unavailable"` otherwise.

> **Check field names** against the CoinGecko MCP or docs MCP before coding. The search pools `include` parameter and the response shape of the wallet balances endpoint are the two to check first.

**Credit estimate (hackathon):**
- 2 calls per new mint card and 1 per new ticker, cached for 1 h.
- Development plus demo is under 5,000 calls.

### Example requests

```bash
CG="https://pro-api.coingecko.com/api/v3"; H="x-cg-pro-api-key: $CG_PRO_API_KEY"
curl -s "$CG/onchain/networks/solana/tokens/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm/info" -H "$H"
curl -s "$CG/onchain/networks/solana/tokens/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm/pools" -H "$H"
curl -s "$CG/onchain/search/pools?query=WIF&network=solana&include=base_token" -H "$H"
curl -s "$CG/onchain/wallets/<WALLET>/balances?networks=solana" -H "$H"
```

## 5. Jupiter calls (P1, mainnet)

**Base:** `https://api.jup.ag/swap/v2`. Use `JUP_API_KEY` as a Worker secret when available. The Worker also tries keyless requests and handles upstream throttling or authorization failures.

| Step | Request | Notes |
|---|---|---|
| Quote + transaction | `GET /order?inputMint={mint}&outputMint={USDC EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v or SKR SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3}&amount={raw}&taker={wallet}` | The Worker maps `output` to the mint itself and rejects an order whose `outputMint` differs. USDC itself, and SKR into SKR, are refused. | Without `taker` it returns a quote only (`transaction: null`). Slippage is set by Jupiter's estimator. The response includes `requestId`, `inAmount`, `outAmount`, `feeBps` and price impact. |
| Execute | `POST /execute` with body `{ "signedTransaction": "<base64>", "requestId": "<id>" }` | Jupiter lands it (priority fee and polling handled) and returns status and signature |

**App side:**
1. Decode the base64 transaction to bytes.
2. Call `signTransactions([bytes])` through the extended wallet provider (`SeekerConnect.signTransactions`).
3. Check that the message is unchanged and that the reviewed wallet signed. Encode and POST with the original request ID. The app sends an empty `lastValidBlockHeight` when Jupiter omitted it, and the Worker leaves it out of the upstream request.

## 6. Errors and limits

| Status | When | Body |
|---|---|---|
| 200 | Success, including `unknown` and `error` card types (the app always gets a renderable card) | Card types above |
| 400 | Validation failure | `{ "error": "invalid_token" \| "unknown_param" \| … }` |
| 400 | `/v1/seeker/verify`: unknown, used or expired nonce; signature not by `address` or message not the issued one | `{ "error": "expired_nonce" \| "invalid_signature" \| …, "message" }` |
| 429 | Over 60 requests/min per IP; `/v1/watch/cosign`: over 10 per wallet per hour or 500 per day; for a verified Seeker owner (ADR-011) over 30 per phone (SGT mint) per hour or 500 per day from a separate Seeker pool | `{ "error": "rate_limited", … }` |
| 503 | `/v1/watch/*` without a usable `DEVNET_FEE_PAYER_KEY` | `{ "error": "sponsor_unavailable", "message" }` |
| 503 | `/v1/seeker/challenge` and `/v1/seeker/verify` without `MAINNET_RPC_URL` (the challenge is refused, so the wallet is never asked to sign), or `/v1/seeker/verify` when mainnet can't be read (never reported as "no Seeker") | `{ "error": "seeker_check_unavailable", "message" }` |
| 502 | Upstream (Jupiter) failure on quote or execute | `{ "error": "upstream", "detail": "…" }` |

- **`refresh=1`** (card screen's Refresh, C4): for a mint whose cached card is at least 10 min old (`fetched_at`), the Worker fetches fresh facts and re-caches them (`cache: "miss"`). A younger cached card is returned as is (`cache: "hit"`), so each mint costs CoinGecko at most about six extra fetches an hour. If the fresh fetch fails, the cached card is returned instead of an error. Ignored for tickers; any other value, or a repeated `refresh`, is `400 unknown_param`.
- **CoinGecko failures** on `/v1/card` return 200 with `{ type: "error", message: "Couldn't load facts", retry_after_s }`, so a notification can still be shown.
- **Timeouts:** CoinGecko 2 s per call (calls run in parallel); Jupiter 5 s.
