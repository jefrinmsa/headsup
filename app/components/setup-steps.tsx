// The setup pieces shared by onboarding, Home (fix-its) and Settings. Each shows live state and the
// one action that changes it. Plain words only: say what is off, what that means, and how to fix it.
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Image, PermissionsAndroid, Platform, Pressable, Switch, Text, useWindowDimensions, View } from 'react-native'
import { Btn, colors, StatusRow, ui } from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { type ListenerState } from '@/hooks/use-listener-state'
import { walletErrorCode, WATCH_MESSAGES } from '@/lib/watch'
import { type ChatApp, HeadsUpListener } from '@/modules/headsup-listener'
import { ellipsify } from '@/utils/ellipsify'

export const TEST_MINT = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'

/** FR-C6: Android 13+ asks at runtime; after two refusals only the app's Settings page can change it. */
export async function requestNotifications(): Promise<void> {
  if (Platform.OS !== 'android') return
  if (Platform.Version >= 33) {
    const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
    if (res === PermissionsAndroid.RESULTS.GRANTED) return
  }
  HeadsUpListener.openAppDetailsSettings()
}

export function NotificationsStep({ state }: { state: ListenerState }) {
  const s = state.status
  return (
    <StatusRow
      testID="notifications-status"
      ok={s ? s.notificationsAllowed : null}
      text={s?.notificationsAllowed ? 'Notifications allowed' : 'Notifications are off'}
      detail={
        s && !s.notificationsAllowed
          ? "Cards arrive as notifications, so they can't be shown until you allow them."
          : undefined
      }
    >
      {s && !s.notificationsAllowed ? (
        <Btn
          testID="allow-notifications"
          title="Allow notifications"
          onPress={() =>
            requestNotifications()
              .then(state.refresh)
              .catch(() => undefined)
          }
        />
      ) : null}
    </StatusRow>
  )
}

export function AccessStep({ state }: { state: ListenerState }) {
  const s = state.status
  const [guide, setGuide] = useState(false)
  return (
    <StatusRow
      testID="listener-status"
      ok={s ? s.listenerEnabled : null}
      text={s?.listenerEnabled ? 'Notification access on' : 'Notification access is off'}
      detail={
        s && !s.listenerEnabled
          ? 'Heads Up needs to read notifications from your chat apps to spot token addresses and $TICKERS. Turn on "Heads Up" on the next screen.'
          : undefined
      }
    >
      {s && !s.listenerEnabled ? (
        <View style={{ gap: 8 }}>
          <Btn
            testID="open-access"
            title="Turn on notification access"
            onPress={() => HeadsUpListener.openNotificationAccessSettings()}
          />
          <Pressable
            onPress={() => setGuide((g) => !g)}
            accessibilityRole="button"
            accessibilityState={{ expanded: guide }}
            testID="restricted-guide-toggle"
          >
            <Text style={ui.link}>
              {guide ? '▾' : '▸'} Android says “App was denied access” or “Restricted setting”?
            </Text>
          </Pressable>
          {guide ? <RestrictedSettingsGuide /> : null}
        </View>
      ) : null}
    </StatusRow>
  )
}

/**
 * Android 13+ blocks notification access for apps installed from a downloaded APK until the user allows
 * "restricted settings" for that app. Steps and screenshot checked on Android 15 (API 35) on 11 Dec 2026 (CP4 4.2):
 * the switch says "Controlled by Restricted Setting" and tapping it shows "App was denied access".
 */
export function RestrictedSettingsGuide() {
  // Explicit size: width '100%' + aspectRatio overflowed the card on Android (seen in CP4 4.2).
  const w = Math.min(useWindowDimensions().width - 2 * 16 - 2 * 15, 420)
  return (
    <View style={{ gap: 8 }} testID="restricted-guide">
      <Text style={ui.body}>
        Apps installed from a downloaded file need one extra step: Android shows the switch as “Controlled by Restricted
        Setting”. It is an Android rule, not an error.
      </Text>
      <Text style={ui.body}>1. Tap “Open app info” below.</Text>
      <Text style={ui.body}>
        2. Tap ⋮ (top right), then “Allow restricted settings”, and confirm with your screen lock.
      </Text>
      <Text style={ui.body}>3. Come back here, tap “Turn on notification access” below and switch it on.</Text>
      <Image
        source={require('@/assets/images/restricted-settings.png')}
        style={{ borderColor: colors.line, borderRadius: 8, borderWidth: 1, height: (w * 500) / 540, width: w }}
        resizeMode="contain"
        accessibilityLabel="Screenshot: Heads Up's App info screen with the ⋮ menu open, showing Allow restricted settings."
      />
      <Btn kind="secondary" title="Open app info" onPress={() => HeadsUpListener.openAppDetailsSettings()} />
      {/* Repeated here: after App info, the user lands back on this guide with the first button scrolled away (CP4 4.1). */}
      <Btn
        testID="open-access-after-guide"
        title="Turn on notification access"
        onPress={() => HeadsUpListener.openNotificationAccessSettings()}
      />
    </View>
  )
}

export function AppsPicker({ state }: { state: ListenerState }) {
  const installed = state.apps.filter((a) => a.installed)
  const missing = state.apps.filter((a) => !a.installed)
  const enabled = installed.filter((a) => a.enabled)

  async function toggle(app: ChatApp, on: boolean) {
    const current = state.apps.filter((a) => a.enabled).map((a) => a.packageName)
    const next = on ? [...current, app.packageName] : current.filter((p) => p !== app.packageName)
    await HeadsUpListener.setAllowlist(next)
    await state.refresh()
  }

  return (
    <View style={{ gap: 4 }} testID="apps-picker">
      <StatusRow
        ok={state.status ? enabled.length > 0 : null}
        text={
          enabled.length > 0
            ? `Reading ${enabled.length} app${enabled.length === 1 ? '' : 's'}`
            : installed.length > 0
              ? 'No chat apps selected'
              : 'No supported chat apps installed'
        }
        detail={
          installed.length === 0
            ? 'You can still try Heads Up with a test notification, or install Telegram, WhatsApp, Discord, Signal or Slack.'
            : 'Heads Up reads only the apps you switch on here. Everything else is ignored.'
        }
      />
      {installed.map((a) => (
        <View key={a.packageName} style={ui.row}>
          <Text style={ui.body}>{a.label}</Text>
          <Switch
            value={a.enabled}
            onValueChange={(v) => toggle(a, v).catch(() => undefined)}
            accessibilityLabel={`Read ${a.label}`}
            testID={`app-${a.packageName}`}
          />
        </View>
      ))}
      {missing.length > 0 ? (
        <Text style={ui.muted}>Also supported when installed: {unique(missing.map((a) => a.label)).join(', ')}</Text>
      ) : null}
    </View>
  )
}

const unique = (xs: string[]) => [...new Set(xs)]

/** FR-A3: posts a sample chat message with the WIF address, so the whole flow can be seen without a chat app. */
export function TestNotificationButton({
  state,
  kind = 'primary',
}: {
  state: ListenerState
  kind?: 'primary' | 'secondary'
}) {
  const [msg, setMsg] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const sentAt = useRef(0)

  useEffect(() => {
    if (Platform.OS !== 'android') return
    const sub = HeadsUpListener.onCard((c) => {
      if (c.token !== TEST_MINT || Date.now() - sentAt.current > 60_000) return
      setReady(true)
      setMsg(
        c.notified
          ? `Card ready in ${(c.cardLatencyMs / 1000).toFixed(1)} s. Check your notifications, or open it here.`
          : 'Card ready. Notifications are off, so open it here.',
      )
    })
    return () => sub.remove()
  }, [])

  async function send() {
    const s = state.status ?? (await HeadsUpListener.getStatus())
    setReady(false)
    if (!s.notificationsAllowed)
      return setMsg('Allow notifications first: the test message and the card are both notifications.')
    if (!s.listenerEnabled) return setMsg('Turn on notification access first, so Heads Up can read the test message.')
    sentAt.current = Date.now()
    const posted = await HeadsUpListener.postTestNotification()
    setMsg(
      posted
        ? 'Test message sent from “Alpha Calls (test)”. A card should follow in a few seconds.'
        : 'Notifications are off, so nothing was sent.',
    )
  }

  return (
    <View style={{ gap: 6 }}>
      <Btn
        testID="send-test"
        kind={kind}
        title="Send test notification"
        onPress={() => send().catch(() => setMsg("Couldn't send the test message."))}
        hint="Posts a sample chat message that mentions a token"
      />
      {msg ? (
        <Text style={ui.muted} testID="test-status" accessibilityLiveRegion="polite">
          {msg}
        </Text>
      ) : null}
      {ready ? (
        <Btn
          kind="secondary"
          testID="open-test-card"
          title="Open card"
          onPress={() => router.push({ pathname: '/card/[token]', params: { token: TEST_MINT } })}
        />
      ) : null}
    </View>
  )
}

export function WalletStep({ optionalNote }: { optionalNote?: boolean }) {
  const { account, connect, disconnect } = useSeekerWallet()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function run(fn: () => Promise<unknown>) {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg(WATCH_MESSAGES[walletErrorCode(e)].replace(' Nothing was sent.', ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <StatusRow
      testID="wallet-status"
      ok={account ? true : null}
      text={account ? `Wallet connected: ${ellipsify(account.address, 4)}` : 'Wallet not connected'}
      detail={
        account
          ? 'Used only to sign Watch notes on Solana devnet. Heads Up never moves your funds.'
          : optionalNote
            ? 'Optional. Needed only for Watch, which saves a note on Solana devnet. You can connect later.'
            : 'Needed only for Watch.'
      }
    >
      {account ? (
        <Btn
          kind="secondary"
          busy={busy}
          title="Disconnect"
          testID="wallet-disconnect"
          onPress={() => run(disconnect)}
        />
      ) : (
        <Btn kind="secondary" busy={busy} title="Connect wallet" testID="wallet-connect" onPress={() => run(connect)} />
      )}
      {msg ? (
        <Text style={[ui.muted, { color: colors.warn }]} accessibilityLiveRegion="polite">
          {msg}
        </Text>
      ) : null}
    </StatusRow>
  )
}
