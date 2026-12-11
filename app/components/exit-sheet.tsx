import { useRef, useState } from 'react'
import { ActivityIndicator, Linking, Modal, ScrollView, Text, TextInput, View } from 'react-native'
import { Btn, ui } from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useNetwork } from '@/features/network/use-network'
import { decimalAmount, ExitError, type ExitQuote, quoteExit, rawAmount, submitExit } from '@/lib/exit'
import { requestWorker } from '@/lib/prototype-six-api'
import type { Card } from '@/lib/worker'

const errors: Record<string, string> = {
  no_route: 'No executable Jupiter route for this amount. Try a smaller amount or check the liquidity in Details.',
  expired_quote: 'This quote expired. Fetch a new quote and review it before signing.',
  invalid_signed_transaction:
    'The wallet did not return a signature for the reviewed quote. The swap was not submitted.',
  jupiter_busy: 'Jupiter is busy. Wait a moment before requesting a new quote.',
  swap_failed: 'Jupiter reported that the swap failed. Check the transaction if a link is available.',
  swap_status_unknown: 'The result is unknown. Check your wallet before attempting another swap.',
}

export function ExitSheet({ card, close, onSwapped }: { card: Card; close: () => void; onSwapped: () => void }) {
  const { chain } = useNetwork()
  const { account, connect, signTransaction } = useSeekerWallet()
  const held = card.held
  const [input, setInput] = useState('')
  const [quote, setQuote] = useState<ExitQuote | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [signature, setSignature] = useState<string | null>(null)
  const [uncertain, setUncertain] = useState(false)
  const running = useRef(false)
  const amount = held ? rawAmount(input, held.decimals, held.amount_raw) : null
  const mainnet = chain === 'solana:mainnet'

  async function getQuote() {
    if (!mainnet || !amount || running.current) return
    running.current = true
    setBusy(true)
    setMessage('')
    try {
      const wallet = account?.address ?? (await connect()).address
      setQuote(await quoteExit(requestWorker, card.token, wallet, amount))
    } catch (error) {
      setMessage(
        error instanceof ExitError
          ? (errors[error.code] ?? 'Could not get a Jupiter quote.')
          : 'Could not connect or fetch a quote.',
      )
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  async function signAndSubmit() {
    if (!quote || !mainnet || !account || quote.taker !== account.address || running.current) return
    running.current = true
    setBusy(true)
    setMessage('')
    let signed = false
    try {
      const result = await submitExit(requestWorker, quote, async (tx) => {
        const payload = await signTransaction(tx)
        signed = true
        return payload
      })
      setSignature(result.signature)
      setMessage(
        result.received ? `Received ${decimalAmount(result.received, 6)} USDC.` : 'Jupiter confirmed the swap.',
      )
      onSwapped()
    } catch (error) {
      const code = error instanceof ExitError ? error.code : signed ? 'swap_status_unknown' : 'signing_failed'
      if (error instanceof ExitError && error.signature) setSignature(error.signature)
      if (signed && code !== 'swap_failed' && code !== 'invalid_signed_transaction') setUncertain(true)
      setMessage(errors[code] ?? 'The wallet did not sign. No swap was submitted.')
      if (!signed || code === 'swap_failed' || code === 'invalid_signed_transaction') setQuote(null)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <Modal
      animationType="slide"
      onRequestClose={() => {
        if (!running.current) close()
      }}
    >
      <ScrollView contentContainerStyle={ui.scroll} testID="exit-sheet">
        <Text style={ui.h1}>Exit to USDC</Text>
        {!mainnet ? (
          <Text style={ui.body}>Exit requires Solana Mainnet. Switch networks in Settings to continue.</Text>
        ) : null}
        {mainnet && !held ? (
          <Text style={ui.body}>Connect a wallet and enable holdings in Settings to check how much you can sell.</Text>
        ) : null}
        {mainnet && held && !quote ? (
          <View style={{ gap: 8 }}>
            <Text style={ui.body}>
              Available from the latest holdings lookup: {decimalAmount(held.amount_raw, held.decimals)}{' '}
              {card.symbol ?? 'tokens'}
            </Text>
            <TextInput
              accessibilityLabel="Amount to sell"
              editable={!busy}
              keyboardType="decimal-pad"
              value={input}
              onChangeText={setInput}
              placeholder="Enter amount"
              style={{ padding: 12, borderWidth: 1, borderColor: '#888' }}
              testID="exit-amount"
            />
            <Btn
              kind="secondary"
              title="Use full balance"
              disabled={busy}
              onPress={() => setInput(decimalAmount(held.amount_raw, held.decimals))}
            />
            <Btn title="Get Jupiter quote" testID="exit-quote" disabled={busy || !amount} onPress={getQuote} />
          </View>
        ) : null}
        {quote ? (
          <View style={{ gap: 8 }}>
            <Text style={ui.body}>
              Selling {decimalAmount(quote.inAmount, held?.decimals ?? 0)} {card.symbol ?? 'tokens'} on Solana Mainnet
            </Text>
            <Text style={ui.body}>Estimated output: {decimalAmount(quote.outAmount, 6)} USDC</Text>
            <Text style={ui.body}>Minimum output: {decimalAmount(quote.minimumOutAmount, 6)} USDC</Text>
            <Text style={ui.body}>
              Price impact: {quote.priceImpact === null ? 'Unavailable' : `${quote.priceImpact.toFixed(2)}%`}
            </Text>
            {quote.feeBps !== null ? <Text style={ui.body}>Swap fee rate: {quote.feeBps / 100}%</Text> : null}
            <Text style={ui.body}>
              Estimated network and account costs paid by your wallet: {decimalAmount(String(quote.solFeeLamports), 9)}{' '}
              SOL
            </Text>
            {!signature && !uncertain && mainnet ? (
              <>
                <Btn
                  title="Sign and submit swap"
                  testID="exit-sign"
                  disabled={busy || account?.address !== quote.taker}
                  onPress={signAndSubmit}
                />
                <Btn kind="secondary" title="Change amount" disabled={busy} onPress={() => setQuote(null)} />
              </>
            ) : null}
          </View>
        ) : null}
        {busy ? <ActivityIndicator /> : null}
        {message ? (
          <Text style={ui.body} accessibilityLiveRegion="polite">
            {message}
          </Text>
        ) : null}
        {signature ? (
          <Btn
            kind="secondary"
            title="View on Solana Explorer"
            onPress={() => Linking.openURL(`https://explorer.solana.com/tx/${signature}`)}
          />
        ) : null}
        <Btn kind="secondary" title="Close" disabled={busy} onPress={close} />
      </ScrollView>
    </Modal>
  )
}
