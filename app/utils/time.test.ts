import { describe, expect, it } from 'vitest'
import { timeAgo } from '@/utils/time'

const now = Date.UTC(2026, 11, 12, 12, 0, 0)

describe('timeAgo', () => {
  it('uses plain relative words', () => {
    expect(timeAgo(now - 10_000, now)).toBe('Just now')
    expect(timeAgo(now - 4 * 60_000, now)).toBe('4 min ago')
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe('3 h ago')
    expect(timeAgo(now - 30 * 3_600_000, now)).toBe('Yesterday')
    expect(timeAgo(now - 3 * 86_400_000, now)).toBe('3 days ago')
  })

  it('never goes negative for clock skew', () => {
    expect(timeAgo(now + 60_000, now)).toBe('Just now')
  })

  it('falls back to a date after a week', () => {
    expect(timeAgo(now - 10 * 86_400_000, now)).not.toMatch(/ago/)
  })
})
