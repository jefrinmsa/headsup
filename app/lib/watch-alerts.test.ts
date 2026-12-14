import { describe, expect, it } from 'vitest'
import { checkedText, checkSummary, sinceWatched, watchBaseline } from './watch-alerts'

const facts = {
  liquidity_usd: 2_000_000,
  pool_age_hours: 900,
  price_usd: 1,
  change_24h_pct: 3,
  mint_authority: false,
  freeze_authority: null,
  top10_pct: 41.5,
  honeypot: 'no' as const,
  pools_count: 4,
}

const base = { liquidityUsd: 2_000_000, priceUsd: 1, mintAuthority: false, freezeAuthority: false, top10Pct: 40 }

describe('watch alerts (FR-A13)', () => {
  it('saves only the compared facts, in the Worker shape', () => {
    expect(watchBaseline(facts)).toEqual({
      liquidity_usd: 2_000_000,
      price_usd: 1,
      mint_authority: false,
      freeze_authority: null,
      top10_pct: 41.5,
    })
  })

  it('says how liquidity and price moved since the watch', () => {
    expect(sinceWatched({ base, last: { ...base, liquidityUsd: 1_940_000, priceUsd: 1.12 } })).toBe(
      'Liquidity −3% · Price +12% since you watched',
    )
    expect(sinceWatched({ base, last: base })).toBe('Liquidity 0% · Price 0% since you watched')
  })

  it('compares only what is known on both sides', () => {
    expect(sinceWatched({ base, last: { ...base, priceUsd: null } })).toBe('Liquidity 0% since you watched')
    expect(sinceWatched({ base: { ...base, liquidityUsd: 0, priceUsd: null }, last: base })).toBeNull()
    expect(sinceWatched({ base, last: null })).toBeNull()
    expect(sinceWatched({ base: null, last: base })).toBeNull()
  })
})

describe('watch freshness', () => {
  it('distinguishes first attempts, stale results and a successful retry', () => {
    const now = 7200000
    expect(checkedText(undefined, now)).toBe('Waiting for the first check')
    const row = { checkedAt: null, attemptedAt: now - 1, dataAt: null }
    expect(checkedText(row, now)).toBe('No result yet. Try Check now.')
    const old = { ...row, checkedAt: now - 3600000, dataAt: now - 3600000 }
    expect(checkedText(old, now)).toBe('No newer result. Last checked 1 h ago · facts from 1 h ago')
    expect(checkedText({ ...old, checkedAt: now }, now)).toBe('Checked just now · facts from 1 h ago')
  })
})

describe('check now summary', () => {
  it('says only what happened', () => {
    expect(checkSummary(false, 25, 100, 0)).toBe('Checked 25 of 100 just now. No new alerts sent for those tokens.')
    expect(checkSummary(false, 2, 2, 0)).toBe('Checked just now. No new alerts sent.')
    expect(checkSummary(false, 2, 3, 1)).toBe('Checked 2 of 3 just now. 1 new alert sent.')
    expect(checkSummary(false, 3, 3, 2)).toBe('Checked just now. 2 new alerts sent.')
    expect(checkSummary(false, 0, 3, 0)).toBe("Couldn't load facts. Check your connection and try again.")
    expect(checkSummary(true, 0, 3, 0)).toBe('A check is already running. Try again in a moment.')
  })
})
