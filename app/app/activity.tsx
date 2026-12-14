// Activity (FR-A6): everything Heads Up recorded and every request it made, so the privacy promise can be checked.
import { useFocusEffect } from 'expo-router'
import React, { useCallback, useState } from 'react'
import { Alert, Platform, Text } from 'react-native'
import { Attribution } from '@/components/attribution'
import { Button, Callout, Group, Pill, Row, Screen, TokenAvatar } from '@/components/ui'
import { color, type } from '@/constants/theme'
import { AppConfig } from '@/constants/app-config'
import { useCardPreferences } from '@/components/card-preferences'
import { cardStatusLabel, sourceLabel } from '@/hooks/use-listener-state'
import { clearLocalData } from '@/lib/storage'
import { type ChatApp, HeadsUpListener, type Mention, type NetworkLogEntry } from '@/modules/headsup-listener'
import { timeAgo } from '@/utils/time'

export default function ActivityScreen() {
  const { setEnabled } = useCardPreferences()
  const [mentions, setMentions] = useState<Mention[]>([])
  const [log, setLog] = useState<NetworkLogEntry[]>([])
  const [apps, setApps] = useState<ChatApp[]>([])
  const [cleared, setCleared] = useState(false)

  const load = useCallback(async () => {
    if (Platform.OS !== 'android') return
    const [m, l, a] = await Promise.all([
      HeadsUpListener.getMentions(100),
      HeadsUpListener.getNetworkLog(100),
      HeadsUpListener.getChatApps(),
    ])
    setMentions(m)
    setLog(l)
    setApps(a)
  }, [])

  useFocusEffect(
    useCallback(() => {
      load().catch(() => undefined)
    }, [load]),
  )

  function confirmClear() {
    Alert.alert(
      'Clear data?',
      'Deletes the token list, the network log and your watch list on this phone, and turns off Show what I hold. Your chat app choices stay as they are. Notes already saved on Solana devnet are public and stay there.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            await HeadsUpListener.clearData()
            await clearLocalData()
            await setEnabled(false)
            setCleared(true)
            await load()
          },
        },
      ],
    )
  }

  return (
    <Screen testID="activity">
      <Callout icon="lock" title="Message text is never stored">
        What Heads Up kept on this phone and every request it made. Message text is never stored, so it can&apos;t
        appear here.
      </Callout>

      <Group label={`Tokens seen (${mentions.length})`} testID="activity-mentions">
        {mentions.length === 0 ? (
          <Row title="None." icon="sensors" />
        ) : (
          mentions.map((m) => (
            <Row
              key={m.id}
              testID="activity-mention"
              title={m.token}
              mono
              leading={<TokenAvatar token={m.token} size={32} />}
              subtitle={`${sourceLabel(m.sourcePackage, apps)} · ${timeAgo(m.detectedAt)} · ${cardStatusLabel(m)}`}
            />
          ))
        )}
      </Group>

      <Group
        label={`Network requests (${log.length})`}
        testID="activity-network"
        footer={`Card lookups go to the Heads Up server (${hostOf(AppConfig.workerUrl)}). Watch also talks to Solana devnet. GET /health, sent when the app opens, only opens the connection early so the first card is fast; it carries no data.`}
      >
        {log.length === 0 ? (
          <Row title="None." icon="north_east" />
        ) : (
          log.map((e) => (
            <Row
              key={e.id}
              testID="activity-request"
              mono
              title={
                e.path.startsWith('/')
                  ? `${e.method} ${e.path}${e.query ? `?${e.query}` : ''}`
                  : `${e.method} ${e.path} (${e.query.replace(/^method=/, '')})`
              }
              subtitle={timeAgo(e.at)}
              trailing={
                <Pill
                  label={e.status === 0 ? 'no response' : `HTTP ${e.status}`}
                  tone={e.status === 0 || e.status >= 400 ? 'critical' : 'neutral'}
                />
              }
            />
          ))
        )}
      </Group>

      <Button kind="destructive" icon="delete" title="Clear data" testID="clear-data" onPress={confirmClear} />
      {cleared ? (
        <Text
          style={[type.footnote, { color: color.positive, textAlign: 'center' }]}
          accessibilityLiveRegion="polite"
          testID="cleared"
        >
          Cleared.
        </Text>
      ) : null}
      <Attribution />
    </Screen>
  )
}

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
