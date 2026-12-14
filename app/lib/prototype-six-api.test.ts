import { afterEach, expect, it, vi } from 'vitest'
import { requestWorker } from './prototype-six-api'
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }))
vi.mock('@/constants/app-config', () => ({ AppConfig: { workerUrl: 'https://example.invalid' } }))
vi.mock('@/modules/headsup-listener', () => ({ HeadsUpListener: { logRequest: async () => undefined } }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
it.each([
  ['/v1/execute', 45000],
  ['/v1/quote/exit', 15000],
] as const)('bounds %s without retrying', async (path, ms) => {
  vi.useFakeTimers()
  const fetch = vi.fn((_url: string, _init: RequestInit) => new Promise(() => undefined))
  vi.stubGlobal('fetch', fetch)
  const work = requestWorker(path, path === '/v1/execute' ? {} : undefined)
  const result =
    path === '/v1/execute'
      ? expect(work).rejects.toMatchObject({ code: 'swap_status_unknown' })
      : expect(work).rejects.toThrow('timeout')
  await vi.advanceTimersByTimeAsync(ms)
  await result
  expect(fetch).toHaveBeenCalledOnce()
  expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true)
})
