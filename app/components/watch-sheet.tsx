// FR-A5 Watch sheet: explains what will happen, connects the wallet if needed, runs the sponsored devnet
// memo, then shows the explorer link. Opened from the card's Watch button or a notification's Watch action.
import { useState } from 'react'
import { Linking, Modal, Platform, Pressable, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Btn, colors, ui } from '@/components/ui'
import { AppConfig } from '@/constants/app-config'
import { addToWatchlist } from '@/lib/storage'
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
import { HeadsUpListener } from '@/modules/headsup-listener'
import { ellipsify } from '@/utils/ellipsify'

const STEP_TEXT: Record<WatchStep, string> = {
  preparing: 'Preparing the note…',
  signing: 'Approve in your wallet…',
  sending: 'Sending to Solana devnet…',
  confirming: 'Waiting for devnet to confirm…',
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'running'; step: WatchStep | 'connecting' }
  | { kind: 'done'; result: WatchResult }
  | { kind: 'failed'; message: string }

export function WatchSheet({
  visible,
  onClose,
  mint,
  symbol,
  name,
  onWatched,
}: {
  visible: boolean
  onClose: () => void
  mint: string
  symbol: string | null
  name: string | null
  onWatched?: () => void
}) {
  const { account, connect, signTransaction } = useSeekerWallet()
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const label = symbol ? `$${symbol}` : ellipsify(mint, 4)
  const running = phase.kind === 'running'

  async function run() {
    try {
      let wallet = account?.address as string | undefined
      if (!wallet) {
        setPhase({ kind: 'running', step: 'connecting' })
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
        (step) => setPhase({ kind: 'running', step }),
      )
      await addToWatchlist({ mint, symbol, name, signature: result.signature, status: result.status, at: Date.now() })
      setPhase({ kind: 'done', result })
      onWatched?.()
    } catch (e) {
      // Debug builds only: the error's code/name (never transaction bytes or addresses), so 'unexpected' can be traced.
      if (__DEV__) console.warn('watch failed', (e as { code?: string })?.code ?? (e as Error)?.message)
      setPhase({ kind: 'failed', message: e instanceof WatchError ? e.message : WATCH_MESSAGES.unexpected })
    }
  }

  function close() {
    if (running) return
    setPhase({ kind: 'idle' })
    onClose()
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={close} accessibilityLabel="Close" />
      <View
        style={[ui.section, { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, gap: 12, paddingBottom: 28 }]}
        testID="watch-sheet"
      >
        <Text style={ui.sectionTitle} accessibilityRole="header">
          Watch {label}
        </Text>

        {phase.kind === 'done' ? (
          <View style={{ gap: 10 }} testID="watch-done">
            <Text style={[ui.body, { color: colors.ok, fontWeight: '700' }]} accessibilityLiveRegion="polite">
              {phase.result.status === 'confirmed'
                ? 'Watching. Devnet confirmed the note.'
                : 'Watching. The note was sent; devnet has not confirmed it yet.'}
            </Text>
            <Text style={ui.muted}>It is on your Home screen under “Watching”.</Text>
            <Text style={ui.mono} selectable>
              {watchMemo(mint)}
            </Text>
            <Btn
              kind="secondary"
              title="View on Solana Explorer (devnet)"
              testID="watch-explorer"
              onPress={() => Linking.openURL(explorerTxUrl(phase.result.signature))}
            />
            <Btn title="Done" testID="watch-close" onPress={close} />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={ui.body}>
              Adds {label} to your watch list and saves a public note on Solana devnet (a test network, no real money):
            </Text>
            <Text style={ui.mono} selectable>
              {watchMemo(mint)}
            </Text>
            <Text style={ui.muted}>
              Your wallet signs the note. Heads Up pays the devnet fee, so you need no SOL. Nothing else is signed and
              no funds move.
            </Text>
            {phase.kind === 'running' ? (
              <Text style={[ui.body, { fontWeight: '600' }]} testID="watch-step" accessibilityLiveRegion="polite">
                {phase.step === 'connecting' ? 'Connect in your wallet…' : STEP_TEXT[phase.step]}
              </Text>
            ) : null}
            {phase.kind === 'failed' ? (
              <Text style={[ui.body, { color: colors.warn }]} testID="watch-error" accessibilityLiveRegion="assertive">
                {phase.message}
              </Text>
            ) : null}
            <Btn
              testID="watch-confirm"
              busy={running}
              title={phase.kind === 'failed' ? 'Try again' : account ? 'Sign with wallet' : 'Connect wallet and sign'}
              onPress={() => run()}
            />
            <Btn kind="secondary" title="Cancel" disabled={running} testID="watch-cancel" onPress={close} />
          </View>
        )}
      </View>
    </Modal>
  )
}
