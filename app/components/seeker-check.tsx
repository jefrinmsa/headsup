// Settings → Seeker (ADR-011): verify that the wallet holds a Seeker Genesis Token for a higher Watch allowance.
// The wallet signs a sign-in message (no transaction, no funds); the Heads Up server checks the signature and
// the token on Solana Mainnet and decides the allowance. This screen only shows the answer.
import React, { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'
import { HeadsUpListener } from '@/modules/headsup-listener'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, Callout, Group, haptic, Pad, Row } from '@/components/ui'
import { AppConfig } from '@/constants/app-config'
import { checkSeeker, currentStatus, SEEKER_MESSAGES, SeekerError, type SeekerStatus } from '@/lib/seeker'
import { getSeekerStatus, setSeekerStatus } from '@/lib/storage'

/** Plain words for a check result. Exported for tests of the copy. */
export function seekerSummary(s: SeekerStatus): { title: string; body: string } {
  if (!s.seeker)
    return {
      title: 'No Seeker Genesis Token found',
      body: `This wallet doesn't hold one. Watch still works: Heads Up pays the fee for up to ${s.watchLimitPerHour} tokens an hour.`,
    }
  const devices = s.devices === 1 ? '1 Seeker' : `${s.devices} Seekers`
  const until = s.expiresAt ? ` Verified until ${new Date(s.expiresAt).toLocaleDateString()}.` : ''
  return {
    title: 'Seeker verified',
    body: `This wallet holds the Genesis Token of ${devices}. Heads Up pays the Watch fee for up to ${s.watchLimitPerHour} tokens an hour per phone.${until}`,
  }
}

export function SeekerCheck() {
  const { account, signIn } = useSeekerWallet()
  const wallet = account?.address?.toString()
  const [stored, setStored] = useState<SeekerStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
      setError(e instanceof SeekerError ? e.message : SEEKER_MESSAGES.unexpected)
      haptic('warning')
    } finally {
      setBusy(false)
    }
  }, [signIn, wallet])

  // A connected wallet shows only its own answer; with none connected, the last answer is shown.
  const shown = wallet ? currentStatus(stored, wallet) : stored && currentStatus(stored, stored.address)
  const summary = shown ? seekerSummary(shown) : null

  return (
    <Group
      label="Seeker"
      footer="Your wallet signs a sign-in message: no transaction, no funds. The Heads Up server checks the token on Solana Mainnet and keeps your public wallet address and token for 7 days. The emulator has no Seeker Genesis Token; Watch works without one."
    >
      <Row
        title="Seeker Genesis Token"
        subtitle={
          summary
            ? summary.title
            : `Seeker owners get a higher Watch allowance: up to 30 tokens an hour per phone instead of 10.`
        }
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
          <Callout tone="attention" testID="seeker-error" live="polite">
            {error}
          </Callout>
        </Pad>
      ) : null}
      <Pad>
        <Button
          title={shown ? 'Check again' : 'Verify my Seeker'}
          kind={shown ? 'tonal' : 'filled'}
          icon="smartphone"
          busy={busy}
          onPress={() => void verify()}
          testID="seeker-verify"
          hint="Opens your wallet to sign a sign-in message"
        />
      </Pad>
    </Group>
  )
}
