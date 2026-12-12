// The setup pieces shared by onboarding, Home (fix-its) and Settings. Each shows live state and the
// one action that changes it. Plain words only: say what is off, what that means, and how to fix it.
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Image, PermissionsAndroid, Platform, Pressable, Switch, Text, useWindowDimensions, View } from 'react-native'
import { Icon } from '@/components/icon'
import { Button, Callout, haptic, Row, StatusRow } from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { color, radius, space, type } from '@/constants/theme'
import { type ListenerState } from '@/hooks/use-listener-state'
import { walletErrorCode, WATCH_MESSAGES } from '@/lib/watch'
import { type ChatApp, HeadsUpListener } from '@/modules/headsup-listener'
import { ellipsify } from '@/utils/ellipsify'
import { useSkrName, walletLabel } from '@/lib/skr-name'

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
      state={!s ? 'checking' : s.notificationsAllowed ? 'ok' : 'todo'}
      icon={s && !s.notificationsAllowed ? 'notifications_off' : undefined}
      text={s?.notificationsAllowed ? 'Notifications allowed' : 'Notifications are off'}
      detail={
        s && !s.notificationsAllowed
          ? "Cards arrive as notifications, so they can't be shown until you allow them."
          : undefined
      }
    >
      {s && !s.notificationsAllowed ? (
        <Button
          testID="allow-notifications"
          title="Allow notifications"
          icon="notifications_active"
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
      state={!s ? 'checking' : s.listenerEnabled ? 'ok' : 'todo'}
      text={s?.listenerEnabled ? 'Notification access on' : 'Notification access is off'}
      detail={
        s && !s.listenerEnabled
          ? 'Heads Up needs to read notifications from your chat apps to spot token addresses and $TICKERS. Turn on "Heads Up" on the next screen.'
          : undefined
      }
    >
      {s && !s.listenerEnabled ? (
        <>
          <Callout tone="positive" icon="lock" title="Before you switch it on" testID="access-privacy">
            Android will warn that Heads Up can read all your notifications, including messages. Heads Up only reads the
            chat apps you pick, looks for token addresses and $TICKERS, and drops the text straight away. Only the token
            is looked up online. Message text is never stored or sent.
          </Callout>
          <Button
            testID="open-access"
            title="Turn on notification access"
            icon="visibility"
            onPress={() => HeadsUpListener.openNotificationAccessSettings()}
          />
          <Pressable
            onPress={() => setGuide((g) => !g)}
            accessibilityRole="button"
            accessibilityState={{ expanded: guide }}
            testID="restricted-guide-toggle"
            android_ripple={{ color: color.ripple }}
            style={{
              alignItems: 'center',
              borderRadius: radius.control,
              flexDirection: 'row',
              gap: space.s,
              minHeight: 48,
              paddingHorizontal: space.xs,
            }}
          >
            <Icon name="help" size={20} color={color.accent} />
            <Text style={[type.callout, { color: color.accent, flex: 1, fontWeight: '600' }]}>
              Android says “App was denied access” or “Restricted setting”?
            </Text>
            <Icon name={guide ? 'expand_less' : 'expand_more'} size={22} color={color.accent} />
          </Pressable>
          {guide ? <RestrictedSettingsGuide /> : null}
        </>
      ) : null}
    </StatusRow>
  )
}

function GuideStep({ n, children }: { n: number; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.m }}>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: color.accentSoft,
          borderRadius: radius.full,
          height: 26,
          justifyContent: 'center',
          width: 26,
        }}
      >
        <Text style={[type.caption, { color: color.accent, letterSpacing: 0 }]}>{n}</Text>
      </View>
      <Text style={[type.subhead, { color: color.ink, flex: 1 }]}>{children}</Text>
    </View>
  )
}

/**
 * Android 13+ blocks notification access for apps installed from a downloaded APK until the user allows
 * "restricted settings" for that app. Steps and screenshot checked on Android 15 (API 35) on 11 Dec 2026 (CP4 4.2):
 * the switch says "Controlled by Restricted Setting" and tapping it shows "App was denied access".
 */
export function RestrictedSettingsGuide() {
  // Explicit size: width '100%' + aspectRatio overflowed the card on Android (seen in CP4 4.2).
  const w = Math.min(useWindowDimensions().width - 2 * 16 - 2 * 16, 420)
  return (
    <View
      style={{ backgroundColor: color.canvas, borderRadius: radius.control, gap: space.m, padding: space.l }}
      testID="restricted-guide"
    >
      <Text style={type.subhead}>
        Apps installed from a downloaded file need one extra step: Android shows the switch as “Controlled by Restricted
        Setting”. It is an Android rule, not an error.
      </Text>
      <GuideStep n={1}>Tap “Open app info” below.</GuideStep>
      <GuideStep n={2}>
        Tap ⋮ (top right), then “Allow restricted settings”, and confirm with your screen lock.
      </GuideStep>
      <GuideStep n={3}>Come back here, tap “Turn on notification access” below and switch it on.</GuideStep>
      <Image
        source={require('@/assets/images/restricted-settings.png')}
        style={{ alignSelf: 'center', borderRadius: radius.chip, height: (w * 500) / 540, width: w }}
        resizeMode="contain"
        accessibilityLabel="Screenshot: Heads Up's App info screen with the ⋮ menu open, showing Allow restricted settings."
      />
      <Button
        kind="tonal"
        title="Open app info"
        icon="open_in_new"
        onPress={() => HeadsUpListener.openAppDetailsSettings()}
      />
      {/* Repeated here: after App info, the user lands back on this guide with the first button scrolled away (CP4 4.1). */}
      <Button
        testID="open-access-after-guide"
        title="Turn on notification access"
        icon="visibility"
        onPress={() => HeadsUpListener.openNotificationAccessSettings()}
      />
    </View>
  )
}

export function AppsPicker({ state, flat }: { state: ListenerState; flat?: boolean }) {
  const installed = state.apps.filter((a) => a.installed)
  const missing = state.apps.filter((a) => !a.installed)
  const enabled = installed.filter((a) => a.enabled)

  async function toggle(app: ChatApp, on: boolean) {
    haptic('tap')
    const current = state.apps.filter((a) => a.enabled).map((a) => a.packageName)
    const next = on ? [...current, app.packageName] : current.filter((p) => p !== app.packageName)
    await HeadsUpListener.setAllowlist(next)
    await state.refresh()
  }

  return (
    <View style={{ gap: space.s }} testID="apps-picker">
      {flat ? null : (
        <StatusRow
          state={!state.status ? 'checking' : enabled.length > 0 ? 'ok' : 'todo'}
          icon={enabled.length > 0 ? undefined : 'chat'}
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
      )}
      <View style={{ marginHorizontal: flat ? 0 : -space.l }}>
        {installed.map((a) => (
          <Row
            key={a.packageName}
            title={a.label}
            subtitle={a.enabled ? 'Reading notifications' : 'Ignored'}
            leading={<AppMonogram label={a.label} />}
            label={`${a.label}. ${a.enabled ? 'Reading notifications' : 'Ignored'}`}
            trailing={
              <Switch
                value={a.enabled}
                onValueChange={(v) => toggle(a, v).catch(() => undefined)}
                accessibilityLabel={`Read ${a.label}`}
                testID={`app-${a.packageName}`}
                trackColor={{ false: color.surfaceMuted, true: color.accent }}
                thumbColor={color.surface}
              />
            }
          />
        ))}
      </View>
      {missing.length > 0 ? (
        <Text style={[type.footnote, flat && { paddingHorizontal: space.l, paddingBottom: space.m }]}>
          Also supported when installed: {unique(missing.map((a) => a.label)).join(', ')}
        </Text>
      ) : null}
    </View>
  )
}

function AppMonogram({ label }: { label: string }) {
  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: color.surfaceMuted,
        borderRadius: radius.chip,
        height: 36,
        justifyContent: 'center',
        width: 36,
      }}
    >
      <Text style={[type.callout, { color: color.ink2, fontWeight: '700' }]}>{label.slice(0, 1).toUpperCase()}</Text>
    </View>
  )
}

const unique = (xs: string[]) => [...new Set(xs)]

/** FR-A3: posts a sample chat message with the WIF address, so the whole flow can be seen without a chat app. */
export function TestNotificationButton({
  state,
  kind = 'filled',
}: {
  state: ListenerState
  kind?: 'filled' | 'tonal'
}) {
  const [msg, setMsg] = useState<{ text: string; tone: 'neutral' | 'positive' | 'attention' } | null>(null)
  const [ready, setReady] = useState(false)
  const sentAt = useRef(0)

  useEffect(() => {
    if (Platform.OS !== 'android') return
    const sub = HeadsUpListener.onCard((c) => {
      if (c.token !== TEST_MINT || Date.now() - sentAt.current > 60_000) return
      setReady(true)
      haptic('success')
      setMsg({
        tone: 'positive',
        text: c.notified
          ? `Card ready in ${(c.cardLatencyMs / 1000).toFixed(1)} s. Check your notifications, or open it here.`
          : 'Card ready. Notifications are off, so open it here.',
      })
    })
    return () => sub.remove()
  }, [])

  async function send() {
    const s = state.status ?? (await HeadsUpListener.getStatus())
    setReady(false)
    if (!s.notificationsAllowed)
      return setMsg({
        tone: 'attention',
        text: 'Allow notifications first: the test message and the card are both notifications.',
      })
    if (!s.listenerEnabled)
      return setMsg({
        tone: 'attention',
        text: 'Turn on notification access first, so Heads Up can read the test message.',
      })
    sentAt.current = Date.now()
    const posted = await HeadsUpListener.postTestNotification()
    setMsg(
      posted
        ? {
            tone: 'neutral',
            text: 'Test message sent from “Alpha Calls (test)”. A card should follow in a few seconds.',
          }
        : { tone: 'attention', text: 'Notifications are off, so nothing was sent.' },
    )
  }

  return (
    <View style={{ gap: space.m }}>
      <Button
        testID="send-test"
        kind={kind}
        icon="send"
        title="Send test notification"
        onPress={() => send().catch(() => setMsg({ tone: 'attention', text: "Couldn't send the test message." }))}
        hint="Posts a sample chat message that mentions a token"
      />
      {msg ? (
        <View testID="test-status">
          <Callout tone={msg.tone} icon={msg.tone === 'neutral' ? 'schedule' : undefined} live="polite">
            {msg.text}
          </Callout>
        </View>
      ) : null}
      {ready ? (
        <Button
          kind="tonal"
          testID="open-test-card"
          title="Open card"
          icon="arrow_forward"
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
  const { data: skr } = useSkrName(account?.address?.toString())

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
      state={account ? 'ok' : 'info'}
      icon={account ? undefined : 'account_balance_wallet'}
      text={account ? `Wallet connected: ${walletLabel(ellipsify(account.address, 4), skr)}` : 'Wallet not connected'}
      detail={
        account
          ? 'Used only to sign Watch notes on Solana devnet. Heads Up never moves your funds.'
          : optionalNote
            ? 'Optional. Needed only for Watch, which saves a note on Solana devnet. You can connect later.'
            : 'Needed only for Watch.'
      }
    >
      {account ? (
        <Button
          kind="tonal"
          busy={busy}
          title="Disconnect"
          testID="wallet-disconnect"
          onPress={() => run(disconnect)}
        />
      ) : (
        <Button
          kind="tonal"
          busy={busy}
          icon="account_balance_wallet"
          title="Connect wallet"
          testID="wallet-connect"
          onPress={() => run(connect)}
        />
      )}
      {msg ? (
        <Callout tone="attention" live="polite">
          {msg}
        </Callout>
      ) : null}
    </StatusRow>
  )
}
