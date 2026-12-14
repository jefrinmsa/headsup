// Seeker Genesis Token check (ADR-011), app side. The Worker decides: it issues a Sign-In With Solana
// payload, the wallet signs it through Seeker Connect (no transaction, no funds), and the Worker verifies the
// signature and reads the wallet's Seeker Genesis Token on mainnet. The app only shows the answer; nothing
// here grants anything (a patched app could claim anything, so the Worker never trusts it).
import { fromUint8Array } from 'js-base64'
import { walletErrorCode } from './watch'
import { withTimeout } from './with-timeout'

/** Must match the Worker (worker/src/seeker.ts) and the app's wallet identity host. */
export const SIWS_DOMAIN = 'heads-up-worker.msajefrin1.workers.dev'

/** Longer than the Worker's own 5 s limit for the mainnet lookup. */
export const SEEKER_TIMEOUT_MS = 15_000

export type SiwsPayload = {
  domain: string
  statement: string
  uri: string
  version: string
  chainId: string
  nonce: string
  issuedAt: string
  expirationTime: string
}

export type SignInOutput = { address: string; signature: Uint8Array; signedMessage: Uint8Array }

export type SeekerStatus = {
  address: string
  seeker: boolean
  devices: number
  watchLimitPerHour: number
  /** When the Worker forgets the verification (ms), or null when the wallet holds no SGT. */
  expiresAt: number | null
  checkedAt: number
}

export type SeekerDeps = {
  workerUrl: string
  fetch: (url: string, init: RequestInit) => Promise<Response>
  /** The wallet's Sign-In With Solana. Without `address`, the wallet picks the account and names it. */
  signIn: (payload: SiwsPayload & { address?: string }) => Promise<SignInOutput>
  /** Records a request in the on-device network log (Activity). */
  log?: (method: 'POST', path: string, query: string, status: number) => void
  now?: () => number
}

export type SeekerErrorCode =
  | 'declined'
  | 'no_wallet'
  | 'wallet_unreachable'
  | 'wallet_error'
  | 'unavailable'
  | 'expired'
  | 'rejected'
  | 'rate_limited'
  | 'network'
  | 'unexpected'

export class SeekerError extends Error {
  constructor(
    readonly code: SeekerErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'SeekerError'
  }
}

export const SEEKER_MESSAGES: Record<SeekerErrorCode, string> = {
  declined: 'You declined in your wallet. Nothing was signed.',
  no_wallet: 'No wallet app found. Install a Solana wallet, then try again.',
  wallet_unreachable: "Couldn't reach your wallet. Open your wallet app once, then try again.",
  wallet_error: 'Your wallet reported an error. Try again.',
  unavailable: "The Seeker check isn't available right now. Watch works as usual.",
  expired: 'The sign-in request expired. Try again.',
  rejected: "The signature didn't match this wallet. Try again from the same wallet.",
  rate_limited: 'Too many requests for now. Try again in a minute.',
  network: "Couldn't reach the network. Check your connection and try again.",
  unexpected: 'Something went wrong. Nothing was changed.',
}

const fail = (code: SeekerErrorCode): never => {
  throw new SeekerError(code, SEEKER_MESSAGES[code])
}

async function post<T>(d: SeekerDeps, path: string, body: unknown, logQuery: string): Promise<T> {
  let res: Response
  let json: Record<string, unknown> | null | undefined // undefined: the body was not JSON
  try {
    ;[res, json] = await withTimeout(SEEKER_TIMEOUT_MS, async (signal) => {
      const r = await d.fetch(d.workerUrl.replace(/\/$/, '') + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      })
      return [r, (await r.json().catch(() => undefined)) as Record<string, unknown> | null | undefined] as const
    })
  } catch {
    d.log?.('POST', path, logQuery, 0)
    return fail('network')
  }
  d.log?.('POST', path, logQuery, res.status)
  if (json === undefined && res.ok) return fail('unavailable')
  if (res.status === 429) return fail('rate_limited')
  if (res.status === 503 || res.status >= 500) return fail('unavailable')
  if (res.status === 400 && json?.error === 'expired_nonce') return fail('expired')
  if (res.status === 400 && json?.error === 'invalid_signature') return fail('rejected')
  if (!res.ok) return fail('unexpected')
  return json as T
}

/** Accepts only the payload shape the Worker issues: our domain, mainnet, a 128-bit hex nonce. */
export function isOurPayload(p: unknown): p is SiwsPayload {
  const x = p as Partial<SiwsPayload> | null
  return (
    !!x &&
    x.domain === SIWS_DOMAIN &&
    x.uri === `https://${SIWS_DOMAIN}` &&
    x.chainId === 'solana:mainnet' &&
    x.version === '1' &&
    typeof x.statement === 'string' &&
    typeof x.nonce === 'string' &&
    /^[0-9a-f]{32}$/.test(x.nonce) &&
    typeof x.issuedAt === 'string' &&
    typeof x.expirationTime === 'string'
  )
}

/**
 * Runs the whole check: for the connected `wallet`, or (none connected) for the account the wallet signs in
 * with. Throws SeekerError with a plain-words message on any failure.
 */
export async function checkSeeker(wallet: string | undefined, deps: SeekerDeps): Promise<SeekerStatus> {
  const now = deps.now ?? (() => Date.now())
  const payload = await post<unknown>(deps, '/v1/seeker/challenge', {}, '')
  if (!isOurPayload(payload)) return fail('unexpected')

  let out: SignInOutput
  try {
    out = await deps.signIn(wallet ? { ...payload, address: wallet } : { ...payload })
  } catch (e) {
    const code = walletErrorCode(e)
    return fail(code === 'no_wallet' || code === 'declined' || code === 'wallet_unreachable' ? code : 'wallet_error')
  }
  if (typeof out.address !== 'string' || (wallet && out.address !== wallet)) return fail('rejected')
  const signer = out.address

  const r = await post<{ seeker?: unknown; devices?: unknown; expires_at?: unknown; watch_limit_per_hour?: unknown }>(
    deps,
    '/v1/seeker/verify',
    {
      address: signer,
      nonce: payload.nonce,
      signature: fromUint8Array(out.signature),
      signedMessage: fromUint8Array(out.signedMessage),
    },
    `wallet=${signer}`,
  )
  if (typeof r.seeker !== 'boolean' || typeof r.devices !== 'number' || typeof r.watch_limit_per_hour !== 'number')
    return fail('unexpected')
  const expires = typeof r.expires_at === 'string' ? Date.parse(r.expires_at) : NaN
  return {
    address: signer,
    seeker: r.seeker,
    devices: r.devices,
    watchLimitPerHour: r.watch_limit_per_hour,
    expiresAt: Number.isFinite(expires) ? expires : null,
    checkedAt: now(),
  }
}

/** The stored answer still applies: same wallet, and (when verified) not past the Worker's expiry. */
export function currentStatus(
  s: SeekerStatus | null,
  wallet: string | undefined,
  now = Date.now(),
): SeekerStatus | null {
  if (!s || !wallet || s.address !== wallet) return null
  if (s.seeker && (s.expiresAt === null || s.expiresAt <= now)) return null
  return s
}

/** Plain words for a check result. Exported for tests of the copy. */
export function seekerSummary(s: SeekerStatus): { title: string; body: string } {
  if (!s.seeker)
    return {
      title: 'No Seeker Genesis Token found',
      body: `This wallet doesn't hold one. Watch still works: Heads Up pays the fee for up to ${s.watchLimitPerHour} tokens an hour.`,
    }
  const devices = s.devices === 1 ? '1 Seeker' : `${s.devices} Seekers`
  const until = s.expiresAt ? ` Verified until ${new Date(s.expiresAt).toLocaleDateString()}.` : ''
  return {
    title: 'Seeker verified',
    body: `This wallet holds the Genesis Token of ${devices}. Heads Up pays the Watch fee for up to ${s.watchLimitPerHour} tokens an hour per phone.${until}`,
  }
}
