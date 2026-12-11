// Copy of worker/src/format.ts (display formatting must match the Worker's card lines). Keep in sync.

const MINUS = '−'

/** Compact USD: $812, $6.1k, $25k, $4.2M, $1.3B. */
export function usd(n: number): string {
  const abs = Math.abs(n)
  const units: Array<[number, string]> = [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'k'],
  ]
  for (const [size, suffix] of units) {
    if (abs >= size) {
      const x = abs / size
      const s = x < 10 ? trimZero(x.toFixed(1)) : String(Math.round(x))
      return `${n < 0 ? MINUS : ''}$${s}${suffix}`
    }
  }
  if (abs >= 1) return `${n < 0 ? MINUS : ''}$${Math.round(abs)}`
  return `${n < 0 ? MINUS : ''}$${trimZero(abs.toFixed(2))}`
}

/** Percent: 0 decimals when |n| ≥ 10, else 1 decimal. Signed when `signed`. */
export function pct(n: number, signed = false): string {
  const abs = Math.abs(n)
  const s = abs >= 10 ? String(Math.round(abs)) : trimZero(abs.toFixed(1))
  const sign = !signed ? (n < 0 ? MINUS : '') : n > 0 ? '+' : n < 0 ? MINUS : ''
  return `${sign}${s}%`
}

/** Age from hours: "5 h", "12 d", "2 y". */
export function age(hours: number): string {
  if (hours < 24) return `${Math.max(0, Math.floor(hours))} h`
  const days = hours / 24
  if (days < 365) return `${Math.floor(days)} d`
  const years = days / 365
  return `${years < 10 ? trimZero(years.toFixed(1)) : Math.floor(years)} y`
}

function trimZero(s: string): string {
  return s.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
}
