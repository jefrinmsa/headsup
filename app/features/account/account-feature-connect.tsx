import React, { createContext, useContext } from 'react'
import { View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { SeekerConnectButton } from '@solana-mobile/seeker-connect-react-native'

/**
 * SeekerConnectButton is a native Compose view. Mounted in a screen that is still being pushed, Fabric
 * measures it before it is attached to a window and Compose throws "Cannot locate windowRecomposer"
 * (seen in CP4 when e2e opened headsup://dev). A screen that is being pushed sets this to false until
 * its transition has ended. Default true: mount at once.
 */
export const NativeViewsReady = createContext(true)

export function AccountFeatureConnect() {
  const { account, connect } = useSeekerWallet()
  const ready = useContext(NativeViewsReady)

  if (!ready) return <View style={{ height: 56 }} />
  return (
    <SeekerConnectButton
      enabled={!account}
      onPress={() => connect().catch(console.warn)}
      style={{ height: 56 }}
      testID="connect-with-seeker"
    />
  )
}
