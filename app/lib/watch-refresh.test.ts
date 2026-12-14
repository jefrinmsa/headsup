import { describe, expect, it, vi } from 'vitest'
import { watchReader } from './watch-refresh'

describe('Home Watch reads', () => {
  it('keeps the newer background result if an earlier resume read finishes late', async () => {
    let finish!: (value: number) => void
    const earlier = new Promise<number>((resolve) => {
      finish = resolve
    })
    const apply = vi.fn()
    const reader = watchReader(vi.fn().mockReturnValueOnce(earlier).mockResolvedValueOnce(2), apply)
    const first = reader.refresh()
    await reader.refresh()
    finish(1)
    await first
    expect(apply.mock.calls).toEqual([[2]])
  })

  it('discards reads pending at blur or manual completion and allows the next focus', async () => {
    const apply = vi.fn()
    const reader = watchReader(async () => 1, apply)
    const pending = reader.refresh()
    reader.invalidate()
    await pending
    expect(apply).not.toHaveBeenCalled()
    await reader.refresh()
    expect(apply).toHaveBeenCalledOnce()
  })

  it('preserves saved facts when a read fails and retries on the next event', async () => {
    const apply = vi.fn()
    const reader = watchReader(vi.fn().mockRejectedValueOnce(new Error('read')).mockResolvedValueOnce(3), apply)
    await reader.refresh()
    await reader.refresh()
    expect(apply.mock.calls).toEqual([[3]])
  })
})
