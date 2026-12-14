// FR-A5 Watch sheet: explains what will happen, connects the wallet if needed, runs the sponsored devnet
// memo, then shows the explorer link. Opened from the card's Watch button or a notification's Watch action.
import { useState } from 'react'
import { Linking, Platform, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, Callout, Code, Group, haptic, IconTile, Row, Sheet, type Step, StepTracker } from '@/components/ui'
import { color, space, type } from '@/constants/theme'
import { AppConfig } from '@/constants/app-config'
import { addToWatchlist } from '@/lib/storage'
import { watchBaseline } from '@/lib/watch-alerts'
import {
  explorerTxUrl,
  walletErrorCode,
  WATCH_MESSAGES,
  watchMemo,
  watchToken,
  WatchError,
  type WatchResult,
  type WatchStep,
} from '@/lib/watch'
import type { CardFacts } from '@/lib/worker'
import { HeadsUpListener } from '@/modules/headsup-listener'
import { ellipsify } from '@/utils/ellipsify'
import { dateTime } from '@/utils/time'

const STEP_TEXT: Record<WatchStep | 'connecting', string> = {
  connecting: 'Connect in your wallet…',
  preparing: 'Preparing the note…',
  signing: 'Approve in your wallet…',
  sending: 'Sending to Solana devnet…',
  confirming: 'Waiting for devnet to confirm…',
}
const ORDER: (WatchStep | 'connecting')[] = ['connecting', 'preparing', 'signing', 'sending', 'confirming']

type Phase =
  | { kind: 'idle' }
  | { kind: 'running'; step: WatchStep | 'connecting'; connected: boolean }
  | { kind: 'done'; result: WatchResult; at: number }
  | { kind: 'failed'; message: string; uncertain?: boolean; signature?: string }

export function WatchSheet({
  visible,
  onClose,
  mint,
  symbol,
  name,
  facts,
  onWatched,
}: {
  visible: boolean
  onClose: () => void
  mint: string
  symbol: string | null
  name: string | null
  /** The card's facts now: the baseline the background check compares with (FR-A13). */
  facts: CardFacts | null
  onWatched?: () => void
}) {
  const { account, connect, signTransaction } = useSeekerWallet()
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const label = symbol ? `$${symbol}` : ellipsify(mint, 4)
  const running = phase.kind === 'running'

  async function run() {
    const needConnect = !account
    try {
      let wallet = account?.address as string | undefined
      if (!wallet) {
        setPhase({ kind: 'running', step: 'connecting', connected: false })
        try {
          wallet = (await connect()).address
        } catch (e) {
          const code = walletErrorCode(e)
          throw new WatchError(code, WATCH_MESSAGES[code])
        }
      }
      const result = await watchToken(
        mint,
        wallet,
        {
          workerUrl: AppConfig.workerUrl,
          fetch: (url, init) => fetch(url, init),
          sign: signTransaction,
          log: (m, p, q, s) => {
            if (Platform.OS === 'android') HeadsUpListener.logRequest(m, p, q, s).catch(() => undefined)
          },
        },
        (step) => setPhase({ kind: 'running', step, connected: needConnect }),
      )
      const at = Date.now()
      await addToWatchlist({ mint, symbol, name, signature: result.signature, status: result.status, at })
      // FR-A13: alerts compare later checks with the facts the user saw when watching. Not fatal: the
      // watch is recorded on devnet either way, and Home syncs the list into the background check.
      if (Platform.OS === 'android') {
        await HeadsUpListener.setWatch({ mint, symbol, at, base: facts ? watchBaseline(facts) : null }).catch(
          () => undefined,
        )
      }
      haptic('success')
      setPhase({ kind: 'done', result, at })
      onWatched?.()
    } catch (e) {
      // Debug builds only: the error's code/name (never transaction bytes or addresses), so 'unexpected' can be traced.
      if (__DEV__) console.warn('watch failed', (e as { code?: string })?.code ?? (e as Error)?.message)
      haptic('warning')
      setPhase({
        kind: 'failed',
        message: e instanceof WatchError ? e.message : WATCH_MESSAGES.unexpected,
        uncertain: e instanceof WatchError && e.code === 'unconfirmed',
        signature: e instanceof WatchError ? e.signature : undefined,
      })
    }
  }

  function close() {
    if (running) return
    setPhase({ kind: 'idle' })
    onClose()
  }

  const steps: Step[] =
    phase.kind === 'running'
      ? ORDER.filter((s) => s !== 'connecting' || phase.connected || phase.step === 'connecting').map((s) => {
          const at = ORDER.indexOf(phase.step)
          const i = ORDER.indexOf(s)
          return { label: STEP_TEXT[s].replace('…', ''), state: i < at ? 'done' : i === at ? 'current' : 'todo' }
        })
      : []

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={phase.kind === 'done' ? `Watching ${label}` : `Watch ${label}`}
      icon={phase.kind === 'done' ? 'bookmark_added' : 'bookmark'}
      iconTone={phase.kind === 'done' ? 'positive' : 'accent'}
      testID="watch-sheet"
      dismissable={!running}
    >
      {phase.kind === 'done' ? (
        <View style={{ gap: space.l }} testID="watch-done">
          <View style={{ alignItems: 'center', gap: space.m, paddingVertical: space.s }}>
            <IconTile icon="check_circle" tone="positive" size={72} />
            <Text
              style={[type.title2, { color: color.positive, textAlign: 'center' }]}
              accessibilityLiveRegion="polite"
            >
              {phase.result.status === 'confirmed'
                ? 'Watching. Devnet confirmed the note.'
                : 'Watching. The note was sent; devnet has not confirmed it yet.'}
            </Text>
            <Text style={[type.subhead, { textAlign: 'center' }]}>It is on your Home screen under “Watching”.</Text>
          </View>
          <Group label="Receipt" testID="watch-receipt">
            <Row icon="schedule" title="Watched" value={dateTime(phase.at)} />
            <Row icon="receipt_long" title="Devnet note" value={ellipsify(phase.result.signature, 6)} />
            <Row
              icon={phase.result.status === 'confirmed' ? 'check_circle' : 'pending'}
              iconTone={phase.result.status === 'confirmed' ? 'positive' : undefined}
              title="Status"
              value={phase.result.status === 'confirmed' ? 'Confirmed' : 'Sent, not confirmed yet'}
            />
          </Group>
          <Group
            label="How alerts work"
            footer="The note is public: anyone can see that this wallet watched this token. It costs you nothing."
          >
            <Row
              icon="smartphone"
              iconTone="accent"
              title="Alerts come from this phone"
              subtitle="Checks run about hourly, up to 25 tokens at a time. Longer lists rotate. Cached facts can delay alerts."
            />
            <Row
              icon="public"
              iconTone="accent"
              title="The devnet note is only a record"
              subtitle="It shows you watched this token. It doesn't run the alerts, and deleting the app stops them"
            />
          </Group>
          <Code>{watchMemo(mint)}</Code>
          <Button
            kind="tonal"
            icon="open_in_new"
            title="View on Solana Explorer (devnet)"
            testID="watch-explorer"
            onPress={() => Linking.openURL(explorerTxUrl(phase.result.signature))}
          />
          <Button title="Done" testID="watch-close" onPress={close} />
        </View>
      ) : (
        <View style={{ gap: space.l }}>
          <Text style={type.body}>
            Adds {label} to your watch list and saves a public note on Solana devnet (a test network, no real money):
          </Text>
          <Code>{watchMemo(mint)}</Code>
          <Group>
            <Row icon="account_balance_wallet" iconTone="accent" title="Your wallet signs the note" />
            <Row icon="payments" iconTone="accent" title="Heads Up pays the devnet fee, so you need no SOL" />
            <Row icon="lock" iconTone="accent" title="Nothing else is signed and no funds move" />
            <Row
              icon="notifications_active"
              iconTone="accent"
              title="Your phone checks periodically for big changes"
              subtitle="Liquidity, issuer powers, top holders or price"
            />
          </Group>
          {phase.kind === 'running' ? (
            <View testID="watch-step" style={{ paddingVertical: space.xs }}>
              <StepTracker steps={steps} />
            </View>
          ) : null}
          {phase.kind === 'failed' ? (
            <View testID="watch-error">
              <Callout tone="attention" live="assertive">
                {phase.message}
              </Callout>
            </View>
          ) : null}
          {phase.kind === 'failed' && phase.uncertain ? (
            phase.signature ? (
              <Button
                title="Check on Solana Explorer (devnet)"
                kind="tonal"
                onPress={() => Linking.openURL(explorerTxUrl(phase.signature!))}
              />
            ) : null
          ) : (
            <Button
              testID="watch-confirm"
              busy={running}
              icon={running ? undefined : phase.kind === 'failed' ? 'refresh' : 'account_balance_wallet'}
              title={phase.kind === 'failed' ? 'Try again' : account ? 'Sign with wallet' : 'Connect wallet and sign'}
              onPress={() => run()}
            />
          )}
          <Button
            kind="plain"
            title={phase.kind === 'failed' && phase.uncertain ? 'Close' : 'Cancel'}
            disabled={running}
            testID="watch-cancel"
            onPress={close}
          />
        </View>
      )}
    </Sheet>
  )
}
