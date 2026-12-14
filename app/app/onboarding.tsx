// Onboarding (FR-A1): what Heads Up does, the privacy promise, then each setup step with live status.
// Every step can be skipped; Home keeps showing what is still missing.
import { router } from 'expo-router'
import React, { type PropsWithChildren, useEffect, useRef } from 'react'
import { AccessibilityInfo, type ScrollViewInstance, StyleSheet, Text, View } from 'react-native'
import { Icon } from '@/components/icon'
import { AccessStep, AppsPicker, NotificationsStep, TestNotificationButton, WalletStep } from '@/components/setup-steps'
import { Button, Card, IconTile, Screen } from '@/components/ui'
import { color, radius, space, type } from '@/constants/theme'
import { activeSources, useListenerState } from '@/hooks/use-listener-state'
import { nextStep, noChatApps, setupProgress } from '@/lib/setup-flow'
import { setOnboarded } from '@/lib/storage'

export default function OnboardingScreen() {
  const state = useListenerState(1)
  const s = state.status
  const sources = activeSources(state.apps)
  const done = [!!s?.notificationsAllowed, !!s?.listenerEnabled, sources.length > 0]
  const ready = !!s && s.notificationsAllowed && s.listenerEnabled
  const [notificationsDone, accessDone, appsDone] = done
  const known = !!s
  const noApps = noChatApps(state.apps)
  const progress = setupProgress({ notifications: notificationsDone, access: accessDone, apps: appsDone, noApps })

  // When a required step turns done, bring the next one into view. Otherwise its button sits below the fold,
  // behind the sticky footer, and the screen looks finished. The first status only sets the baseline, so the
  // intro stays in view on open. Chat apps are left out on purpose: the screen should not move while apps are ticked.
  const scrollRef = useRef<ScrollViewInstance>(null)
  const stepY = useRef<Record<number, number>>({})
  const before = useRef<[boolean, boolean] | null>(null)
  useEffect(() => {
    if (!known) return
    const prev = before.current
    before.current = [notificationsDone, accessDone]
    if (!prev || !((notificationsDone && !prev[0]) || (accessDone && !prev[1]))) return
    const next = nextStep({ notifications: notificationsDone, access: accessDone, apps: appsDone, noApps })
    // Wait for the finished step to collapse so the measured positions are current.
    const id = setTimeout(() => {
      const y = stepY.current[next]
      if (y === undefined) return
      AccessibilityInfo.isReduceMotionEnabled()
        .then((reduce) => scrollRef.current?.scrollTo({ y: Math.max(0, y - space.l), animated: !reduce }))
        .catch(() => undefined)
    }, 350)
    return () => clearTimeout(id)
  }, [known, notificationsDone, accessDone, appsDone, noApps])
  function recordStep(n: number, y: number) {
    stepY.current[n] = y
  }

  async function finish() {
    await setOnboarded(true)
    router.replace('/')
  }

  return (
    <Screen
      testID="onboarding"
      scrollRef={scrollRef}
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

      <View
        style={{ gap: space.s }}
        accessible
        accessibilityLabel={`${progress.done} of ${progress.total} setup steps done`}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[type.label, { marginLeft: space.xs }]}>Set up</Text>
          <Text style={[type.label, { marginRight: space.xs }]}>{`${progress.done} of ${progress.total} done`}</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(progress.done / progress.total) * 100}%` }]} />
        </View>
      </View>

      <StepCard n={1} onY={recordStep} title="Notifications" done={done[0]}>
        <NotificationsStep state={state} />
      </StepCard>
      <StepCard n={2} onY={recordStep} title="Notification access" done={done[1]}>
        <AccessStep state={state} />
      </StepCard>
      <StepCard n={3} onY={recordStep} title="Chat apps" done={done[2]} optional={noApps}>
        <AppsPicker state={state} />
      </StepCard>
      <StepCard n={4} onY={recordStep} title="Wallet" optional>
        <WalletStep optionalNote />
      </StepCard>
      <StepCard n={5} onY={recordStep} title="Try it" accent optional>
        <Text style={type.subhead}>
          Sends a sample message from “Alpha Calls (test)” that mentions a token. A card should follow in a few seconds.
          {ready ? ' No chat app or wallet needed.' : ' Works once steps 1 and 2 are done.'}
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
  onY,
  children,
}: PropsWithChildren<{
  n: number
  title: string
  done?: boolean
  optional?: boolean
  accent?: boolean
  onY?: (n: number, y: number) => void
}>) {
  return (
    <Card style={{ gap: space.l }} onLayout={(e) => onY?.(n, e.nativeEvent.layout.y)}>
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
