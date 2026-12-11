// Live listener state for Home, onboarding and Settings: permissions, chat apps, recent mentions.
// Refreshes when the native side reports a mention or a card, and when the app comes back to the front
// (the user may have just changed a permission in Settings).
import { useCallback, useEffect, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { type ChatApp, HeadsUpListener, type ListenerStatus, type Mention } from '@/modules/headsup-listener'

export type ListenerState = {
  status: ListenerStatus | null
  apps: ChatApp[]
  mentions: Mention[]
  refresh: () => Promise<void>
}

export function useListenerState(mentionLimit = 10): ListenerState {
  const [status, setStatus] = useState<ListenerStatus | null>(null)
  const [apps, setApps] = useState<ChatApp[]>([])
  const [mentions, setMentions] = useState<Mention[]>([])

  const refresh = useCallback(async () => {
    if (Platform.OS !== 'android') return
    const [s, a, m] = await Promise.all([
      HeadsUpListener.getStatus(),
      HeadsUpListener.getChatApps(),
      HeadsUpListener.getMentions(mentionLimit),
    ])
    setStatus(s)
    setApps(a)
    setMentions(m)
  }, [mentionLimit])

  useEffect(() => {
    if (Platform.OS !== 'android') return
    const again = () => {
      refresh().catch(() => undefined)
    }
    again()
    const subs = [
      HeadsUpListener.onMention(again),
      HeadsUpListener.onCard(again),
      AppState.addEventListener('change', (s) => {
        if (s === 'active') again()
      }),
    ]
    return () => subs.forEach((s) => s.remove())
  }, [refresh])

  return { status, apps, mentions, refresh }
}

/** Apps that can actually produce mentions: allowlisted and installed (the adb shell counts in debug builds). */
export function activeSources(apps: ChatApp[]): ChatApp[] {
  return apps.filter((a) => a.enabled && a.installed)
}

/** Display name for a mention's source app. */
export function sourceLabel(pkg: string, apps: ChatApp[]): string {
  if (pkg === 'com.headsup.seeker') return 'Test message'
  if (pkg === 'com.android.shell') return 'adb (test)'
  return apps.find((a) => a.packageName === pkg)?.label ?? pkg
}

/** Card status in plain words (Home, Activity). */
export function cardStatusLabel(m: Mention): string {
  const s = m.cardLatencyMs
  const t = s === null || s === undefined ? '' : ` in ${(s / 1000).toFixed(1)} s`
  switch (m.cardStatus) {
    case 'card':
      return `Card shown${t}`
    case 'candidates':
      return `Several tokens share this name${t}`
    case 'unknown':
      return `No market data${t}`
    case 'error':
      return `Couldn't load facts${t}`
    case 'queued':
      return 'Waiting: many tokens at once'
    default:
      return 'Looking up…'
  }
}
