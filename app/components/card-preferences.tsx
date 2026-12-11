import { createContext, type PropsWithChildren, useContext, useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'
import { AppConfig } from '@/constants/app-config'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { getPersonalise, setPersonalise } from '@/lib/storage'
import { HeadsUpListener } from '@/modules/headsup-listener'

const Context = createContext({
  enabled: false,
  ready: true,
  wallet: null as string | null,
  setEnabled: async (_value: boolean) => {},
})

export function CardPreferencesProvider({ children }: PropsWithChildren) {
  const { account } = useSeekerWallet()
  const [enabled, setEnabledState] = useState<boolean | null>(null)
  const [applied, setApplied] = useState<string | null | undefined>(undefined)
  const pending = useRef(Promise.resolve())
  const wallet = enabled ? (account?.address ?? null) : null

  useEffect(() => {
    let active = true
    getPersonalise().then(
      (value) => active && setEnabledState(value),
      () => active && setEnabledState(false),
    )
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (enabled === null) return
    let active = true
    pending.current = pending.current
      .catch(() => undefined)
      .then(async () => {
        if (!active) return
        if (Platform.OS === 'android') {
          await HeadsUpListener.setConfig({ workerUrl: AppConfig.workerUrl, wallet, personalise: wallet !== null })
        }
        if (active) setApplied(wallet)
      })
      .catch(() => {
        if (active) setApplied(undefined)
      })
    return () => {
      active = false
    }
  }, [enabled, wallet])

  async function setEnabled(value: boolean) {
    if (enabled === value) return
    if (!value && Platform.OS === 'android') {
      // Queue opt-out after any already-running config write. No new card request can start meanwhile.
      pending.current = pending.current
        .catch(() => undefined)
        .then(() => HeadsUpListener.setConfig({ workerUrl: AppConfig.workerUrl, wallet: null, personalise: false }))
    }
    setApplied(undefined)
    setEnabledState(value)
    await setPersonalise(value)
  }

  return (
    <Context.Provider
      value={{ enabled: enabled === true, ready: enabled !== null && applied === wallet, wallet, setEnabled }}
    >
      {children}
    </Context.Provider>
  )
}

export function useCardPreferences() {
  return useContext(Context)
}
