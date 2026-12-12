// Worker client for the app (API.md §2, FR-A4). Pure parsing + an injected transport, so it is unit-testable.
// The app never talks to CoinGecko: the Worker holds the key. Only the token (and, later, an opted-in wallet)
// is ever sent.
import { isAddress } from '@solana/kit'

export const ATTRIBUTION = { text: 'Data by CoinGecko API', url: 'https://www.coingecko.com/en/api' } as const

export type CardFacts = {
  liquidity_usd: number | null
  pool_age_hours: number | null
  price_usd: number | null
  change_24h_pct: number | null
  mint_authority: boolean | null
  freeze_authority: boolean | null
  top10_pct: number | null
  honeypot: 'yes' | 'no' | 'unknown'
  pools_count: number
}

export type Card = {
  type: 'card'
  token: string
  symbol: string | null
  name: string | null
  facts: CardFacts
  lines: string[]
  held?: { amount: number; value_usd: number | null; amount_raw: string; decimals: number }
  fetchedAt: string | null
}

export type Candidate = {
  mint: string
  symbol: string
  name: string | null
  liquidity_usd: number | null
  pool_age_hours: number | null
  listed: boolean
}

export type Candidates = { type: 'candidates'; token: string; candidates: Candidate[] }
export type Unknown = { type: 'unknown'; token: string; message: string }
export type ErrorCard = { type: 'error'; token: string; message: string; retryAfterS: number | null }
export type Invalid = { type: 'invalid'; token: string }

export type WorkerResult = Card | Candidates | Unknown | ErrorCard | Invalid

/** Raw answer from the transport: HTTP status (0 = no response) and body text. */
export type RawResponse = { status: number; body: string | null }
/** `refresh` (C4) asks the Worker for newer facts when its cached card is at least 10 min old. */
export type Transport = (token: string, opts?: { refresh?: boolean }) => Promise<RawResponse>

const TICKER = /^\$[A-Za-z][A-Za-z0-9]{1,9}$/
const ERROR_MESSAGE = "Couldn't load facts"

/** Same rules as the Worker (`validate.ts`) and the native `TokenRule`. */
export function isValidToken(token: string): boolean {
  if (TICKER.test(token)) return true
  return token.length >= 32 && token.length <= 44 && isAddress(token)
}

/** Normalises a route param: decodes `%24WIF`, uppercases tickers. Returns null if it is not a token. */
export function normaliseToken(param: string | string[] | undefined): string | null {
  const raw = Array.isArray(param) ? param[0] : param
  if (!raw) return null
  let s: string
  try {
    s = decodeURIComponent(raw).trim()
  } catch {
    return null
  }
  if (s.startsWith('$')) s = s.toUpperCase()
  return isValidToken(s) ? s : null
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)

function errorCard(token: string, retryAfterS: number | null = null): ErrorCard {
  return { type: 'error', token, message: ERROR_MESSAGE, retryAfterS }
}

/** Turns a raw Worker answer into a typed result. Anything unexpected becomes an error card (T22). */
export function parseCard(token: string, raw: RawResponse): WorkerResult {
  if (raw.status !== 200 || !raw.body) return errorCard(token)
  let o: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(raw.body)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return errorCard(token)
    o = parsed as Record<string, unknown>
  } catch {
    return errorCard(token)
  }
  switch (o.type) {
    case 'card': {
      const f = (typeof o.facts === 'object' && o.facts !== null ? o.facts : {}) as Record<string, unknown>
      const held = typeof o.held === 'object' && o.held !== null ? (o.held as Record<string, unknown>) : null
      const amount = num(held?.amount)
      const raw = str(held?.amount_raw)
      const decimals = num(held?.decimals)
      const honeypot = f.honeypot === 'yes' || f.honeypot === 'no' ? f.honeypot : 'unknown'
      return {
        type: 'card',
        token,
        symbol: str(o.symbol),
        name: str(o.name),
        facts: {
          liquidity_usd: num(f.liquidity_usd),
          pool_age_hours: num(f.pool_age_hours),
          price_usd: num(f.price_usd),
          change_24h_pct: num(f.change_24h_pct),
          mint_authority: bool(f.mint_authority),
          freeze_authority: bool(f.freeze_authority),
          top10_pct: num(f.top10_pct),
          honeypot,
          pools_count: num(f.pools_count) ?? 0,
        },
        lines: Array.isArray(o.lines) ? o.lines.filter((l): l is string => typeof l === 'string').slice(0, 5) : [],
        ...(amount !== null &&
        amount > 0 &&
        raw &&
        /^[1-9]\d{0,19}$/.test(raw) &&
        decimals !== null &&
        Number.isInteger(decimals) &&
        decimals >= 0 &&
        decimals <= 255
          ? { held: { amount, amount_raw: raw, decimals, value_usd: num(held?.value_usd) } }
          : {}),
        fetchedAt: str(o.fetched_at),
      }
    }
    case 'candidates': {
      const list = Array.isArray(o.candidates) ? o.candidates : []
      const candidates: Candidate[] = []
      for (const c of list) {
        if (typeof c !== 'object' || c === null) continue
        const r = c as Record<string, unknown>
        const mint = str(r.mint)
        if (!mint || !isAddress(mint)) continue
        candidates.push({
          mint,
          symbol: str(r.symbol) ?? '',
          name: str(r.name),
          liquidity_usd: num(r.liquidity_usd),
          pool_age_hours: num(r.pool_age_hours),
          listed: r.listed === true,
        })
      }
      if (candidates.length === 0) return { type: 'unknown', token, message: `No Solana token called ${token} found` }
      return { type: 'candidates', token, candidates: candidates.slice(0, 3) }
    }
    case 'unknown':
      return { type: 'unknown', token, message: str(o.message) ?? 'No market data found' }
    case 'error':
      return errorCard(token, num(o.retry_after_s))
    default:
      return errorCard(token)
  }
}

/** Validates first: an invalid token never reaches the transport (T18). */
export async function fetchCard(
  token: string,
  transport: Transport,
  opts?: { refresh?: boolean },
): Promise<WorkerResult> {
  if (!isValidToken(token)) return { type: 'invalid', token }
  try {
    return parseCard(token, await (opts?.refresh ? transport(token, { refresh: true }) : transport(token)))
  } catch {
    return errorCard(token)
  }
}
