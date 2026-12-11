// P1 (temporary) listener panel: status + live list of detected tokens.
// Shows only what the native side stores: token, source app, time, status. Never message text.
import React, { useCallback, useEffect, useState } from 'react'
import { AppState, Button, Text, View } from 'react-native'
import { HeadsUpListener, type ListenerStatus, type Mention } from '@/modules/headsup-listener'
import { appStyles } from '@/constants/app-styles'
import { ellipsify } from '@/utils/ellipsify'

const SHELL = 'com.android.shell'

export function ListenerFeatureIndex() {
  const [status, setStatus] = useState<ListenerStatus | null>(null)
  const [mentions, setMentions] = useState<Mention[]>([])
  const [shellAllowed, setShellAllowed] = useState<boolean | null>(null)

  const refresh = useCallback(async () => {
    const [s, m, apps] = await Promise.all([
      HeadsUpListener.getStatus(),
      HeadsUpListener.getMentions(10),
      HeadsUpListener.getChatApps(),
    ])
    setStatus(s)
    setMentions(m)
    setShellAllowed(apps.find((a) => a.packageName === SHELL)?.enabled ?? null)
  }, [])

  // Debug builds only: lets CP1 1.7 check that removing a source stops detection.
  const toggleShell = useCallback(async () => {
    const apps = await HeadsUpListener.getChatApps()
    const enabled = apps.filter((a) => a.enabled).map((a) => a.packageName)
    const next = shellAllowed ? enabled.filter((p) => p !== SHELL) : [...enabled, SHELL]
    await HeadsUpListener.setAllowlist(next)
    await refresh()
  }, [refresh, shellAllowed])

  useEffect(() => {
    refresh().catch(() => undefined)
    const sub = HeadsUpListener.onMention(() => {
      refresh().catch(() => undefined)
    })
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh().catch(() => undefined)
    })
    return () => {
      sub.remove()
      appSub.remove()
    }
  }, [refresh])

  return (
    <View style={appStyles.stack}>
      <Text style={appStyles.title}>Listener</Text>
      <View style={appStyles.card}>
        <Text testID="listener-status" style={status?.listenerEnabled ? appStyles.textSuccess : appStyles.textDanger}>
          {status === null
            ? 'Checking…'
            : status.listenerEnabled
              ? 'Listening for tokens'
              : 'Notification access is off'}
        </Text>
        {!!status && !status.listenerEnabled && (
          <Button title="Open notification access" onPress={() => HeadsUpListener.openNotificationAccessSettings()} />
        )}
        {!!status?.debugBuild && shellAllowed !== null && (
          <Button
            testID="toggle-shell"
            title={shellAllowed ? 'Stop reading adb test notifications' : 'Read adb test notifications'}
            onPress={() => toggleShell().catch(() => undefined)}
          />
        )}
      </View>
      <Text style={{ fontWeight: 'bold' }}>Recent tokens ({mentions.length})</Text>
      <View style={appStyles.card} testID="mention-list">
        {mentions.length === 0 ? (
          <Text>No tokens seen yet</Text>
        ) : (
          mentions.map((m) => (
            <Text key={m.id} testID="mention-row">
              {m.token.startsWith('$') ? m.token : ellipsify(m.token, 6)} · {m.sourcePackage} ·{' '}
              {new Date(m.detectedAt).toLocaleTimeString()} · {m.cardStatus}
            </Text>
          ))
        )}
      </View>
    </View>
  )
}
