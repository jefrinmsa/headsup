import { describe, expect, it } from 'vitest'
import {
  nextStep,
  noChatApps,
  notificationAnswer,
  readsNow,
  setupProgress,
  TEST_NO_ANSWER,
  testResult,
} from './setup-flow'

describe('notificationAnswer', () => {
  it('lets the user try again after one refusal or after closing the question', () => {
    expect(notificationAnswer('granted', 2000, null)).toBe('granted')
    expect(notificationAnswer('denied', 2000, null)).toBe('declined')
    expect(notificationAnswer('never_ask_again', 2000, null)).toBe('declined')
  })

  it('is blocked when Android answers without asking, or says so twice', () => {
    expect(notificationAnswer('never_ask_again', 60, null)).toBe('blocked')
    expect(notificationAnswer('never_ask_again', 2000, 'declined')).toBe('blocked')
  })
})

describe('setup steps', () => {
  const s = { notifications: true, access: true, apps: true, noApps: false }

  it('knows a phone with no supported chat app from a list that has not loaded yet', () => {
    expect(noChatApps([])).toBe(false)
    expect(noChatApps([{ installed: false }, { installed: false }])).toBe(true)
    expect(noChatApps([{ installed: false }, { installed: true }])).toBe(false)
  })

  it('counts the apps step only when it can be done', () => {
    expect(setupProgress({ ...s, apps: false })).toEqual({ done: 2, total: 3 })
    expect(setupProgress({ ...s, apps: false, noApps: true })).toEqual({ done: 2, total: 2 })
    expect(setupProgress({ ...s, access: false })).toEqual({ done: 2, total: 3 })
  })

  it('leads to the first unfinished step, then the test', () => {
    expect(nextStep({ ...s, notifications: false, access: false })).toBe(1)
    expect(nextStep({ ...s, access: false })).toBe(2)
    expect(nextStep({ ...s, apps: false })).toBe(3)
    expect(nextStep({ ...s, apps: false, noApps: true })).toBe(5)
    expect(nextStep(s)).toBe(5)
  })
})

describe('readsNow', () => {
  const app = (label: string, installed = true, enabled = true) => ({ label, installed, enabled })

  it('names only the installed apps that are switched on', () => {
    expect(
      readsNow([app('Telegram'), app('WhatsApp'), app('Messages'), app('Slack', false), app('X', true, false)]),
    ).toBe('Switched on right now: Telegram, WhatsApp and Messages. You can switch any of them off.')
    expect(readsNow([app('Messages')])).toBe('Switched on right now: Messages. You can switch any of them off.')
  })

  it('says so when nothing would be read', () => {
    expect(readsNow([app('Telegram', false), app('Messages', true, false)])).toContain('No chat app')
  })
})

describe('testResult', () => {
  const c = { cardStatus: 'card', cardLatencyMs: 1140, notified: true } as const

  it('reports a card with its time', () => {
    expect(testResult(c)).toEqual({
      note: { tone: 'positive', text: 'Card ready in 1.1 s. Check your notifications, or open it here.' },
      open: true,
    })
    expect(testResult({ ...c, notified: false }).note.text).toBe('Card ready. Notifications are off, so open it here.')
  })

  it('never calls a failed lookup ready', () => {
    const failed = testResult({ ...c, cardStatus: 'error' })
    expect(failed.note.tone).toBe('attention')
    expect(failed.note.text).not.toContain('ready')
    expect(failed.open).toBe(false)
    expect(testResult({ ...c, cardStatus: 'unknown' }).note.text).not.toContain('ready')
    expect(TEST_NO_ANSWER.text).not.toContain('ready')
  })
})
