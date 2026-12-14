import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { withTimeout } from './with-timeout'

describe('withTimeout', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('returns the result and leaves no timer behind', async () => {
    await expect(withTimeout(1000, async () => 'ok')).resolves.toBe('ok')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('passes on failures', async () => {
    await expect(
      withTimeout(1000, async () => {
        throw new Error('offline')
      }),
    ).rejects.toThrow('offline')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('aborts the request and rejects once time is up, even if the work ignores the signal', async () => {
    let signal: AbortSignal | undefined
    const result = expect(
      withTimeout(1000, (s) => {
        signal = s
        return new Promise(() => undefined)
      }),
    ).rejects.toThrow('timeout')
    await vi.advanceTimersByTimeAsync(1000)
    await result
    expect(signal?.aborted).toBe(true)
  })
})
