// FR-A13 Watch alerts, app side: the baseline saved when you watch, and the "Since you watched" words on
// Home. The comparison rules and alerts live in Kotlin (WatchRules.kt) so they run with the app closed;
// this file only formats what the native check stored. Facts, not verdicts.
import { timeAgoInline } from '../utils/time'
import { pct } from './format'
import type { CardFacts } from './worker'
import type { NativeWatch } from '@/modules/headsup-listener'

/** The card facts a watch compares, in the Worker's snake_case shape (what Kotlin WatchFacts reads). */
export function watchBaseline(f: CardFacts): Record<string, number | boolean | null> {
  return {
    liquidity_usd: f.liquidity_usd,
    price_usd: f.price_usd,
    mint_authority: f.mint_authority,
    freeze_authority: f.freeze_authority,
    top10_pct: f.top10_pct,
  }
}

function change(then: number | null | undefined, now: number | null | undefined): number | null {
  if (then === null || then === undefined || now === null || now === undefined || then <= 0) return null
  return ((now - then) / then) * 100
}

/**
 * "Liquidity −3% · Price +12% since you watched", from the facts then and at the last check.
 * Null when there is nothing to compare yet (never checked, or both facts unknown).
 */
export function sinceWatched(w: Pick<NativeWatch, 'base' | 'last'>): string | null {
  if (!w.base || !w.last) return null
  const parts: string[] = []
  const liq = change(w.base.liquidityUsd, w.last.liquidityUsd)
  if (liq !== null) parts.push(`Liquidity ${pct(liq, true)}`)
  const price = change(w.base.priceUsd, w.last.priceUsd)
  if (price !== null) parts.push(`Price ${pct(price, true)}`)
  return parts.length ? `${parts.join(' · ')} since you watched` : null
}

export function checkedText(
  check: Pick<NativeWatch, 'checkedAt' | 'attemptedAt' | 'dataAt'> | undefined,
  now = Date.now(),
): string {
  const pending = (check?.attemptedAt ?? 0) > (check?.checkedAt ?? 0)
  if (!check?.checkedAt) return pending ? 'No result yet. Try Check now.' : 'Waiting for the first check'
  const facts = check.dataAt ? ` · facts from ${timeAgoInline(check.dataAt, now)}` : ''
  const age = timeAgoInline(check.checkedAt, now)
  return pending ? `No newer result. Last checked ${age}${facts}` : `Checked ${age}${facts}`
}

/** Plain words for the result of "Check now". Says only what happened. */
export function checkSummary(busy: boolean, checked: number, total: number, alerts: number): string {
  if (busy) return 'A check is already running. Try again in a moment.'
  if (checked === 0) return "Couldn't load facts. Check your connection and try again."
  const what = checked < total ? `Checked ${checked} of ${total} just now.` : 'Checked just now.'
  if (checked < total && alerts === 0) return `${what} No new alerts sent for those tokens.`
  return alerts > 0 ? `${what} ${alerts} new alert${alerts === 1 ? '' : 's'} sent.` : `${what} No new alerts sent.`
}
