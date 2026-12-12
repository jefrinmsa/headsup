// Home (P4): is Heads Up working, what did it see, what am I watching. Every problem comes with its fix.
import { router, useFocusEffect } from 'expo-router'
import React, { useCallback, useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { Icon } from '@/components/icon'
import { AccessStep, AppsPicker, NotificationsStep, TestNotificationButton } from '@/components/setup-steps'
import { Callout, Card, Group, IconButton, IconTile, LargeTitle, Pill, Row, Screen, TokenAvatar } from '@/components/ui'
import { color, radius, space, type } from '@/constants/theme'
import { activeSources, cardStatusLabel, sourceLabel, useListenerState } from '@/hooks/use-listener-state'
import { getWatchlist, isOnboarded, type WatchEntry } from '@/lib/storage'
import { explorerTxUrl } from '@/lib/watch'
import { ellipsify } from '@/utils/ellipsify'
import { timeAgo } from '@/utils/time'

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

  if (!ready) return <Screen edges={['top']} scroll={false} />

  const s = state.status
  const sources = activeSources(state.apps)
  const allGood = !!s && s.notificationsAllowed && s.listenerEnabled && sources.length > 0

  return (
    <Screen testID="home" edges={['top', 'left', 'right']}>
      <LargeTitle
        title="Heads Up"
        subtitle={<Pill label="Watch uses Solana devnet" icon="public" tone="accent" />}
        trailing={
          <>
            <IconButton
              icon="receipt_long"
              label="Activity"
              testID="nav-activity"
              onPress={() => router.push('/activity')}
            />
            <IconButton
              icon="settings"
              label="Settings"
              testID="nav-settings"
              onPress={() => router.push('/settings')}
            />
          </>
        }
      />

      <View testID="home-status">
        {s === null ? (
          <Card>
            <Row title="Checking…" icon="pending" />
          </Card>
        ) : allGood ? (
          <ListeningHero count={sources.length} names={sources.map((a) => a.label)} />
        ) : (
          <Card style={{ gap: space.xl }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <IconTile icon="error" tone="attention" />
              <View style={{ flex: 1 }}>
                <Text style={type.title2}>Heads Up can&apos;t show cards yet</Text>
                <Text style={type.subhead}>Fix the steps below and cards start arriving.</Text>
              </View>
            </View>
            {!s.notificationsAllowed ? <NotificationsStep state={state} /> : null}
            {!s.listenerEnabled ? <AccessStep state={state} /> : null}
            {s.listenerEnabled && sources.length === 0 ? <AppsPicker state={state} /> : null}
          </Card>
        )}
      </View>

      {s?.hiddenPreviewApps.length ? (
        <Callout tone="attention" icon="visibility" title="Message previews look hidden">
          {`Check notification previews in ${s.hiddenPreviewApps.join(', ')}. Several recent alerts contained no message text, so Heads Up had nothing to read.`}
        </Callout>
      ) : null}

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <IconTile icon="science" tone="accent" />
          <View style={{ flex: 1 }}>
            <Text style={type.headline}>Try it</Text>
            <Text style={type.subhead}>A sample chat message that mentions a token. No group chat needed.</Text>
          </View>
        </View>
        <TestNotificationButton state={state} kind={allGood ? 'tonal' : 'filled'} />
      </Card>

      <Group label="Recent tokens" testID="mention-list">
        {state.mentions.length === 0 ? (
          <Empty icon="sensors" text="No tokens seen yet. They show up here as soon as one is mentioned in a chat." />
        ) : (
          state.mentions.map((m) => (
            <Row
              key={m.id}
              testID="mention-row"
              title={m.token.startsWith('$') ? m.token : ellipsify(m.token, 6)}
              titleStyle={{ fontWeight: '700' }}
              subtitle={`${sourceLabel(m.sourcePackage, state.apps)} · ${timeAgo(m.detectedAt)} · ${cardStatusLabel(m)}`}
              leading={<TokenAvatar token={m.token} />}
              chevron
              hint="Opens the card"
              onPress={() => router.push({ pathname: '/card/[token]', params: { token: m.token } })}
            />
          ))
        )}
      </Group>

      <Group label="Watching" testID="watch-list">
        {watchlist.length === 0 ? (
          <Empty icon="bookmark" text="Nothing yet. Tap Watch on a card to keep a token here." />
        ) : (
          watchlist.map((w) => (
            <Row
              key={w.mint}
              testID="watch-row"
              title={w.symbol ? `$${w.symbol}` : ellipsify(w.mint, 6)}
              titleStyle={{ fontWeight: '700' }}
              subtitle={`${w.name ? `${w.name} · ` : ''}Since ${new Date(w.at).toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'short',
              })}`}
              leading={<TokenAvatar token={w.mint} symbol={w.symbol} />}
              onPress={() => router.push({ pathname: '/card/[token]', params: { token: w.mint } })}
              trailing={
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`Devnet note ${ellipsify(w.signature, 4)} on Solana Explorer`}
                  onPress={() => Linking.openURL(explorerTxUrl(w.signature))}
                  hitSlop={8}
                  android_ripple={{ color: color.ripple, borderless: true, radius: 22 }}
                  style={styles.trailingIcon}
                >
                  <Icon name="open_in_new" size={20} color={color.accent} />
                </Pressable>
              }
            />
          ))
        )}
      </Group>

      <Attribution />
    </Screen>
  )
}

function ListeningHero({ count, names }: { count: number; names: string[] }) {
  return (
    <View
      style={styles.hero}
      testID="home-all-good"
      accessible
      accessibilityLabel={`Done: Listening in ${count} app${count === 1 ? '' : 's'}. When someone mentions a Solana token address or $TICKER, a card with facts appears.`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={styles.heroIcon}>
          <Icon name="sensors" size={24} color="#9BE5B4" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.title2, { color: '#FFFFFF' }]}>
            Listening in {count} app{count === 1 ? '' : 's'}
          </Text>
          <Text style={[type.subhead, { color: '#C9CED6' }]} numberOfLines={1}>
            {names.join(' · ')}
          </Text>
        </View>
      </View>
      <Text style={[type.subhead, { color: '#DDE1E7' }]}>
        When someone mentions a Solana token address or $TICKER, a card with facts appears.
      </Text>
      <View style={styles.heroFoot}>
        <Icon name="lock" size={16} color="#C9CED6" />
        <Text style={[type.footnote, { color: '#C9CED6', flex: 1 }]}>Message text never leaves this phone.</Text>
      </View>
    </View>
  )
}

function Empty({ icon, text }: { icon: 'sensors' | 'bookmark'; text: string }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={28} color={color.ink3} />
      <Text style={[type.subhead, { textAlign: 'center', color: color.ink3 }]}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  hero: { backgroundColor: color.ink, borderRadius: radius.sheet, gap: space.l, padding: space.xl },
  heroIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(155,229,180,0.16)',
    borderRadius: radius.full,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  heroFoot: {
    alignItems: 'center',
    borderTopColor: 'rgba(255,255,255,0.12)',
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: space.s,
    paddingTop: space.m,
  },
  empty: { alignItems: 'center', gap: space.s, paddingHorizontal: space.xxl, paddingVertical: space.xxl },
  trailingIcon: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 },
})
