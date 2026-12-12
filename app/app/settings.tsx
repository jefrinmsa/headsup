// Settings: chat apps (mute), permissions, wallet, Seeker check, network, holdings opt-in, privacy, about.
import Constants from 'expo-constants'
import { router } from 'expo-router'
import React from 'react'
import { Switch } from 'react-native'
import { Attribution } from '@/components/attribution'
import { useCardPreferences } from '@/components/card-preferences'
import { Icon } from '@/components/icon'
import { SeekerCheck } from '@/components/seeker-check'
import { AccessStep, AppsPicker, NotificationsStep, WalletStep } from '@/components/setup-steps'
import { Group, haptic, Pad, Row, Screen } from '@/components/ui'
import { color } from '@/constants/theme'
import { useNetwork } from '@/features/network/use-network'
import { useListenerState } from '@/hooks/use-listener-state'
import { setOnboarded } from '@/lib/storage'

export default function SettingsScreen() {
  const state = useListenerState(1)
  const { enabled, setEnabled } = useCardPreferences()
  const { chain, networks, setSelectedNetwork } = useNetwork()
  const choices = networks.filter((n) => n.id === 'solana:devnet' || n.id === 'solana:mainnet')

  return (
    <Screen testID="settings">
      <Group label="Chat apps" footer="Switch an app off to mute it: Heads Up stops reading its notifications.">
        <AppsPicker state={state} flat />
      </Group>

      <Group label="Permissions">
        <Pad>
          <NotificationsStep state={state} />
        </Pad>
        <Pad>
          <AccessStep state={state} />
        </Pad>
      </Group>

      <Group label="Wallet">
        <Pad>
          <WalletStep />
        </Pad>
      </Group>

      <SeekerCheck />

      <Group label="Network" footer="Watch notes use Solana devnet. Exit needs Solana Mainnet.">
        {choices.map((n) => {
          const selected = n.id === chain
          return (
            <Row
              key={n.id}
              title={n.id === 'solana:mainnet' ? 'Solana Mainnet' : 'Solana devnet'}
              subtitle={
                n.id === 'solana:mainnet' ? 'Real funds: needed for Exit' : 'Test network: Watch, no real money'
              }
              icon="public"
              iconTone={selected ? 'accent' : 'neutral'}
              label={`${n.id === 'solana:mainnet' ? 'Solana Mainnet' : 'Solana devnet'}${selected ? ', selected' : ''}`}
              trailing={selected ? <Icon name="check" size={22} color={color.accent} /> : null}
              onPress={
                selected
                  ? undefined
                  : () => {
                      haptic('tap')
                      setSelectedNetwork(n)
                    }
              }
              hint={selected ? undefined : `Switch to ${n.label}`}
            />
          )
        })}
      </Group>

      <Group
        label="Holdings on cards"
        footer="Shows mainnet holdings on cards. When enabled and connected, mint lookups share your public wallet address with the Heads Up server and CoinGecko. Off by default."
      >
        <Row
          title="Show what I hold"
          icon="account_balance_wallet"
          label={`Show what I hold on cards. ${enabled ? 'On' : 'Off'}`}
          trailing={
            <Switch
              value={enabled}
              onValueChange={(v) => {
                haptic('tap')
                void setEnabled(v).catch(() => undefined)
              }}
              accessibilityLabel="Show what I hold on cards"
              testID="personalise"
              trackColor={{ false: color.surfaceMuted, true: color.accent }}
              thumbColor={color.surface}
            />
          }
        />
      </Group>

      <Group
        label="Privacy"
        footer="Message text never leaves your phone. Only token addresses and $TICKERS are looked up."
      >
        <Row
          title="Privacy policy"
          icon="privacy_tip"
          chevron
          testID="nav-privacy"
          onPress={() => router.push('/privacy')}
        />
        <Row
          title="Activity: what was recorded and sent"
          icon="receipt_long"
          chevron
          onPress={() => router.push('/activity')}
        />
      </Group>

      <Group label="About">
        <Row title="Heads Up" icon="visibility" value={Constants.expoConfig?.version ?? ''} />
        <Row
          title="Show setup again"
          icon="refresh"
          chevron
          onPress={() =>
            setOnboarded(false)
              .then(() => router.replace('/onboarding'))
              .catch(() => undefined)
          }
        />
        {state.status?.debugBuild ? (
          <Row
            title="Developer tools (debug build)"
            icon="tune"
            chevron
            testID="nav-dev"
            onPress={() => router.push('/dev')}
          />
        ) : null}
      </Group>
      <Attribution />
    </Screen>
  )
}
