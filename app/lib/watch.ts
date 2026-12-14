// FR-A5 Watch: a devnet memo "headsup:watch:<mint>" signed by the user's wallet, fee paid by the Worker (ADR-008).
// Order: devnet blockhash (app) → Worker builds the tx → wallet signs as memo signer → Worker checks and
// co-signs as fee payer → app submits to devnet and waits. The Worker never talks to Solana itself:
// the public devnet RPC refuses requests that come from Cloudflare Workers.
import { getSignatureFromTransaction, getTransactionDecoder } from '@solana/kit'
import { withTimeout } from './with-timeout'
import { fromUint8Array, toUint8Array } from 'js-base64'
import { isValidToken } from './worker'

export const DEVNET_RPC = 'https://api.devnet.solana.com'
export const WATCH_MEMO_PREFIX = 'headsup:watch:'
const CONFIRM_TIMEOUT_MS = 30_000
const POLL_MS = 1_000

export type WatchStep = 'preparing' | 'signing' | 'sending' | 'confirming'
export type WatchResult = { signature: string; status: 'confirmed' | 'sent' }

/** Everything the flow talks to, injected so it can be tested without a phone. */
export type WatchDeps = {
  workerUrl: string
  fetch: (url: string, init: RequestInit) => Promise<Response>
  /** Wallet signs the transaction bytes and returns them with its signature added. */
  sign: (tx: Uint8Array) => Promise<Uint8Array>
  /** Records a request in the on-device network log (Activity). Never gets message text. */
  log?: (method: 'POST', path: string, query: string, status: number) => void
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

export type WatchErrorCode =
  | 'invalid_mint'
  | 'no_wallet'
  | 'declined'
  | 'wallet_unreachable'
  | 'wallet_error'
  | 'rate_limited'
  | 'unavailable'
  | 'network'
  | 'expired'
  | 'unconfirmed'
  | 'failed_onchain'
  | 'unexpected'

export class WatchError extends Error {
  constructor(
    readonly code: WatchErrorCode,
    message: string,
    readonly signature?: string,
  ) {
    super(message)
    this.name = 'WatchError'
  }
}

/** Plain-words message for each failure. "Nothing was sent" is said only when it is true. */
export const WATCH_MESSAGES: Record<WatchErrorCode, string> = {
  invalid_mint: 'Only a token address can be watched.',
  no_wallet: 'No wallet app found. Install a Solana wallet, then try again.',
  declined: 'You declined in your wallet. Nothing was sent.',
  wallet_unreachable: "Couldn't reach your wallet. Open your wallet app once, then try again.",
  wallet_error: 'Your wallet reported an error. Nothing was sent.',
  rate_limited:
    'Too many Watch requests for now. Try again in an hour. Seeker owners can look for a higher limit in Settings.',
  unavailable: "Watch isn't available right now. Nothing was recorded. Try again later.",
  network: "Couldn't reach the network. Check your connection and try again.",
  expired: 'That took too long and the request expired. Nothing was recorded. Try again.',
  unconfirmed: "Devnet didn't confirm whether the note arrived. Check your wallet before signing again.",
  failed_onchain: 'Devnet rejected the transaction. Nothing was recorded.',
  unexpected: 'Something went wrong. Nothing was sent.',
}

/** Maps a Seeker Connect error code (or anything else thrown by the wallet) to our codes. */
export function walletErrorCode(e: unknown): WatchErrorCode {
  const code = (e as { code?: unknown } | null)?.code
  switch (code) {
    case 'no-wallet-found':
    case 'no-activity':
      return 'no_wallet'
    case 'authorization-declined':
    case 'request-declined':
    case 'cancelled':
      return 'declined'
    case 'association-failed':
    case 'session-closed':
      return 'wallet_unreachable'
    case 'wallet-error':
      return 'wallet_error'
    default:
      return 'unexpected'
  }
}

export function watchMemo(mint: string): string {
  return `${WATCH_MEMO_PREFIX}${mint}`
}

export function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=devnet`
}

/** Only mints can be watched (a ticker is not one token). */
export function canWatch(token: string): boolean {
  return isValidToken(token) && !token.startsWith('$')
}

type Deps = Required<Pick<WatchDeps, 'sleep' | 'now'>> & WatchDeps

const REQUEST_MS = 12_000

async function post<T>(d: Deps, url: string, payload: object, path: string, query: string, timeout: number) {
  let status = 0
  try {
    return await withTimeout(timeout, async (signal) => {
      const res = await d.fetch(url, {
        signal,
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      status = res.status
      if (url !== DEVNET_RPC && status === 429) throw new WatchError('rate_limited', WATCH_MESSAGES.rate_limited)
      if (!res.ok && url !== DEVNET_RPC) {
        const code = status >= 500 ? 'unavailable' : 'unexpected'
        throw new WatchError(code, WATCH_MESSAGES[code])
      }
      const value = await res.json()
      if (!res.ok || !value || typeof value !== 'object') throw new Error('invalid response')
      return value as T
    })
  } catch (error) {
    if (error instanceof WatchError) throw error
    throw new WatchError('network', WATCH_MESSAGES.network)
  } finally {
    d.log?.('POST', path, query, status)
  }
}

async function rpc<T>(d: Deps, method: string, params: unknown[], timeout = REQUEST_MS): Promise<T> {
  const body = await post<{ result?: T; error?: { message?: string } }>(
    d,
    DEVNET_RPC,
    { jsonrpc: '2.0', id: 1, method, params },
    'api.devnet.solana.com',
    `method=${method}`,
    timeout,
  )
  if (body.error) {
    const msg = body.error.message ?? ''
    if (/blockhash not found|block height exceeded/i.test(msg)) throw new WatchError('expired', WATCH_MESSAGES.expired)
    // The only account that pays is the Worker's sponsor: if it is empty, that is our problem, not the user's.
    if (/no record of a prior credit|insufficient funds|may not be used to pay transaction fees/i.test(msg))
      throw new WatchError('unavailable', WATCH_MESSAGES.unavailable)
    throw new WatchError('failed_onchain', WATCH_MESSAGES.failed_onchain)
  }
  if (body.result == null) throw new WatchError('network', WATCH_MESSAGES.network)
  return body.result
}

async function worker<T>(d: Deps, path: string, body: Record<string, string>, logQuery: string): Promise<T> {
  return post<T>(d, d.workerUrl.replace(/\/$/, '') + path, body, path, logQuery, REQUEST_MS)
}

/**
 * Runs the whole Watch flow. Throws WatchError with a plain-words message on any failure.
 * Resolves with status 'sent' if devnet has the transaction but did not confirm it within 30 s.
 */
export async function watchToken(
  mint: string,
  wallet: string,
  deps: WatchDeps,
  onStep?: (s: WatchStep) => void,
): Promise<WatchResult> {
  if (!canWatch(mint)) throw new WatchError('invalid_mint', WATCH_MESSAGES.invalid_mint)
  const d: Deps = {
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: () => Date.now(),
    ...deps,
  }

  onStep?.('preparing')
  const { value: bh } = await rpc<{ value: { blockhash: string } }>(d, 'getLatestBlockhash', [
    { commitment: 'confirmed' },
  ])
  const prep = await worker<{ transaction: string; memo: string }>(
    d,
    '/v1/watch/prepare',
    { mint, wallet, blockhash: bh.blockhash },
    `mint=${mint}&wallet=${wallet}`,
  )
  if (prep.memo !== watchMemo(mint)) throw new WatchError('unexpected', WATCH_MESSAGES.unexpected)

  onStep?.('signing')
  let signed: Uint8Array
  try {
    signed = await d.sign(toUint8Array(prep.transaction))
  } catch (e) {
    const code = walletErrorCode(e)
    throw new WatchError(code, WATCH_MESSAGES[code])
  }

  onStep?.('sending')
  const co = await worker<{ transaction: string }>(
    d,
    '/v1/watch/cosign',
    { transaction: fromUint8Array(signed) },
    `mint=${mint}`,
  )
  let signature: string
  let acknowledged = true
  try {
    signature = await rpc<string>(d, 'sendTransaction', [
      co.transaction,
      { encoding: 'base64', preflightCommitment: 'confirmed' },
    ])
    if (typeof signature !== 'string' || !signature) throw new WatchError('network', WATCH_MESSAGES.network)
  } catch (error) {
    if (!(error instanceof WatchError) || error.code !== 'network') throw error
    // A lost submission response does not imply rejection. Poll the sponsor signature, never resend.
    acknowledged = false
    try {
      signature = getSignatureFromTransaction(getTransactionDecoder().decode(toUint8Array(co.transaction)))
    } catch {
      throw new WatchError('unconfirmed', WATCH_MESSAGES.unconfirmed)
    }
  }

  onStep?.('confirming')
  const until = d.now() + CONFIRM_TIMEOUT_MS
  while (d.now() < until) {
    if (until - d.now() <= POLL_MS) break
    await d.sleep(POLL_MS)
    let st: { value: Array<{ confirmationStatus?: string | null; err: unknown } | null> }
    try {
      st = await rpc(d, 'getSignatureStatuses', [[signature]], Math.max(1, Math.min(REQUEST_MS, until - d.now())))
    } catch {
      // An unavailable status endpoint does not imply a failed transaction.
      continue
    }
    const s = st.value?.[0]
    if (s?.err) throw new WatchError('failed_onchain', WATCH_MESSAGES.failed_onchain)
    if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) {
      return { signature, status: 'confirmed' }
    }
  }
  if (!acknowledged) throw new WatchError('unconfirmed', WATCH_MESSAGES.unconfirmed, signature)
  return { signature, status: 'sent' }
}
