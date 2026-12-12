// Which card facts get the amber "look at this fact" emphasis (docs/DESIGN.md §2.3).
// The rules are the Worker's warning rules in worker/src/card.ts buildLines(): keep them in sync.
// These are facts, never verdicts: the words say what is true, the colour only draws the eye.
import { age, pct, usd } from '@/lib/format'
import type { CardFacts } from '@/lib/worker'

export type FactKey = 'liquidity' | 'age' | 'price' | 'change' | 'mint' | 'freeze' | 'top10' | 'honeypot' | 'pools'

export type StandOut = { key: FactKey; text: string }

export const LOW_LIQUIDITY_USD = 25_000
export const TOP10_ATTENTION_PCT = 50

/** Facts the Worker lists as warnings, in the Worker's order. */
export function standOutFacts(f: CardFacts): StandOut[] {
  const out: StandOut[] = []
  if (f.honeypot === 'yes') out.push({ key: 'honeypot', text: 'Flagged as a honeypot: you may not be able to exit' })
  if (f.freeze_authority === true) out.push({ key: 'freeze', text: 'Issuer can freeze tokens' })
  if (f.mint_authority === true) out.push({ key: 'mint', text: 'Issuer can mint more tokens' })
  if (f.top10_pct !== null && f.top10_pct >= TOP10_ATTENTION_PCT)
    out.push({ key: 'top10', text: `Top 10 holders own ${pct(f.top10_pct)}` })
  if (f.liquidity_usd === null) out.push({ key: 'liquidity', text: 'No trading pools found' })
  else if (f.liquidity_usd < LOW_LIQUIDITY_USD)
    out.push({ key: 'liquidity', text: `Only ${usd(f.liquidity_usd)} can be traded` })
  return out
}

export const yesNo = (v: boolean | null) => (v === null ? 'Unknown' : v ? 'Yes' : 'No')

export function priceText(p: number | null): string {
  if (p === null) return 'Unknown'
  return p >= 0.01 ? usd(p) : `$${p.toPrecision(3)}`
}

export type FactRowData = { key: FactKey; label: string; value: string }

/** The full facts list, in reading order. */
export function factRows(f: CardFacts): FactRowData[] {
  return [
    { key: 'liquidity', label: 'Liquidity', value: f.liquidity_usd === null ? 'Unknown' : usd(f.liquidity_usd) },
    { key: 'age', label: 'Pool age', value: f.pool_age_hours === null ? 'Unknown' : age(f.pool_age_hours) },
    { key: 'price', label: 'Price', value: priceText(f.price_usd) },
    { key: 'change', label: '24 h change', value: f.change_24h_pct === null ? 'Unknown' : pct(f.change_24h_pct, true) },
    { key: 'mint', label: 'Issuer can mint more', value: yesNo(f.mint_authority) },
    { key: 'freeze', label: 'Issuer can freeze', value: yesNo(f.freeze_authority) },
    { key: 'top10', label: 'Top 10 holders own', value: f.top10_pct === null ? 'Unknown' : pct(f.top10_pct) },
    {
      key: 'honeypot',
      label: 'Honeypot flag',
      value: f.honeypot === 'yes' ? 'Flagged' : f.honeypot === 'no' ? 'Not flagged' : 'Unknown',
    },
    { key: 'pools', label: 'Trading pools', value: String(f.pools_count) },
  ]
}
