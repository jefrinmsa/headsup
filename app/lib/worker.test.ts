import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { fetchCard, isValidToken, normaliseToken, parseCard } from './worker'

// Same recorded Worker responses as the Kotlin CardModelTest (one contract, two clients).
const fixture = (name: string) =>
  readFileSync(
    fileURLToPath(new URL(`../modules/headsup-listener/android/src/test/resources/cards/${name}`, import.meta.url)),
    'utf8',
  )

const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
const ok = (name: string) => ({ status: 200, body: fixture(name) })

describe('isValidToken / normaliseToken', () => {
  it('accepts mints and tickers, rejects everything else', () => {
    expect(isValidToken(WIF)).toBe(true)
    expect(isValidToken('$WIF')).toBe(true)
    expect(isValidToken('notatoken')).toBe(false)
    expect(isValidToken('$W')).toBe(false)
    expect(isValidToken(`${WIF}a`)).toBe(false)
    expect(isValidToken('z'.repeat(32))).toBe(false)
    expect(isValidToken('$WIF&text=hi')).toBe(false)
  })

  it('decodes route params and uppercases tickers', () => {
    expect(normaliseToken('%24wif')).toBe('$WIF')
    expect(normaliseToken('$BONK')).toBe('$BONK')
    expect(normaliseToken([WIF])).toBe(WIF)
    expect(normaliseToken('notatoken')).toBeNull()
    expect(normaliseToken('%E0%A4%A')).toBeNull()
    expect(normaliseToken(undefined)).toBeNull()
  })
})

describe('parseCard (T22)', () => {
  it('parses a live card', () => {
    const r = parseCard(WIF, ok('card_wif.json'))
    expect(r.type).toBe('card')
    if (r.type !== 'card') return
    expect(r.symbol).toBe('WIF')
    expect(r.facts.liquidity_usd).toBeCloseTo(3264225.3358)
    expect(r.facts.mint_authority).toBe(false)
    expect(r.lines[0]).toBe('Liquidity $3.3M')
    expect(r.held).toBeUndefined()
  })

  it('parses held and warnings', () => {
    const r = parseCard('7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', ok('card_risky_held.json'))
    if (r.type !== 'card') throw new Error(r.type)
    expect(r.facts.freeze_authority).toBe(true)
    expect(r.held).toEqual({ amount: 1200, amount_raw: '1200000', decimals: 3, value_usd: 42.5 })
    expect(r.lines[0]).toBe('Issuer can freeze tokens')
  })

  it('parses candidates in Worker order (listed first)', () => {
    const r = parseCard('$BONK', ok('candidates_bonk.json'))
    if (r.type !== 'candidates') throw new Error(r.type)
    expect(r.candidates.map((c) => [c.mint.slice(0, 8), c.listed])).toEqual([
      ['DezXAZ8z', true],
      ['BonkUg9t', false],
    ])
  })

  it('parses unknown and error', () => {
    expect(parseCard('x', ok('unknown.json'))).toMatchObject({
      type: 'unknown',
      message: 'No market data found for this address',
    })
    expect(parseCard(WIF, ok('error_429.json'))).toMatchObject({ type: 'error', retryAfterS: 12 })
  })

  it('turns anything unexpected into an error card', () => {
    for (const raw of [
      { status: 0, body: null },
      { status: 500, body: '{}' },
      { status: 400, body: '{"error":"invalid_token"}' },
      { status: 200, body: '<html>' },
      { status: 200, body: '[]' },
      { status: 200, body: '{"type":"surprise"}' },
    ]) {
      expect(parseCard(WIF, raw).type).toBe('error')
    }
  })

  it('keeps the requested token as identity', () => {
    const r = parseCard(WIF, { status: 200, body: fixture('card_wif.json').replace(WIF, 'other') })
    expect(r.token).toBe(WIF)
  })
})

describe('fetchCard', () => {
  it('never calls the transport for an invalid token (T18)', async () => {
    const transport = vi.fn()
    expect(await fetchCard('notatoken', transport)).toEqual({ type: 'invalid', token: 'notatoken' })
    expect(transport).not.toHaveBeenCalled()
  })

  it('sends only the token', async () => {
    const transport = vi.fn().mockResolvedValue(ok('card_wif.json'))
    const r = await fetchCard(WIF, transport)
    expect(transport).toHaveBeenCalledWith(WIF)
    expect(r.type).toBe('card')
  })

  it('maps a transport failure to an error card', async () => {
    const r = await fetchCard(WIF, vi.fn().mockRejectedValue(new Error('boom')))
    expect(r.type).toBe('error')
  })
})
