/** "Just now", "4 min ago", "3 h ago", then a short date. Plain words for rows and captions. */
export function timeAgo(at: number, now: number = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000))
  if (s < 45) return 'Just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  if (d < 7) return d === 1 ? 'Yesterday' : `${d} days ago`
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/** "12 Dec, 7:44 PM" in the phone's locale: an exact moment for receipts. */
export function dateTime(at: number): string {
  return new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

/** "Facts from 12 min ago": how old a card's CoinGecko data is (its fetch time, which the Worker caches up to 1 h). */
export function factsAge(at: number, now: number = Date.now()): string {
  const ago = timeAgo(at, now)
  return `Facts from ${ago === 'Just now' ? 'just now' : ago}`
}
