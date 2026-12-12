// FR-A10 Exit: quote → review → wallet signs → Jupiter executes → explorer link. Mainnet only.
// The swap logic is unchanged from P6; this file only presents it.
import { useRef, useState } from 'react'
import { Linking, Text, TextInput, View } from 'react-native'
import { Button, Callout, Group, haptic, Row, Sheet } from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { color, radius, space, type } from '@/constants/theme'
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
  const [succeeded, setSucceeded] = useState(false)
  const [signature, setSignature] = useState<string | null>(null)
  const [uncertain, setUncertain] = useState(false)
  const running = useRef(false)
  const amount = held ? rawAmount(input, held.decimals, held.amount_raw) : null
  const mainnet = chain === 'solana:mainnet'
  const symbol = card.symbol ?? 'tokens'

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
      setSucceeded(true)
      haptic('success')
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
    <Sheet
      visible
      onClose={() => {
        if (!running.current) close()
      }}
      dismissable={!busy}
      title="Exit to USDC"
      icon="swap_horiz"
      testID="exit-sheet"
    >
      {!mainnet ? (
        <Callout icon="public" title="Needs Solana Mainnet">
          Exit requires Solana Mainnet. Switch networks in Settings to continue.
        </Callout>
      ) : null}
      {mainnet && !held ? (
        <Callout icon="account_balance_wallet" title="No holdings to check">
          Connect a wallet and enable holdings in Settings to check how much you can sell.
        </Callout>
      ) : null}
      {mainnet && held && !quote ? (
        <View style={{ gap: space.m }}>
          <Text style={type.subhead}>
            Available from the latest holdings lookup: {decimalAmount(held.amount_raw, held.decimals)} {symbol}
          </Text>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: color.surface,
              borderRadius: radius.control,
              flexDirection: 'row',
              paddingHorizontal: space.l,
            }}
          >
            <TextInput
              accessibilityLabel="Amount to sell"
              editable={!busy}
              keyboardType="decimal-pad"
              value={input}
              onChangeText={setInput}
              placeholder="0"
              placeholderTextColor={color.ink3}
              style={[type.number, { flex: 1, minHeight: 56 }]}
              testID="exit-amount"
            />
            <Text style={[type.callout, { color: color.ink2 }]}>{symbol}</Text>
          </View>
          <Button
            kind="tonal"
            compact
            title="Use full balance"
            disabled={busy}
            onPress={() => setInput(decimalAmount(held.amount_raw, held.decimals))}
          />
          <Button title="Get Jupiter quote" testID="exit-quote" busy={busy} disabled={!amount} onPress={getQuote} />
        </View>
      ) : null}
      {quote ? (
        <View style={{ gap: space.l }}>
          <Group label="Review">
            <Row title="You sell" value={`${decimalAmount(quote.inAmount, held?.decimals ?? 0)} ${symbol}`} />
            <Row title="Estimated output" value={`${decimalAmount(quote.outAmount, 6)} USDC`} />
            <Row title="Minimum output" value={`${decimalAmount(quote.minimumOutAmount, 6)} USDC`} />
            <Row
              title="Price impact"
              value={quote.priceImpact === null ? 'Unavailable' : `${quote.priceImpact.toFixed(2)}%`}
            />
            {quote.feeBps !== null ? <Row title="Swap fee rate" value={`${quote.feeBps / 100}%`} /> : null}
            <Row
              title="Network and account costs (your wallet)"
              value={`${decimalAmount(String(quote.solFeeLamports), 9)} SOL`}
            />
          </Group>
          <Text style={type.footnote}>On Solana Mainnet. Your wallet shows the transaction before you approve it.</Text>
          {!signature && !uncertain && mainnet ? (
            <>
              <Button
                title="Sign and submit swap"
                icon="account_balance_wallet"
                testID="exit-sign"
                busy={busy}
                disabled={account?.address !== quote.taker}
                onPress={signAndSubmit}
              />
              <Button kind="plain" title="Change amount" disabled={busy} onPress={() => setQuote(null)} />
            </>
          ) : null}
        </View>
      ) : null}
      {message ? (
        <Callout tone={succeeded ? 'positive' : 'attention'} live="polite">
          {message}
        </Callout>
      ) : null}
      {signature ? (
        <Button
          kind="tonal"
          icon="open_in_new"
          title="View on Solana Explorer"
          onPress={() => Linking.openURL(`https://explorer.solana.com/tx/${signature}`)}
        />
      ) : null}
      <Button kind="plain" title="Close" disabled={busy} onPress={close} />
    </Sheet>
  )
}
