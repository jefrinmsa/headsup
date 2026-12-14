// Setup decisions shared by onboarding, Home and Settings (FR-A1, FR-A3, FR-C6). Pure, so the rules are unit-tested.
import { type CardEvent } from '@/modules/headsup-listener'

/** Android 13 (API 33) asks for notifications at runtime and restricts access for apps installed from a file. */
export const ANDROID_13 = 33

/** How long to wait for the test card. Longer than the native fetch can take, so a late answer still wins. */
export const TEST_CARD_WAIT_MS = 20_000

export type NotificationAnswer = 'granted' | 'declined' | 'blocked'

/** An answer faster than this came from Android itself, without showing the question. */
export const SILENT_ANSWER_MS = 800

/**
 * What the user answered. `declined`: Android can ask again, so stay here. `blocked`: Android no longer shows
 * the question, so its settings are the way on.
 * React Native also reports "never_ask_again" when the user closes the question with Back, although Android will
 * show it again. So it counts as blocked only when no question was shown, or when it comes a second time.
 */
export function notificationAnswer(
  result: string,
  tookMs: number,
  before: NotificationAnswer | null,
): NotificationAnswer {
  if (result === 'granted') return 'granted'
  if (result !== 'never_ask_again') return 'declined'
  return tookMs < SILENT_ANSWER_MS || before === 'declined' ? 'blocked' : 'declined'
}

/** The apps step can't be done on a phone with no supported chat app; it must not hold up setup. */
export function noChatApps(apps: { installed: boolean }[]): boolean {
  return apps.length > 0 && !apps.some((a) => a.installed)
}

/**
 * Names the apps that will be read once access is on, before the user grants it. They start switched on, so the
 * user has to see them here and not only in the next step.
 */
export function readsNow(apps: { label: string; installed: boolean; enabled: boolean }[]): string {
  const on = [...new Set(apps.filter((a) => a.installed && a.enabled).map((a) => a.label))]
  if (on.length === 0) return 'No chat app on this phone is switched on right now.'
  const names = on.length === 1 ? on[0] : `${on.slice(0, -1).join(', ')} and ${on[on.length - 1]}`
  return `Switched on right now: ${names}. You can switch any of them off.`
}

export function setupProgress(s: { notifications: boolean; access: boolean; apps: boolean; noApps: boolean }): {
  done: number
  total: number
} {
  const steps = [s.notifications, s.access, ...(s.noApps ? [] : [s.apps])]
  return { done: steps.filter(Boolean).length, total: steps.length }
}

/** Step to bring into view after a permission turns on: the first unfinished one, else "Try it" (5). */
export function nextStep(s: { notifications: boolean; access: boolean; apps: boolean; noApps: boolean }): number {
  if (!s.notifications) return 1
  if (!s.access) return 2
  return s.apps || s.noApps ? 5 : 3
}

export type TestNote = { text: string; tone: 'neutral' | 'positive' | 'attention' }

/** Plain words for the test's result. A card that couldn't load facts is not reported as a success. */
export function testResult(c: Pick<CardEvent, 'cardStatus' | 'cardLatencyMs' | 'notified'>): {
  note: TestNote
  open: boolean
} {
  if (c.cardStatus === 'error')
    return {
      note: {
        tone: 'attention',
        text: "Heads Up spotted the token but couldn't load its facts. Check your connection, then send the test again.",
      },
      open: false,
    }
  if (c.cardStatus === 'unknown')
    return {
      note: { tone: 'attention', text: 'Heads Up spotted the token, but there is no market data for it right now.' },
      open: true,
    }
  return {
    note: {
      tone: 'positive',
      text: c.notified
        ? `Card ready in ${(c.cardLatencyMs / 1000).toFixed(1)} s. Check your notifications, or open it here.`
        : 'Card ready. Notifications are off, so open it here.',
    },
    open: true,
  }
}

export const TEST_NO_ANSWER: TestNote = {
  tone: 'attention',
  text: 'No card yet. If you just turned on notification access, Android may need a moment. Send the test again.',
}
