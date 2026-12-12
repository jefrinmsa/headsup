import { describe, expect, it } from 'vitest'
import { previewHint } from './preview-hint'

describe('previewHint', () => {
  it('asks to turn previews on for chat apps', () => {
    expect(previewHint(['Telegram'], 35)).toEqual({
      title: 'Message previews look hidden',
      body: 'Recent alerts from Telegram contained no message text, so Heads Up had nothing to read. Turn on message previews in its notification settings.',
    })
    expect(previewHint(['Telegram', 'WhatsApp', 'Signal'], 34)?.body).toContain(
      'from Telegram, WhatsApp and Signal contained',
    )
  })

  it('explains that Android 15 removes SMS text, with no setting to look for', () => {
    const h = previewHint(['Messages'], 35)!
    expect(h.title).toBe('Android hides SMS text from other apps')
    expect(h.body).toContain('no setting changes that')
    expect(h.body).not.toContain('Turn on message previews')
  })

  it('treats Messages like any chat app before Android 15', () => {
    expect(previewHint(['Messages'], 34)?.title).toBe('Message previews look hidden')
  })

  it('covers both causes at once', () => {
    const h = previewHint(['Telegram', 'Messages'], 36)!
    expect(h.title).toBe('Some messages arrive without text')
    expect(h.body).toContain('from Telegram contained')
    expect(h.body).toContain('SMS notifications')
  })

  it('shows nothing when no app is affected', () => {
    expect(previewHint([], 35)).toBeNull()
  })
})
