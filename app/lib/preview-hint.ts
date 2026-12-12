// Home hint when recent notifications from a chat app arrived without message text (Prefs.hiddenPreviewApps).
// Two different causes, so two different fixes:
//  - the chat app hides previews: the user can turn previews on in that app;
//  - Google Messages on Android 15+ (API 35): Android marks SMS notifications sensitive and removes their text
//    before any other app sees it (DETECTION_SPEC "Known limitation"). No setting fixes that, so don't send the
//    user looking for one.

/** The label Prefs.KNOWN_CHAT_APPS gives Google Messages. */
export const SMS_APP_LABEL = 'Messages'
export const ANDROID_15_API = 35

export type PreviewHint = { title: string; body: string }

function list(apps: string[]): string {
  if (apps.length <= 1) return apps.join('')
  return `${apps.slice(0, -1).join(', ')} and ${apps[apps.length - 1]}`
}

export function previewHint(apps: string[], androidApi: number): PreviewHint | null {
  if (apps.length === 0) return null
  const smsProtected = androidApi >= ANDROID_15_API && apps.includes(SMS_APP_LABEL)
  const others = smsProtected ? apps.filter((a) => a !== SMS_APP_LABEL) : apps
  const sms =
    'On Android 15 and later, Android can remove the text of SMS notifications before other apps see it, to protect one-time codes. Heads Up can’t read tokens in SMS, and no setting changes that. Chat apps such as Telegram, WhatsApp and Signal aren’t affected.'
  const chat = `Recent alerts from ${list(others)} contained no message text, so Heads Up had nothing to read. Turn on message previews in ${others.length === 1 ? 'its' : 'their'} notification settings.`
  if (!smsProtected) return { title: 'Message previews look hidden', body: chat }
  if (others.length === 0) return { title: 'Android hides SMS text from other apps', body: sms }
  return { title: 'Some messages arrive without text', body: `${chat} ${sms}` }
}
