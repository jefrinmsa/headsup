// Onboarding (FR-A1): what Heads Up does, the privacy promise, then each setup step with live status.
// Every step can be skipped; Home keeps showing what is still missing.
import { router } from 'expo-router'
import React from 'react'
import { ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AccessStep, AppsPicker, NotificationsStep, TestNotificationButton, WalletStep } from '@/components/setup-steps'
import { Btn, Section, ui } from '@/components/ui'
import { activeSources, useListenerState } from '@/hooks/use-listener-state'
import { setOnboarded } from '@/lib/storage'

export default function OnboardingScreen() {
  const state = useListenerState(1)
  const s = state.status
  const ready = !!s && s.notificationsAllowed && s.listenerEnabled
  const sources = activeSources(state.apps)

  async function finish() {
    await setOnboarded(true)
    router.replace('/')
  }

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={ui.scroll} testID="onboarding">
        <Text style={ui.h1} accessibilityRole="header">
          Heads Up
        </Text>
        <Text style={ui.body}>
          When someone mentions a Solana token in your chats, Heads Up shows a card with facts about it: liquidity, pool
          age, who can mint more, how much the top holders own. Facts only, from CoinGecko. You decide what they mean.
        </Text>

        <Section title="Your messages stay on your phone">
          <Text style={ui.body}>
            Heads Up reads notifications on this phone, picks out token addresses and $TICKERS, and sends only those to
            look up facts. Message text is never stored, logged or sent anywhere.
          </Text>
          <Text style={ui.muted}>You can check this any time in Activity, which lists every request the app made.</Text>
        </Section>

        <Section title="1. Allow notifications">
          <NotificationsStep state={state} />
        </Section>

        <Section title="2. Turn on notification access">
          <AccessStep state={state} />
        </Section>

        <Section title="3. Choose chat apps">
          <AppsPicker state={state} />
        </Section>

        <Section title="4. Connect a wallet (optional)">
          <WalletStep optionalNote />
        </Section>

        <Section title="5. Try it">
          <Text style={ui.muted}>
            Sends a sample message from “Alpha Calls (test)” that mentions a token. A card should follow in a few
            seconds.
          </Text>
          <TestNotificationButton state={state} />
        </Section>

        <View style={{ gap: 6 }}>
          <Btn
            testID="onboarding-done"
            title={ready ? 'Done' : 'Skip for now'}
            onPress={() => finish().catch(() => undefined)}
          />
          {!ready ? (
            <Text style={ui.muted}>
              Without notifications and notification access, cards can&apos;t appear. Home shows what is missing.
            </Text>
          ) : sources.length === 0 ? (
            <Text style={ui.muted}>No chat apps are switched on yet: only test messages will produce cards.</Text>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}
