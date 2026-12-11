import { describe, expect, it } from 'vitest'
import { age, pct, usd } from './format'

// Same expectations as worker/test/unit.spec.ts and the Kotlin CardModelTest.
describe('format (parity with the Worker)', () => {
  it('usd', () => {
    expect(usd(812)).toBe('$812')
    expect(usd(6100.5)).toBe('$6.1k')
    expect(usd(25_000)).toBe('$25k')
    expect(usd(3_294_629.74)).toBe('$3.3M')
    expect(usd(1_250_000_000)).toBe('$1.3B')
    expect(usd(0.42)).toBe('$0.42')
  })
  it('pct and age', () => {
    expect(pct(44.9141)).toBe('45%')
    expect(pct(-1.15, true)).toBe('−1.1%')
    expect(age(5.2)).toBe('5 h')
    expect(age(72)).toBe('3 d')
    expect(age(24 * 365 * 3.06)).toBe('3.1 y')
  })
})
