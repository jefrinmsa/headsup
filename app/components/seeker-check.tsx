// Settings → Seeker (ADR-011): verify that the wallet holds a Seeker Genesis Token for a higher Watch allowance.
// The wallet signs a sign-in message (no transaction, no funds); the Heads Up server checks the signature and
// the token on Solana Mainnet and decides the allowance. This screen only shows the answer.
import React, { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'
import { HeadsUpListener } from '@/modules/headsup-listener'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, Callout, Group, haptic, Pad, Row } from '@/components/ui'
import { AppConfig } from '@/constants/app-config'
import {
  checkSeeker,
  currentStatus,
  seekerSummary,
  SEEKER_MESSAGES,
  SeekerError,
  type SeekerErrorCode,
  type SeekerStatus,
} from '@/lib/seeker'
import { getSeekerStatus, setSeekerStatus } from '@/lib/storage'

export function SeekerCheck() {
  const { account, signIn } = useSeekerWallet()
  const wallet = account?.address?.toString()
  const [stored, setStored] = useState<SeekerStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<SeekerErrorCode | null>(null)

  useEffect(() => {
    void getSeekerStatus()
      .then(setStored)
      .catch(() => undefined)
  }, [])

  const verify = useCallback(async () => {
    haptic('tap')
    setBusy(true)
    setError(null)
    try {
      const s = await checkSeeker(wallet, {
        workerUrl: AppConfig.workerUrl,
        fetch: (url, init) => fetch(url, init),
        signIn: async (payload) => {
          const r = await signIn(payload)
          return { address: r.address, signature: r.signature, signedMessage: r.signedMessage }
        },
        log: (m, p, q, st) => {
          if (Platform.OS === 'android') HeadsUpListener.logRequest(m, p, q, st).catch(() => undefined)
        },
      })
      setStored(s)
      await setSeekerStatus(s).catch(() => undefined)
      haptic(s.seeker ? 'success' : 'warning')
    } catch (e) {
      setError(e instanceof SeekerError ? e.code : 'unexpected')
      haptic('warning')
    } finally {
      setBusy(false)
    }
  }, [signIn, wallet])

  // A connected wallet shows only its own answer; with none connected, the last answer is shown.
  const unavailable = error === 'unavailable'
  const shown = unavailable
    ? null
    : wallet
      ? currentStatus(stored, wallet)
      : stored && currentStatus(stored, stored.address)
  const summary = shown ? seekerSummary(shown) : null
  const subtitle = unavailable
    ? 'Not available right now'
    : (summary?.title ??
      'Have a Seeker? When the check is available, it raises your Watch limit from 10 to 30 tokens an hour.')

  return (
    <Group
      label="Seeker"
      footer="Optional. Verification asks you to sign a message without moving funds. Heads Up checks the Genesis Token on Solana mainnet and stores the verified wallet address and token for 7 days."
    >
      <Row
        title="Seeker Genesis Token"
        subtitle={subtitle}
        icon="smartphone"
        iconTone={shown?.seeker ? 'positive' : 'neutral'}
      />
      {summary ? (
        <Pad>
          <Callout
            tone={shown?.seeker ? 'positive' : 'neutral'}
            title={summary.title}
            testID="seeker-result"
            live="polite"
          >
            {summary.body}
          </Callout>
        </Pad>
      ) : null}
      {error ? (
        <Pad>
          <Callout tone={unavailable ? 'neutral' : 'attention'} testID="seeker-error" live="polite">
            {SEEKER_MESSAGES[error]}
          </Callout>
        </Pad>
      ) : null}
      <Pad>
        <Button
          title={shown || unavailable ? 'Check again' : 'Verify my Seeker'}
          kind={shown || unavailable ? 'tonal' : 'filled'}
          icon="smartphone"
          busy={busy}
          onPress={() => void verify()}
          testID="seeker-verify"
          hint="Checks availability before asking your wallet to sign a message"
        />
      </Pad>
    </Group>
  )
}
