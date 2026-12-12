import { describe, expect, it } from 'vitest'
import { factRows, priceText, standOutFacts } from '@/lib/facts'
import type { CardFacts } from '@/lib/worker'

const base: CardFacts = {
  liquidity_usd: 3_300_000,
  pool_age_hours: 27_000,
  price_usd: 0.12,
  change_24h_pct: -1.6,
  mint_authority: false,
  freeze_authority: false,
  top10_pct: 45,
  honeypot: 'unknown',
  pools_count: 20,
}

describe('standOutFacts (mirrors worker/src/card.ts buildLines warnings)', () => {
  it('flags nothing for an established token', () => {
    expect(standOutFacts(base)).toEqual([])
  })

  it('flags every warning fact in the Worker order', () => {
    const risky: CardFacts = {
      ...base,
      honeypot: 'yes',
      freeze_authority: true,
      mint_authority: true,
      top10_pct: 93,
      liquidity_usd: 6100,
    }
    expect(standOutFacts(risky).map((f) => f.key)).toEqual(['honeypot', 'freeze', 'mint', 'top10', 'liquidity'])
    expect(standOutFacts(risky).map((f) => f.text)).toContain('Only $6.1k can be traded')
  })

  it('uses the Worker thresholds exactly', () => {
    expect(standOutFacts({ ...base, top10_pct: 50 }).map((f) => f.key)).toEqual(['top10'])
    expect(standOutFacts({ ...base, top10_pct: 49.9 })).toEqual([])
    expect(standOutFacts({ ...base, liquidity_usd: 24_999 }).map((f) => f.key)).toEqual(['liquidity'])
    expect(standOutFacts({ ...base, liquidity_usd: 25_000 })).toEqual([])
    expect(standOutFacts({ ...base, liquidity_usd: null })[0].text).toBe('No trading pools found')
  })

  it('treats unknown authorities as not flagged', () => {
    expect(standOutFacts({ ...base, mint_authority: null, freeze_authority: null })).toEqual([])
  })

  it('never uses verdict words', () => {
    const all = standOutFacts({
      ...base,
      honeypot: 'yes',
      freeze_authority: true,
      mint_authority: true,
      top10_pct: 99,
      liquidity_usd: 10,
    })
    for (const f of all) expect(f.text).not.toMatch(/\b(safe|legit|scam|rug|buy|sell|good|bad|risky)\b/i)
  })
})

describe('factRows', () => {
  it('lists nine facts with plain values', () => {
    const rows = factRows(base)
    expect(rows).toHaveLength(9)
    expect(rows.find((r) => r.key === 'freeze')?.value).toBe('No')
    expect(rows.find((r) => r.key === 'change')?.value).toBe('−1.6%')
  })

  it('formats tiny prices with significant digits', () => {
    expect(priceText(0.000123456)).toBe('$0.000123')
    expect(priceText(null)).toBe('Unknown')
  })
})
