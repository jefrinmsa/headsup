// Home (P4): is Heads Up working, what did it see, what am I watching. Every problem comes with its fix.
import { router, useFocusEffect } from 'expo-router'
import React, { useCallback, useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { AccessStep, AppsPicker, NotificationsStep, TestNotificationButton } from '@/components/setup-steps'
import { Btn, colors, Section, StatusRow, ui } from '@/components/ui'
import { activeSources, cardStatusLabel, sourceLabel, useListenerState } from '@/hooks/use-listener-state'
import { getWatchlist, isOnboarded, type WatchEntry } from '@/lib/storage'
import { explorerTxUrl } from '@/lib/watch'
import { ellipsify } from '@/utils/ellipsify'

export default function HomeScreen() {
  const state = useListenerState(10)
  const [ready, setReady] = useState(false)
  const [watchlist, setWatchlist] = useState<WatchEntry[]>([])

  // Only when Home is actually on screen: a card opened from a notification on a cold start has Home
  // underneath it (anchor), and that must not jump to onboarding.
  useFocusEffect(
    useCallback(() => {
      let live = true
      isOnboarded()
        .then((done) => {
          if (!live) return
          if (!done) router.replace('/onboarding')
          else setReady(true)
        })
        .catch(() => setReady(true))
      getWatchlist()
        .then((l) => live && setWatchlist(l))
        .catch(() => undefined)
      state.refresh().catch(() => undefined)
      return () => {
        live = false
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  )

  if (!ready) return <SafeAreaView style={ui.screen} />

  const s = state.status
  const sources = activeSources(state.apps)
  const allGood = !!s && s.notificationsAllowed && s.listenerEnabled && sources.length > 0

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={ui.scroll} testID="home">
        <View style={[ui.row, { minHeight: 0 }]}>
          <Text style={ui.h1} accessibilityRole="header">
            Heads Up
          </Text>
          <View
            style={[ui.badge, { borderColor: colors.accent }]}
            accessible
            accessibilityLabel="Watch uses Solana devnet"
          >
            <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>Watch: Devnet</Text>
          </View>
        </View>

        <Section testID="home-status">
          {s === null ? (
            <StatusRow ok={null} text="Checking…" />
          ) : allGood ? (
            <StatusRow
              ok
              testID="home-all-good"
              text={`Listening in ${sources.length} app${sources.length === 1 ? '' : 's'}`}
              detail="When someone mentions a Solana token address or $TICKER, a card with facts appears."
            />
          ) : (
            <View style={{ gap: 12 }}>
              <Text style={ui.sectionTitle}>Heads Up can&apos;t show cards yet</Text>
              {!s.notificationsAllowed ? <NotificationsStep state={state} /> : null}
              {!s.listenerEnabled ? <AccessStep state={state} /> : null}
              {s.listenerEnabled && sources.length === 0 ? <AppsPicker state={state} /> : null}
            </View>
          )}
        </Section>

        <Section title="Try it">
          <Text style={ui.muted}>
            Sends a sample chat message that mentions a token, so you can see a card without a group chat.
          </Text>
          <TestNotificationButton state={state} />
        </Section>

        {state.status?.hiddenPreviewApps.length ? (
          <Text style={ui.muted}>
            Check notification previews in {state.status.hiddenPreviewApps.join(', ')}. Several recent alerts contained
            no message text.
          </Text>
        ) : null}

        <Section title="Recent tokens" testID="mention-list">
          {state.mentions.length === 0 ? (
            <Text style={ui.muted}>No tokens seen yet. They show up here as soon as one is mentioned.</Text>
          ) : (
            state.mentions.map((m) => (
              <Pressable
                key={m.id}
                testID="mention-row"
                accessibilityRole="button"
                accessibilityHint="Opens the card"
                onPress={() => router.push({ pathname: '/card/[token]', params: { token: m.token } })}
                style={({ pressed }) => [{ gap: 2, paddingVertical: 6 }, pressed && ui.pressed]}
              >
                <Text style={[ui.body, { fontWeight: '600' }]}>
                  {m.token.startsWith('$') ? m.token : ellipsify(m.token, 6)}
                </Text>
                <Text style={ui.muted}>
                  {sourceLabel(m.sourcePackage, state.apps)} · {new Date(m.detectedAt).toLocaleTimeString()} ·{' '}
                  {cardStatusLabel(m)}
                </Text>
              </Pressable>
            ))
          )}
        </Section>

        <Section title="Watching" testID="watch-list">
          {watchlist.length === 0 ? (
            <Text style={ui.muted}>Nothing yet. Tap Watch on a card to keep a token here.</Text>
          ) : (
            watchlist.map((w) => (
              <View key={w.mint} style={{ gap: 2, paddingVertical: 6 }} testID="watch-row">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/card/[token]', params: { token: w.mint } })}
                >
                  <Text style={[ui.body, { fontWeight: '600' }]}>
                    {w.symbol ? `$${w.symbol}` : ellipsify(w.mint, 6)}
                    {w.name ? <Text style={ui.muted}> · {w.name}</Text> : null}
                  </Text>
                </Pressable>
                <Pressable accessibilityRole="link" onPress={() => Linking.openURL(explorerTxUrl(w.signature))}>
                  <Text style={[ui.muted, { textDecorationLine: 'underline' }]}>
                    Since {new Date(w.at).toLocaleDateString()} · devnet note {ellipsify(w.signature, 4)}
                  </Text>
                </Pressable>
              </View>
            ))
          )}
        </Section>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn
            kind="secondary"
            title="Activity"
            style={{ flex: 1 }}
            testID="nav-activity"
            onPress={() => router.push('/activity')}
          />
          <Btn
            kind="secondary"
            title="Settings"
            style={{ flex: 1 }}
            testID="nav-settings"
            onPress={() => router.push('/settings')}
          />
        </View>
        <Attribution />
      </ScrollView>
    </SafeAreaView>
  )
}
