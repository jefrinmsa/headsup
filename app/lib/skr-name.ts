// .skr name next to the connected wallet's address (Settings, onboarding). Display only: never used to pay or
// to decide anything, and always shown beside the shortened address, because a non-primary name can be sent to
// any wallet by anyone. The Heads Up server resolves it on Solana Mainnet (GET /v1/skr/name).
import { useQuery } from '@tanstack/react-query'
import { Platform } from 'react-native'
import { AppConfig } from '@/constants/app-config'
import { HeadsUpListener } from '@/modules/headsup-listener'
import { withTimeout } from './with-timeout'

/** Only a label: past this, the address alone is fine. */
export const SKR_TIMEOUT_MS = 12_000

export type SkrName = { domain: string; primary: boolean }

/** Accepts only a plain `label.skr` answer; anything else (or no name) is null. */
export function parseSkrName(body: unknown): SkrName | null {
  const b = body as { domain?: unknown; primary?: unknown } | null
  if (!b || typeof b.domain !== 'string' || !/^[a-z0-9-]{1,63}\.skr$/.test(b.domain)) return null
  return { domain: b.domain, primary: b.primary === true }
}

/** "alice.skr · 9dyy…dmm", or the shortened address alone. */
export function walletLabel(short: string, name: SkrName | null | undefined): string {
  return name ? `${name.domain} · ${short}` : short
}

export async function fetchSkrName(
  wallet: string,
  fetchFn: (url: string, init: { signal: AbortSignal }) => Promise<Response> = (u, init) => fetch(u, init),
  log?: (status: number) => void,
): Promise<SkrName | null> {
  let status = 0
  try {
    return await withTimeout(SKR_TIMEOUT_MS, async (signal) => {
      const res = await fetchFn(
        `${AppConfig.workerUrl.replace(/\/$/, '')}/v1/skr/name?address=${encodeURIComponent(wallet)}`,
        { signal },
      )
      status = res.status
      if (!res.ok) return null // no name service right now: the address alone is shown
      return parseSkrName(await res.json())
    })
  } catch {
    return null
  } finally {
    log?.(status)
  }
}

export function useSkrName(wallet: string | undefined) {
  return useQuery({
    queryKey: ['skr-name', wallet],
    enabled: !!wallet,
    staleTime: 60 * 60 * 1000,
    retry: false,
    queryFn: () =>
      fetchSkrName(wallet!, undefined, (status) => {
        if (Platform.OS === 'android')
          HeadsUpListener.logRequest('GET', '/v1/skr/name', `address=${wallet}`, status).catch(() => undefined)
      }),
  })
}
