// Setup decisions shared by onboarding, Home and Settings (FR-A1, FR-A3, FR-C6). Pure, so the rules are unit-tested.
import { type CardEvent } from '@/modules/headsup-listener'

/** Android 13 (API 33) asks for notifications at runtime and restricts access for apps installed from a file. */
export const ANDROID_13 = 33

/** How long to wait for the test card. Longer than the native fetch can take, so a late answer still wins. */
export const TEST_CARD_WAIT_MS = 20_000

export type NotificationAnswer = 'granted' | 'declined' | 'blocked'

/**
 * What the user answered. `declined`: Android will ask again, so stay here. `blocked`: Android no longer shows
 * the question, so only its settings can change it.
 */
export function notificationAnswer(result: string): NotificationAnswer {
  if (result === 'granted') return 'granted'
  return result === 'never_ask_again' ? 'blocked' : 'declined'
}

/** The apps step can't be done on a phone with no supported chat app; it must not hold up setup. */
export function noChatApps(apps: { installed: boolean }[]): boolean {
  return apps.length > 0 && !apps.some((a) => a.installed)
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
