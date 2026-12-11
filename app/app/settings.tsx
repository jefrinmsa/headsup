// Settings (P4): chat apps, permissions, wallet, personalise switch (stored now, used from P6), privacy.
import Constants from 'expo-constants'
import { router, useFocusEffect } from 'expo-router'
import React, { useCallback, useState } from 'react'
import { ScrollView, Switch, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { AccessStep, AppsPicker, NotificationsStep, WalletStep } from '@/components/setup-steps'
import { Btn, Section, ui } from '@/components/ui'
import { useListenerState } from '@/hooks/use-listener-state'
import { getPersonalise, setOnboarded, setPersonalise } from '@/lib/storage'

export default function SettingsScreen() {
  const state = useListenerState(1)
  const [personalise, setP] = useState(false)

  useFocusEffect(
    useCallback(() => {
      getPersonalise()
        .then(setP)
        .catch(() => undefined)
    }, []),
  )

  return (
    <SafeAreaView style={ui.screen} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={ui.scroll} testID="settings">
        <Section title="Chat apps">
          <AppsPicker state={state} />
        </Section>

        <Section title="Permissions">
          <NotificationsStep state={state} />
          <AccessStep state={state} />
        </Section>

        <Section title="Wallet">
          <WalletStep />
        </Section>

        <Section title="Holdings on cards">
          <View style={ui.row}>
            <Text style={[ui.body, { flex: 1 }]}>Show what I hold</Text>
            <Switch
              value={personalise}
              onValueChange={(v) => {
                setP(v)
                setPersonalise(v).catch(() => undefined)
              }}
              accessibilityLabel="Show what I hold on cards"
              testID="personalise"
            />
          </View>
          <Text style={ui.muted}>
            Coming in a later version. When it arrives, cards will show your balance of the token, which means sending
            your wallet address with each lookup. Off by default.
          </Text>
        </Section>

        <Section title="Privacy">
          <Text style={ui.muted}>
            Message text never leaves your phone. Only token addresses and $TICKERS are looked up.
          </Text>
          <Btn kind="secondary" title="Privacy policy" testID="nav-privacy" onPress={() => router.push('/privacy')} />
          <Btn kind="secondary" title="Activity: what was recorded and sent" onPress={() => router.push('/activity')} />
        </Section>

        <Section title="About">
          <Text style={ui.muted}>Heads Up {Constants.expoConfig?.version ?? ''} · Watch notes use Solana devnet.</Text>
          <Btn
            kind="secondary"
            title="Show setup again"
            onPress={() =>
              setOnboarded(false)
                .then(() => router.replace('/onboarding'))
                .catch(() => undefined)
            }
          />
          {state.status?.debugBuild ? (
            <Btn
              kind="secondary"
              title="Developer tools (debug build)"
              testID="nav-dev"
              onPress={() => router.push('/dev')}
            />
          ) : null}
        </Section>
        <Attribution />
      </ScrollView>
    </SafeAreaView>
  )
}
