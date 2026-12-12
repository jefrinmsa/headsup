import { describe, expect, it } from 'vitest'
import { REFRESH_MIN_AGE_MS, refreshNote, refreshWait, waitLabel } from '@/lib/card-refresh'
import type { WorkerResult } from '@/lib/worker'

const at = Date.UTC(2026, 11, 12, 12, 0, 0)
const iso = (t: number) => new Date(t).toISOString()

describe('refreshWait', () => {
  it('waits until the facts are 10 min old, then allows a refresh', () => {
    expect(refreshWait(iso(at), at)).toBe(REFRESH_MIN_AGE_MS)
    expect(refreshWait(iso(at), at + 4 * 60_000)).toBe(6 * 60_000)
    expect(refreshWait(iso(at), at + 10 * 60_000)).toBe(0)
    expect(refreshWait(iso(at), at + 50 * 60_000)).toBe(0)
  })

  it('never waits longer than 10 min when the phone clock is behind the server', () => {
    expect(refreshWait(iso(at), at - 1)).toBe(REFRESH_MIN_AGE_MS)
    expect(waitLabel(refreshWait(iso(at), at - 1) ?? 0)).toBe('Refresh in 10 min')
    expect(refreshWait(iso(at), at - 5 * 60_000)).toBe(REFRESH_MIN_AGE_MS)
  })

  it('has nothing to refresh without a fetch time', () => {
    expect(refreshWait(null, at)).toBeNull()
    expect(refreshWait('not a date', at)).toBeNull()
  })
})

describe('waitLabel', () => {
  it('rounds up to whole minutes and never shows 0', () => {
    expect(waitLabel(6 * 60_000)).toBe('Refresh in 6 min')
    expect(waitLabel(5 * 60_000 + 1)).toBe('Refresh in 6 min')
    expect(waitLabel(1_000)).toBe('Refresh in 1 min')
  })
})

describe('refreshNote', () => {
  const card = (fetchedAt: string) => ({ type: 'card', fetchedAt }) as unknown as WorkerResult
  it('says whether the facts changed', () => {
    expect(refreshNote(iso(at), card(iso(at + 11 * 60_000))).tone).toBe('positive')
    expect(refreshNote(iso(at), card(iso(at))).text).toMatch(/Showing the ones you had/)
    expect(
      refreshNote(iso(at), { type: 'error', token: 'x', message: 'm', retryAfterS: null } as WorkerResult).tone,
    ).toBe('attention')
  })
})
