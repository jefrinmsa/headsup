import { describe, expect, it } from 'vitest'
import { dateTime, factsAge, timeAgo, timeAgoInline } from '@/utils/time'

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

describe('timeAgoInline', () => {
  const now = Date.parse('2026-12-12T15:00:00Z')
  it('lowercases words for the middle of a sentence but keeps dates as they are', () => {
    expect(timeAgoInline(now - 10_000, now)).toBe('just now')
    expect(timeAgoInline(now - 30 * 3_600_000, now)).toBe('yesterday')
    expect(timeAgoInline(now - 4 * 60_000, now)).toBe('4 min ago')
    const date = timeAgoInline(now - 10 * 86_400_000, now)
    expect(date).toBe(timeAgo(now - 10 * 86_400_000, now))
    expect(date).toMatch(/[A-Z]/)
  })
})

describe('factsAge', () => {
  it('says how old the facts are, in a sentence', () => {
    expect(factsAge(now - 10_000, now)).toBe('Facts from just now')
    expect(factsAge(now - 12 * 60_000, now)).toBe('Facts from 12 min ago')
    expect(factsAge(now - 2 * 3_600_000, now)).toBe('Facts from 2 h ago')
  })
})

describe('dateTime', () => {
  it('includes the day and the minute', () => {
    const s = dateTime(now)
    expect(s).toMatch(/12/)
    expect(s).toMatch(/\d{1,2}[:.]\d{2}/)
  })
})
