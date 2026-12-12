// FR-A5 Watch: a devnet memo "headsup:watch:<mint>" signed by the user's wallet, fee paid by the Worker (ADR-008).
// Order: devnet blockhash (app) → Worker builds the tx → wallet signs as memo signer → Worker checks and
// co-signs as fee payer → app submits to devnet and waits. The Worker never talks to Solana itself:
// the public devnet RPC refuses requests that come from Cloudflare Workers.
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
  | 'failed_onchain'
  | 'unexpected'

export class WatchError extends Error {
  constructor(
    readonly code: WatchErrorCode,
    message: string,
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
    'Too many Watch requests for now. Try again in an hour. Seeker owners can verify in Settings for a higher limit.',
  unavailable: "Watch isn't available right now. Nothing was recorded. Try again later.",
  network: "Couldn't reach the network. Check your connection and try again.",
  expired: 'That took too long and the request expired. Nothing was recorded. Try again.',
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

async function rpc<T>(d: Deps, method: string, params: unknown[]): Promise<T> {
  let res: Response
  try {
    res = await d.fetch(DEVNET_RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
  } catch {
    d.log?.('POST', 'api.devnet.solana.com', `method=${method}`, 0)
    throw new WatchError('network', WATCH_MESSAGES.network)
  }
  d.log?.('POST', 'api.devnet.solana.com', `method=${method}`, res.status)
  let body: { result?: T; error?: { message?: string } }
  try {
    body = await res.json()
  } catch {
    throw new WatchError('network', WATCH_MESSAGES.network)
  }
  if (body.error) {
    const msg = body.error.message ?? ''
    if (/blockhash not found|block height exceeded/i.test(msg)) throw new WatchError('expired', WATCH_MESSAGES.expired)
    // The only account that pays is the Worker's sponsor: if it is empty, that is our problem, not the user's.
    if (/no record of a prior credit|insufficient funds|may not be used to pay transaction fees/i.test(msg))
      throw new WatchError('unavailable', WATCH_MESSAGES.unavailable)
    throw new WatchError('failed_onchain', WATCH_MESSAGES.failed_onchain)
  }
  if (!res.ok || body.result === undefined) throw new WatchError('network', WATCH_MESSAGES.network)
  return body.result
}

async function worker<T>(d: Deps, path: string, body: Record<string, string>, logQuery: string): Promise<T> {
  let res: Response
  try {
    res = await d.fetch(d.workerUrl.replace(/\/$/, '') + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    d.log?.('POST', path, logQuery, 0)
    throw new WatchError('network', WATCH_MESSAGES.network)
  }
  d.log?.('POST', path, logQuery, res.status)
  if (res.status === 429) throw new WatchError('rate_limited', WATCH_MESSAGES.rate_limited)
  if (res.status === 503) throw new WatchError('unavailable', WATCH_MESSAGES.unavailable)
  if (!res.ok)
    throw new WatchError(
      res.status >= 500 ? 'unavailable' : 'unexpected',
      res.status >= 500 ? WATCH_MESSAGES.unavailable : WATCH_MESSAGES.unexpected,
    )
  try {
    return (await res.json()) as T
  } catch {
    throw new WatchError('unavailable', WATCH_MESSAGES.unavailable)
  }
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
  const signature = await rpc<string>(d, 'sendTransaction', [
    co.transaction,
    { encoding: 'base64', preflightCommitment: 'confirmed' },
  ])

  onStep?.('confirming')
  const until = d.now() + CONFIRM_TIMEOUT_MS
  while (d.now() < until) {
    await d.sleep(POLL_MS)
    let st: { value: Array<{ confirmationStatus?: string | null; err: unknown } | null> }
    try {
      st = await rpc(d, 'getSignatureStatuses', [[signature]])
    } catch (e) {
      if (e instanceof WatchError && e.code === 'network') continue
      throw e
    }
    const s = st.value[0]
    if (s?.err) throw new WatchError('failed_onchain', WATCH_MESSAGES.failed_onchain)
    if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) {
      return { signature, status: 'confirmed' }
    }
  }
  return { signature, status: 'sent' }
}
