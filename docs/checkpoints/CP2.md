# CP2: Brain (Worker card builder)

| | |
|---|---|
| Date | 11 Dec 2026, 10:55 IST |
| Commit | `0521c68` (P2) and later |
| Worker | `wrangler dev` locally (v0.2.0), real CoinGecko Pro key from `.dev.vars`, KV namespace `CARDS` |

## Results

| # | Test | Result | Notes / evidence |
|---|---|---|---|
| 2.1 | Unit tests | ✓ | `npm test`: **33 passed** (validation, format, card builder on live WIF fixtures and a synthetic risky token, candidates incl. the BONK copycat case, cache hit/miss, 429/timeout → error card, 400s, real-entrypoint boot) |
| 2.2 | Mint card | ✓ | WIF: `card`, symbol `WIF`, lines `Liquidity $3.3M · Pool 3.1 y old · Top 10 hold 45% · −1.7% in 24 h`; authorities false, honeypot unknown, gt_score 78.1, top pool raydium, attribution present |
| 2.3 | Ticker candidates (T7) | ✓ | `$BONK` → 2 candidates. After the fix, the CoinGecko-listed `DezXAZ8z…` ranks first and the unlisted copycat `BonkUg9t…` second. `$WIF` → 1 (look-alikes SWIF/KWIF/wifout excluded). |
| 2.4 | Unknown | ✓ | Random valid address → `unknown`, "No market data found for this address" |
| 2.5 | Validation (T13) | ✓ | `token=hello`, `&text=hi` and a 45-char address each return 400; unit tests also cover a missing token, a bad wallet, POST (405) and a GET with a body (400) |
| 2.6 | Forbidden words (T14) | ✓ | Unit test over all generated lines and variants. The guard catches inflections ("sellable"), so the honeypot line was reworded to "you may not be able to exit". |
| 2.7 | Cache (T15) | ✓ | Second request `cache: hit`; `/health` counters move |
| 2.8 | Latency | ✓ | 10 trending mints: **cold p50 0.98 s / p95 1.40 s** (target ≤ 3.5 s); **warm p50 0.23 s / p95 0.25 s** (target ≤ 0.3 s). Raw numbers: `cp2_latency_*.txt`. |
| 2.9 | Upstream failure (T16) | ✓ | Unit tests: 429 with `retry-after: 12` → 200 `{type:error, retry_after_s:12}`, not cached; timeout → `retry_after_s: 30` |
| 2.10 | Key hygiene | ✓ | The literal key is not in any tracked file (`git grep --cached -F`); fixtures contain no key |
| — | **Deploy to workers.dev** | ✓ | Approved by the user on 11 Dec. `https://heads-up-worker.msajefrin1.workers.dev`, version `d35415fd`. Secret `CG_PRO_API_KEY` set with `wrangler secret put` (piped from `.dev.vars`, never printed). KV `CARDS` bound. |
| 2.2–2.5 live | Live rerun | ✓ | WIF card with the same lines and attribution; `$BONK` → `[DezXAZ8z listed, BonkUg9t unlisted]`; unknown address → `unknown`; three bad inputs → 400 400 400; second call `cache: hit` |
| 2.10 live | Key not in responses | ✓ | The literal key appears in 0 responses (card, health, 400) |
| 2.8 live | Latency from this PC (India → Cloudflare `SIN`) | ✓ / note | **With connection reuse** (how OkHttp behaves): uncached p50 1.14 s / **p95 1.55 s** ✓ (≤ 3.5 s); cached p50 **0.20 s**, p95 1.51 s. The p95 outlier is the first read of a just-written KV key; repeated hot-key reads take 0.09–0.15 s. **New connection per request:** every request pays about 0.35 s of TCP and TLS setup, and `/health` alone takes 0.5–1.0 s. Raw: `cp2_live_*.txt`. The 0.3 s cached target holds for the median, not the first edge read; the NFR-1 end-to-end budget (≤ 3 s cached, ≤ 5 s uncached) has ample headroom. |

## Findings
1. `tokens/{mint}/pools` includes pools where the token is the **quote** side, so price and 24 h change come from the deepest **base-side** pool (API.md §3).
2. Search liquidity is pool-level and can favour copycats. Candidates now carry `listed` (has a CoinGecko coin page) and are ordered listed-first, then by liquidity. All candidates are still shown and the user always chooses.
3. Workers rejects non-handler named exports from the entry module (`VERSION`). The logic moved to `src/app.ts`, and a `SELF.fetch` test now boots the real entrypoint.

## Sign-off
Checkpoint passed: **yes** (local and live). Tagged `cp2`.

Notes for P3:
- CardFetcher must reuse one OkHttp client (keep-alive), which saves about 0.35 s per card.
- `/health` counters are per isolate, so live values vary between requests.
- Optional later: put the Cache API in front of KV to remove the first-edge-read outlier.
