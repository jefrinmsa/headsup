// Onboarding (FR-A1): what Heads Up does, the privacy promise, then each setup step with live status.
// Every step can be skipped; Home keeps showing what is still missing.
import { router } from 'expo-router'
import React, { type PropsWithChildren } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Icon } from '@/components/icon'
import { AccessStep, AppsPicker, NotificationsStep, TestNotificationButton, WalletStep } from '@/components/setup-steps'
import { Button, Card, IconTile, Screen } from '@/components/ui'
import { color, radius, space, type } from '@/constants/theme'
import { activeSources, useListenerState } from '@/hooks/use-listener-state'
import { setOnboarded } from '@/lib/storage'

export default function OnboardingScreen() {
  const state = useListenerState(1)
  const s = state.status
  const sources = activeSources(state.apps)
  const done = [!!s?.notificationsAllowed, !!s?.listenerEnabled, sources.length > 0]
  const doneCount = done.filter(Boolean).length
  const ready = !!s && s.notificationsAllowed && s.listenerEnabled

  async function finish() {
    await setOnboarded(true)
    router.replace('/')
  }

  return (
    <Screen
      testID="onboarding"
      edges={['top', 'bottom', 'left', 'right']}
      footer={
        <View style={{ flex: 1, gap: space.s }}>
          <Button
            testID="onboarding-done"
            title={ready ? 'Done' : 'Skip for now'}
            kind={ready ? 'filled' : 'tonal'}
            icon={ready ? 'check' : undefined}
            onPress={() => finish().catch(() => undefined)}
          />
          {!ready ? (
            <Text style={[type.footnote, { textAlign: 'center' }]}>
              Without notifications and notification access, cards can&apos;t appear. Home shows what is missing.
            </Text>
          ) : sources.length === 0 ? (
            <Text style={[type.footnote, { textAlign: 'center' }]}>
              No chat apps are switched on yet: only test messages will produce cards.
            </Text>
          ) : null}
        </View>
      }
    >
      <View style={styles.brand}>
        <View style={styles.mark}>
          <Icon name="visibility" size={34} color={color.onAccent} filled />
        </View>
        <Text style={type.largeTitle} accessibilityRole="header">
          Heads Up
        </Text>
        <Text style={[type.headline, { color: color.ink2 }]}>
          The second notification that saves you from the first.
        </Text>
        <Text style={[type.body, { color: color.ink2 }]}>
          When someone mentions a Solana token in your chats, Heads Up shows a card with facts about it: liquidity, pool
          age, who can mint more, how much the top holders own. Facts only, from CoinGecko. You decide what they mean.
        </Text>
      </View>

      <Card style={{ flexDirection: 'row', gap: space.m }}>
        <IconTile icon="lock" tone="positive" />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={type.headline}>Your messages stay on your phone</Text>
          <Text style={type.subhead}>
            Heads Up reads notifications on this phone, picks out token addresses and $TICKERS, and sends only those to
            look up facts. Message text is never stored, logged or sent anywhere.
          </Text>
          <Text style={type.footnote}>
            You can check this any time in Activity, which lists every request the app made.
          </Text>
        </View>
      </Card>

      <View style={{ gap: space.s }} accessible accessibilityLabel={`${doneCount} of 3 setup steps done`}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[type.label, { marginLeft: space.xs }]}>Set up</Text>
          <Text style={[type.label, { marginRight: space.xs }]}>{doneCount} of 3 done</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(doneCount / 3) * 100}%` }]} />
        </View>
      </View>

      <StepCard n={1} title="Notifications" done={done[0]}>
        <NotificationsStep state={state} />
      </StepCard>
      <StepCard n={2} title="Notification access" done={done[1]}>
        <AccessStep state={state} />
      </StepCard>
      <StepCard n={3} title="Chat apps" done={done[2]}>
        <AppsPicker state={state} />
      </StepCard>
      <StepCard n={4} title="Wallet" optional>
        <WalletStep optionalNote />
      </StepCard>
      <StepCard n={5} title="Try it" accent>
        <Text style={type.subhead}>
          Sends a sample message from “Alpha Calls (test)” that mentions a token. A card should follow in a few seconds.
        </Text>
        <TestNotificationButton state={state} />
      </StepCard>
    </Screen>
  )
}

function StepCard({
  n,
  title,
  done,
  optional,
  accent,
  children,
}: PropsWithChildren<{ n: number; title: string; done?: boolean; optional?: boolean; accent?: boolean }>) {
  return (
    <Card style={{ gap: space.l }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View
          style={[
            styles.badge,
            { backgroundColor: done ? color.positiveSoft : accent ? color.accentSoft : color.surfaceMuted },
          ]}
        >
          {done ? (
            <Icon name="check" size={18} color={color.positive} />
          ) : (
            <Text style={[type.callout, { color: accent ? color.accent : color.ink2, fontWeight: '700' }]}>{n}</Text>
          )}
        </View>
        <Text
          style={[type.title2, { flex: 1 }]}
          accessibilityRole="header"
          accessibilityLabel={`Step ${n}: ${title}${done ? ', done' : ''}`}
        >
          {title}
        </Text>
        {optional ? <Text style={type.label}>Optional</Text> : null}
      </View>
      {children}
    </Card>
  )
}

const styles = StyleSheet.create({
  brand: { gap: space.m, paddingTop: space.l },
  mark: {
    alignItems: 'center',
    backgroundColor: color.accent,
    borderRadius: 22,
    height: 64,
    justifyContent: 'center',
    marginBottom: space.xs,
    width: 64,
  },
  track: { backgroundColor: color.surfaceMuted, borderRadius: radius.full, height: 6, overflow: 'hidden' },
  fill: { backgroundColor: color.positive, borderRadius: radius.full, height: 6 },
  badge: { alignItems: 'center', borderRadius: radius.full, height: 32, justifyContent: 'center', width: 32 },
})
