import { toUint8Array } from 'js-base64'
import { describe, expect, it, vi } from 'vitest'
import {
  checkSeeker,
  currentStatus,
  seekerSummary,
  isOurPayload,
  SEEKER_MESSAGES,
  SEEKER_TIMEOUT_MS,
  SeekerError,
  SIWS_DOMAIN,
  type SeekerDeps,
  type SiwsPayload,
} from './seeker'

const WALLET = '9dyywXoUhFYGcqbVgxSBTnYdWPiUeGWvLnUoTZ9Rjdmm'
const OTHER = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
const WORKER = 'https://w.example'
const PAYLOAD: SiwsPayload = {
  domain: SIWS_DOMAIN,
  statement: 'Heads Up: verify…',
  uri: `https://${SIWS_DOMAIN}`,
  version: '1',
  chainId: 'solana:mainnet',
  nonce: '0123456789abcdef0123456789abcdef',
  issuedAt: '2026-12-12T10:00:00.000Z',
  expirationTime: '2026-12-12T10:05:00.000Z',
}

type Opts = {
  challenge?: unknown
  challengeStatus?: number
  verify?: unknown
  verifyStatus?: number
  signer?: string
  signError?: unknown
  offline?: boolean
}

function fake(o: Opts = {}) {
  const bodies: Record<string, unknown> = {}
  const signed: unknown[] = []
  const logs: [string, string, string, number][] = []
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
  const deps: SeekerDeps = {
    workerUrl: WORKER + '/',
    fetch: async (url, init) => {
      if (o.offline) throw new Error('offline')
      const path = url.replace(WORKER, '')
      bodies[path] = JSON.parse(String(init.body))
      if (path === '/v1/seeker/challenge') return json('challenge' in o ? o.challenge : PAYLOAD, o.challengeStatus)
      return json(
        o.verify ?? { seeker: true, devices: 1, expires_at: '2026-12-19T10:00:00.000Z', watch_limit_per_hour: 30 },
        o.verifyStatus,
      )
    },
    signIn: async (p) => {
      signed.push(p)
      if (o.signError) throw o.signError
      return {
        address: o.signer ?? p.address ?? WALLET,
        signature: new Uint8Array(64).fill(1),
        signedMessage: new Uint8Array([104, 105]),
      }
    },
    log: (m, p, q, s) => logs.push([m, p, q, s]),
    now: () => 42,
  }
  return { deps, bodies, signed, logs }
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return 'resolved'
  } catch (e) {
    expect(e).toBeInstanceOf(SeekerError)
    expect((e as SeekerError).message).toBe(SEEKER_MESSAGES[(e as SeekerError).code])
    return (e as SeekerError).code
  }
}

describe('checkSeeker (ADR-011)', () => {
  it('signs the issued payload for the connected wallet and posts exactly four fields', async () => {
    const f = fake()
    const s = await checkSeeker(WALLET, f.deps)
    expect(s).toEqual({
      address: WALLET,
      seeker: true,
      devices: 1,
      watchLimitPerHour: 30,
      expiresAt: Date.parse('2026-12-19T10:00:00.000Z'),
      checkedAt: 42,
    })
    expect(f.signed).toEqual([{ ...PAYLOAD, address: WALLET }])
    const body = f.bodies['/v1/seeker/verify'] as Record<string, string>
    expect(Object.keys(body).sort()).toEqual(['address', 'nonce', 'signature', 'signedMessage'])
    expect(body.address).toBe(WALLET)
    expect(body.nonce).toBe(PAYLOAD.nonce)
    expect(toUint8Array(body.signature)).toEqual(new Uint8Array(64).fill(1))
    expect(toUint8Array(body.signedMessage)).toEqual(new Uint8Array([104, 105]))
    expect(f.logs.map((l) => `${l[1]} ${l[3]}`)).toEqual(['/v1/seeker/challenge 200', '/v1/seeker/verify 200'])
  })

  it('lets the wallet pick the account when none is connected', async () => {
    const f = fake({ signer: OTHER })
    const s = await checkSeeker(undefined, f.deps)
    expect(f.signed).toEqual([PAYLOAD])
    expect(s.address).toBe(OTHER)
    expect((f.bodies['/v1/seeker/verify'] as Record<string, string>).address).toBe(OTHER)
  })

  it('reports no Seeker plainly', async () => {
    const f = fake({ verify: { seeker: false, devices: 0, expires_at: null, watch_limit_per_hour: 10 } })
    expect(await checkSeeker(WALLET, f.deps)).toMatchObject({
      seeker: false,
      devices: 0,
      watchLimitPerHour: 10,
      expiresAt: null,
    })
  })

  it('refuses a payload that is not ours, and a different signing account', async () => {
    for (const bad of [
      { ...PAYLOAD, domain: 'evil.example' },
      { ...PAYLOAD, chainId: 'solana:devnet' },
      { ...PAYLOAD, nonce: 'x' },
      null,
    ]) {
      const f = fake({ challenge: bad })
      expect(await code(checkSeeker(WALLET, f.deps))).toBe('unexpected')
      expect(f.signed).toHaveLength(0)
    }
    expect(await code(checkSeeker(WALLET, fake({ signer: OTHER }).deps))).toBe('rejected')
  })

  it('maps wallet and Worker failures to plain words', async () => {
    expect(await code(checkSeeker(WALLET, fake({ signError: { code: 'authorization-declined' } }).deps))).toBe(
      'declined',
    )
    expect(await code(checkSeeker(WALLET, fake({ signError: { code: 'no-wallet-found' } }).deps))).toBe('no_wallet')
    expect(await code(checkSeeker(WALLET, fake({ signError: new Error('boom') }).deps))).toBe('wallet_error')
    expect(await code(checkSeeker(WALLET, fake({ offline: true }).deps))).toBe('network')
    const unavailable = fake({ challengeStatus: 503, challenge: { error: 'seeker_check_unavailable' } })
    expect(await code(checkSeeker(WALLET, unavailable.deps))).toBe('unavailable')
    expect(unavailable.signed).toHaveLength(0)
    expect(Object.keys(unavailable.bodies)).toEqual(['/v1/seeker/challenge'])
    expect(
      await code(checkSeeker(WALLET, fake({ verifyStatus: 503, verify: { error: 'seeker_check_unavailable' } }).deps)),
    ).toBe('unavailable')
    expect(await code(checkSeeker(WALLET, fake({ verifyStatus: 400, verify: { error: 'expired_nonce' } }).deps))).toBe(
      'expired',
    )
    expect(
      await code(checkSeeker(WALLET, fake({ verifyStatus: 400, verify: { error: 'invalid_signature' } }).deps)),
    ).toBe('rejected')
    expect(await code(checkSeeker(WALLET, fake({ verifyStatus: 429, verify: { error: 'rate_limited' } }).deps))).toBe(
      'rate_limited',
    )
    expect(await code(checkSeeker(WALLET, fake({ verify: { seeker: 'yes' } }).deps))).toBe('unexpected')
  })

  it('stops waiting when the connection stalls, so the button never spins forever', async () => {
    vi.useFakeTimers()
    try {
      const { deps, signed } = fake({})
      const result = code(checkSeeker(WALLET, { ...deps, fetch: () => new Promise<Response>(() => undefined) }))
      await vi.advanceTimersByTimeAsync(SEEKER_TIMEOUT_MS)
      expect(await result).toBe('network')
      expect(signed).toHaveLength(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps no verdict words in its messages', () => {
    const all = Object.values(SEEKER_MESSAGES).join(' ').toLowerCase()
    for (const w of ['safe', 'legit', 'scam', 'buy', 'sell']) expect(all).not.toMatch(new RegExp(`\\b${w}\\b`))
  })
})

describe('currentStatus', () => {
  const base = { address: WALLET, seeker: true, devices: 1, watchLimitPerHour: 30, expiresAt: 1000, checkedAt: 0 }
  it('applies to the same wallet until the Worker forgets it', () => {
    expect(currentStatus(base, WALLET, 999)).toBe(base)
    expect(currentStatus(base, WALLET, 1000)).toBeNull()
    expect(currentStatus(base, OTHER, 0)).toBeNull()
    expect(currentStatus(base, undefined, 0)).toBeNull()
    const none = { ...base, seeker: false, expiresAt: null }
    expect(currentStatus(none, WALLET, 10 ** 13)).toBe(none)
  })
  it('validates the payload shape', () => {
    expect(isOurPayload(PAYLOAD)).toBe(true)
    expect(isOurPayload({ ...PAYLOAD, uri: 'https://x' })).toBe(false)
  })
})

describe('seekerSummary', () => {
  const status = {
    address: WALLET,
    checkedAt: 0,
    devices: 1,
    seeker: true,
    watchLimitPerHour: 30,
    expiresAt: 1800000000000,
  }
  it.each([1, 2])('describes %i devices and the local expiry date', (devices) => {
    const { title, body } = seekerSummary({ ...status, devices })
    expect(body).toContain(devices === 1 ? '1 Seeker.' : '2 Seekers.')
    expect(body).toContain(new Date(status.expiresAt).toLocaleDateString())
    expect(title + body).not.toMatch(/\b(safe|legit|scam|buy|sell)\b/i)
  })
  it('keeps the standard allowance visible without verification', () => {
    const result = seekerSummary({ ...status, devices: 0, seeker: false, expiresAt: null, watchLimitPerHour: 10 })
    expect(result.body).toContain('10 tokens an hour')
    expect(result.body).not.toContain('Verified until')
  })
})
