// Developer-screen listener panel (P1–P3 Home, moved to the debug-only Developer screen in P4): status, adb source switch, recent cards.
// Shows only what the native side stores: token, source app, time, card status, latency. Never message text.
import { router } from 'expo-router'
import React, { useCallback, useEffect, useState } from 'react'
import { AppState, Button, PermissionsAndroid, Platform, Pressable, Text, View } from 'react-native'
import { HeadsUpListener, type ListenerStatus, type Mention } from '@/modules/headsup-listener'
import { appStyles } from '@/constants/app-styles'
import { ellipsify } from '@/utils/ellipsify'

const SHELL = 'com.android.shell'

/** FR-C6: Android 13+ needs a runtime grant; if the user already said no twice, only Settings can change it. */
async function requestNotifications(): Promise<void> {
  if (Platform.OS !== 'android') return
  if (Platform.Version >= 33) {
    const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
    if (res === PermissionsAndroid.RESULTS.GRANTED) return
  }
  HeadsUpListener.openAppDetailsSettings()
}

function statusLabel(m: Mention): string {
  const ms = m.cardLatencyMs
  return ms === null || ms === undefined ? m.cardStatus : `${m.cardStatus} in ${(ms / 1000).toFixed(1)} s`
}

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
    const again = () => {
      refresh().catch(() => undefined)
    }
    again()
    const subs = [
      HeadsUpListener.onMention(again),
      HeadsUpListener.onCard(again),
      AppState.addEventListener('change', (state) => {
        if (state === 'active') again()
      }),
    ]
    return () => subs.forEach((s) => s.remove())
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
        {!!status && (
          <Text
            testID="notifications-status"
            style={status.notificationsAllowed ? appStyles.textSuccess : appStyles.textDanger}
          >
            {status.notificationsAllowed
              ? 'Cards can be shown'
              : "Notifications are off, so cards can't be shown. Tokens are still recorded below."}
          </Text>
        )}
        {!!status && !status.notificationsAllowed && (
          <Button
            testID="allow-notifications"
            title="Allow notifications"
            onPress={() =>
              requestNotifications()
                .then(refresh)
                .catch(() => undefined)
            }
          />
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
            <Pressable
              key={m.id}
              testID="mention-row"
              onPress={() => router.push({ pathname: '/card/[token]', params: { token: m.token } })}
            >
              <Text>
                {m.token.startsWith('$') ? m.token : ellipsify(m.token, 6)} · {m.sourcePackage} ·{' '}
                {new Date(m.detectedAt).toLocaleTimeString()} · {statusLabel(m)}
              </Text>
            </Pressable>
          ))
        )}
        {mentions.length > 0 && <Text style={{ color: '#555', fontSize: 12 }}>Data by CoinGecko API</Text>}
      </View>
    </View>
  )
}
