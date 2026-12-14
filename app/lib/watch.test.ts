import {
  getAddressEncoder,
  getTransactionEncoder,
  getSignatureFromTransaction,
  type Address,
  type Transaction,
  type SignatureBytes,
} from '@solana/kit'
import { fromUint8Array, toUint8Array } from 'js-base64'
import { describe, expect, it, vi } from 'vitest'
import {
  canWatch,
  DEVNET_RPC,
  explorerTxUrl,
  walletErrorCode,
  WATCH_MESSAGES,
  watchMemo,
  watchToken,
  WatchError,
  type WatchDeps,
} from './watch'

const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
const WALLET = '9dyywXoUhFYGcqbVgxSBTnYdWPiUeGWvLnUoTZ9Rjdmm'
const WORKER = 'https://w.example'
const BH = 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N'
const SIG = '5sig11111111111111111111111111111111111111111111111111111111111111111111111111111111111'

type Opts = {
  prepareStatus?: number
  cosignStatus?: number
  sendError?: string
  statuses?: Array<{ confirmationStatus: string; err: unknown } | null>
  rpcDown?: boolean
  memo?: string
}

function fake(opts: Opts = {}) {
  const calls: string[] = []
  const bodies: Record<string, unknown> = {}
  const logs: Array<[string, string, string, number]> = []
  let statusIdx = 0
  let clock = 0
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  const deps: WatchDeps = {
    workerUrl: WORKER + '/',
    fetch: async (url, init) => {
      const body = JSON.parse(String(init.body))
      if (url === DEVNET_RPC) {
        if (opts.rpcDown) throw new Error('offline')
        calls.push(`rpc:${body.method}`)
        bodies[body.method] = body.params
        if (body.method === 'getLatestBlockhash')
          return json({ result: { context: {}, value: { blockhash: BH, lastValidBlockHeight: 9 } } })
        if (body.method === 'sendTransaction')
          return opts.sendError ? json({ error: { message: opts.sendError } }) : json({ result: SIG })
        if (body.method === 'getSignatureStatuses') {
          const list = opts.statuses ?? [{ confirmationStatus: 'confirmed', err: null }]
          const s = list[Math.min(statusIdx++, list.length - 1)]
          return json({ result: { context: {}, value: [s] } })
        }
      }
      const path = url.replace(WORKER, '')
      calls.push(`worker:${path}`)
      bodies[path] = body
      if (path === '/v1/watch/prepare') {
        if (opts.prepareStatus) return json({ error: 'x' }, opts.prepareStatus)
        return json({
          transaction: fromUint8Array(new Uint8Array([1, 2, 3])),
          fee_payer: 'P',
          memo: opts.memo ?? watchMemo(WIF),
        })
      }
      if (path === '/v1/watch/cosign') {
        if (opts.cosignStatus) return json({ error: 'x' }, opts.cosignStatus)
        return json({ transaction: 'COSIGNED', mint: WIF })
      }
      return json({}, 404)
    },
    sign: async (tx) => {
      calls.push('wallet:sign')
      return new Uint8Array([...tx, 9])
    },
    log: (m, p, q, s) => logs.push([m, p, q, s]),
    sleep: async (ms) => {
      clock += ms
    },
    now: () => clock,
  }
  return { deps, calls, bodies, logs }
}

describe('watchToken', () => {
  it('runs blockhash → prepare → wallet → cosign → send → confirm, in that order', async () => {
    const f = fake()
    const steps: string[] = []
    const r = await watchToken(WIF, WALLET, f.deps, (s) => steps.push(s))
    expect(r).toEqual({ signature: SIG, status: 'confirmed' })
    expect(f.calls).toEqual([
      'rpc:getLatestBlockhash',
      'worker:/v1/watch/prepare',
      'wallet:sign',
      'worker:/v1/watch/cosign',
      'rpc:sendTransaction',
      'rpc:getSignatureStatuses',
    ])
    expect(steps).toEqual(['preparing', 'signing', 'sending', 'confirming'])
    expect(f.bodies['/v1/watch/prepare']).toEqual({ mint: WIF, wallet: WALLET, blockhash: BH })
    expect(toUint8Array((f.bodies['/v1/watch/cosign'] as { transaction: string }).transaction)).toEqual(
      new Uint8Array([1, 2, 3, 9]),
    )
    expect((f.bodies.sendTransaction as unknown[])[0]).toBe('COSIGNED')
  })

  it('logs every request with only token, wallet and RPC method names', async () => {
    const f = fake()
    await watchToken(WIF, WALLET, f.deps)
    expect(f.logs).toEqual([
      ['POST', 'api.devnet.solana.com', 'method=getLatestBlockhash', 200],
      ['POST', '/v1/watch/prepare', `mint=${WIF}&wallet=${WALLET}`, 200],
      ['POST', '/v1/watch/cosign', `mint=${WIF}`, 200],
      ['POST', 'api.devnet.solana.com', 'method=sendTransaction', 200],
      ['POST', 'api.devnet.solana.com', 'method=getSignatureStatuses', 200],
    ])
  })

  it('waits for confirmation, and reports "sent" after 30 s without one', async () => {
    const slow = fake({
      statuses: [null, { confirmationStatus: 'processed', err: null }, { confirmationStatus: 'finalized', err: null }],
    })
    expect((await watchToken(WIF, WALLET, slow.deps)).status).toBe('confirmed')
    expect(slow.calls.filter((c) => c === 'rpc:getSignatureStatuses')).toHaveLength(3)
    const never = fake({ statuses: [null] })
    expect(await watchToken(WIF, WALLET, never.deps)).toEqual({ signature: SIG, status: 'sent' })
    expect(never.calls.filter((c) => c === 'rpc:getSignatureStatuses')).toHaveLength(29)
  })

  const fails: Array<[string, Opts, string]> = [
    ['rate limited', { cosignStatus: 429 }, 'rate_limited'],
    ['sponsor missing', { prepareStatus: 503 }, 'unavailable'],
    ['worker 500', { prepareStatus: 500 }, 'unavailable'],
    ['worker refuses', { cosignStatus: 400 }, 'unexpected'],
    ['wrong memo from worker', { memo: 'headsup:watch:other' }, 'unexpected'],
    ['expired blockhash', { sendError: 'Transaction simulation failed: Blockhash not found' }, 'expired'],
    [
      'sponsor out of SOL',
      {
        sendError: 'Transaction simulation failed: Attempt to debit an account but found no record of a prior credit.',
      },
      'unavailable',
    ],
    ['sponsor low on SOL', { sendError: 'insufficient funds for fee' }, 'unavailable'],
    [
      'sponsor never funded (devnet wording, 11 Dec 2026)',
      { sendError: 'Transaction simulation failed: This account may not be used to pay transaction fees' },
      'unavailable',
    ],
    [
      'other send error',
      { sendError: 'Transaction simulation failed: Error processing Instruction 0' },
      'failed_onchain',
    ],
    [
      'failed on chain',
      { statuses: [{ confirmationStatus: 'confirmed', err: { InstructionError: [0, 'x'] } }] },
      'failed_onchain',
    ],
    ['offline', { rpcDown: true }, 'network'],
  ]
  for (const [name, opts, code] of fails) {
    it(`fails cleanly: ${name}`, async () => {
      const f = fake(opts)
      const err = await watchToken(WIF, WALLET, f.deps).catch((e) => e)
      expect(err).toBeInstanceOf(WatchError)
      expect(err.code).toBe(code)
      expect(err.message).toBe(WATCH_MESSAGES[code as keyof typeof WATCH_MESSAGES])
    })
  }

  it('maps wallet failures to plain messages and sends nothing after a decline', async () => {
    for (const [seekerCode, code] of [
      ['request-declined', 'declined'],
      ['cancelled', 'declined'],
      ['authorization-declined', 'declined'],
      ['no-wallet-found', 'no_wallet'],
      ['association-failed', 'wallet_unreachable'],
      ['session-closed', 'wallet_unreachable'],
      ['wallet-error', 'wallet_error'],
      ['something-new', 'unexpected'],
    ]) {
      const f = fake()
      f.deps.sign = async () => {
        throw Object.assign(new Error('x'), { code: seekerCode })
      }
      const err = await watchToken(WIF, WALLET, f.deps).catch((e) => e)
      expect(err.code, seekerCode).toBe(code)
      expect(f.calls).not.toContain('worker:/v1/watch/cosign')
      expect(f.calls).not.toContain('rpc:sendTransaction')
    }
    expect(walletErrorCode(new Error('plain'))).toBe('unexpected')
    expect(walletErrorCode(null)).toBe('unexpected')
  })

  it('refuses tickers and junk before any request', async () => {
    const f = fake()
    for (const t of ['$WIF', 'notamint', '']) {
      const err = await watchToken(t, WALLET, f.deps).catch((e) => e)
      expect(err.code).toBe('invalid_mint')
    }
    expect(f.calls).toEqual([])
    expect(canWatch(WIF)).toBe(true)
    expect(canWatch('$WIF')).toBe(false)
  })

  it('builds devnet explorer links', () => {
    expect(explorerTxUrl(SIG)).toBe(`https://explorer.solana.com/tx/${SIG}?cluster=devnet`)
  })

  it('uses no verdict words in any message', () => {
    const banned =
      /\b(safe|safely|safer|unsafe|legit|scam|scams|rug|rugs|rugged|buy|buying|sell|selling|moon|recommend\w*)\b/i
    for (const m of Object.values(WATCH_MESSAGES)) expect(m).not.toMatch(banned)
  })
})

describe('bounded Watch requests', () => {
  it('aborts a stalled body before wallet approval', async () => {
    vi.useFakeTimers()
    try {
      const f = fake()
      let signal: AbortSignal | null | undefined
      f.deps.fetch = async (_, init) => {
        signal = init.signal
        return { status: 200, ok: true, json: () => new Promise(() => undefined) } as Response
      }
      const result = expect(watchToken(WIF, WALLET, f.deps)).rejects.toMatchObject({ code: 'network' })
      await vi.advanceTimersByTimeAsync(12000)
      await result
      expect(signal?.aborted).toBe(true)
      expect(f.calls).toEqual([])
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([true, false])('recovers the signed transaction ID without resending, confirmed=%s', async (confirmed) => {
    const f = fake({ statuses: confirmed ? [{ confirmationStatus: 'confirmed', err: null }] : [null] })
    const source = f.deps.fetch
    const address = WALLET as Address
    const tx: Transaction = {
      messageBytes: new Uint8Array([
        1,
        0,
        0,
        1,
        ...getAddressEncoder().encode(address),
        ...new Uint8Array(32),
        0,
      ]) as unknown as Transaction['messageBytes'],
      signatures: { [address]: new Uint8Array(64).fill(5) as SignatureBytes },
    }
    const signature = getSignatureFromTransaction(tx)
    let sends = 0
    f.deps.fetch = async (url, init) => {
      if (url.endsWith('/cosign'))
        return new Response(
          JSON.stringify({ transaction: fromUint8Array(Uint8Array.from(getTransactionEncoder().encode(tx))) }),
        )
      if (JSON.parse(String(init.body)).method === 'sendTransaction') {
        sends++
        throw new Error('response lost')
      }
      return source(url, init)
    }
    const result = watchToken(WIF, WALLET, f.deps)
    if (confirmed) await expect(result).resolves.toEqual({ signature, status: 'confirmed' })
    else await expect(result).rejects.toMatchObject({ signature, code: 'unconfirmed' })
    expect(sends).toBe(1)
    expect(f.bodies.getSignatureStatuses).toEqual([[signature]])
  })
})
