// Activity (FR-A6): everything Heads Up recorded and every request it made, so the privacy promise can be checked.
import { useFocusEffect } from 'expo-router'
import React, { useCallback, useState } from 'react'
import { Alert, Platform, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { Btn, Section, ui } from '@/components/ui'
import { AppConfig } from '@/constants/app-config'
import { useCardPreferences } from '@/components/card-preferences'
import { cardStatusLabel, sourceLabel } from '@/hooks/use-listener-state'
import { clearLocalData } from '@/lib/storage'
import { type ChatApp, HeadsUpListener, type Mention, type NetworkLogEntry } from '@/modules/headsup-listener'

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
      'Deletes the token list, the network log, your watch list and your chat app choices on this phone. Notes already saved on Solana devnet are public and stay there.',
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
    <SafeAreaView style={ui.screen} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={ui.scroll} testID="activity">
        <Text style={ui.body}>
          What Heads Up kept on this phone and every request it made. Message text is never stored, so it can&apos;t
          appear here.
        </Text>

        <Section title={`Tokens seen (${mentions.length})`} testID="activity-mentions">
          {mentions.length === 0 ? (
            <Text style={ui.muted}>None.</Text>
          ) : (
            mentions.map((m) => (
              <View key={m.id} style={{ paddingVertical: 4 }} testID="activity-mention">
                <Text style={[ui.mono, { color: '#1b1b1f' }]} selectable>
                  {m.token}
                </Text>
                <Text style={ui.muted}>
                  {sourceLabel(m.sourcePackage, apps)} · {new Date(m.detectedAt).toLocaleString()} ·{' '}
                  {cardStatusLabel(m)}
                </Text>
              </View>
            ))
          )}
        </Section>

        <Section title={`Network requests (${log.length})`} testID="activity-network">
          <Text style={ui.muted}>
            Card lookups go to the Heads Up server ({hostOf(AppConfig.workerUrl)}). Watch also talks to Solana devnet.
            GET /health, sent when the app opens, only opens the connection early so the first card is fast; it carries
            no data.
          </Text>
          {log.length === 0 ? (
            <Text style={ui.muted}>None.</Text>
          ) : (
            log.map((e) => (
              <View key={e.id} style={{ paddingVertical: 4 }} testID="activity-request">
                <Text style={ui.mono} selectable>
                  {e.path.startsWith('/')
                    ? `${e.method} ${e.path}${e.query ? `?${e.query}` : ''}`
                    : `${e.method} ${e.path} (${e.query.replace(/^method=/, '')})`}
                </Text>
                <Text style={ui.muted}>
                  {new Date(e.at).toLocaleString()} · {e.status === 0 ? 'no response' : `HTTP ${e.status}`}
                </Text>
              </View>
            ))
          )}
        </Section>

        <Btn kind="danger" title="Clear data" testID="clear-data" onPress={confirmClear} />
        {cleared ? (
          <Text style={ui.muted} accessibilityLiveRegion="polite" testID="cleared">
            Cleared.
          </Text>
        ) : null}
        <Attribution />
      </ScrollView>
    </SafeAreaView>
  )
}

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
