// C4: the card screen's bounded Refresh. The Worker caches a card for up to 1 h and honours `refresh=1` only
// once the cached facts are 10 min old (worker/src/app.ts REFRESH_MIN_AGE_S), so the button waits for the same.
import type { WorkerResult } from '@/lib/worker'

export const REFRESH_MIN_AGE_MS = 10 * 60_000

/** Milliseconds until a refresh is useful: 0 means now, null means the card can't be refreshed (no fetch time). */
export function refreshWait(fetchedAt: string | null, now: number = Date.now()): number | null {
  if (!fetchedAt) return null
  const at = Date.parse(fetchedAt)
  if (!Number.isFinite(at)) return null
  // Capped: a phone clock behind the server must not show a wait longer than the rule.
  return Math.min(REFRESH_MIN_AGE_MS, Math.max(0, at + REFRESH_MIN_AGE_MS - now))
}

/** "Refresh in 6 min": the label while the button waits. Rounds up, so it never says 0 min. */
export function waitLabel(waitMs: number): string {
  return `Refresh in ${Math.max(1, Math.ceil(waitMs / 60_000))} min`
}

/** What to tell the user after a refresh, given the card's fetch time before it and the answer. */
export function refreshNote(
  before: string | null,
  after: WorkerResult,
): { tone: 'positive' | 'attention'; text: string } {
  if (after.type !== 'card') return { tone: 'attention', text: "Couldn't refresh. The facts above are unchanged." }
  if (after.fetchedAt && after.fetchedAt !== before) return { tone: 'positive', text: 'Updated with the latest facts.' }
  return { tone: 'attention', text: "Couldn't get newer facts right now. Showing the ones you had." }
}
