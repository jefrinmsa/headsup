// Developer tools (debug builds only; reached from Settings or headsup://dev). Keeps the template's wallet and
// network panels for the fakewallet e2e suite, and the P1 listener panel (adb test source switch).
import { useNavigation } from 'expo-router'
import React, { useEffect, useState } from 'react'
import { ScrollView, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { NativeViewsReady } from '@/features/account/account-feature-connect'
import { AccountFeatureIndex } from '@/features/account/account-feature-index'
import { ListenerFeatureIndex } from '@/features/listener/listener-feature-index'
import { NetworkFeatureIndex } from '@/features/network/network-feature-index'
import { appStyles } from '@/constants/app-styles'
import { AppConfig } from '@/constants/app-config'

export default function DevScreen() {
  const navigation = useNavigation()
  const [ready, setReady] = useState(false)

  // Native Compose views must not mount while this screen is still being pushed (see AccountFeatureConnect).
  useEffect(() => {
    // 'transitionEnd' is a native-stack event, not in the generic navigation event map.
    const listen = navigation.addListener as unknown as (event: string, cb: () => void) => () => void
    const off = listen('transitionEnd', () => setReady(true))
    const fallback = setTimeout(() => setReady(true), 1000) // no transition, e.g. opened as the first screen
    return () => {
      off()
      clearTimeout(fallback)
    }
  }, [navigation])

  if (!__DEV__) return null
  return (
    <SafeAreaView style={appStyles.screen} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={appStyles.stack} testID="dev">
        <Text>Worker: {AppConfig.workerUrl}</Text>
        <NativeViewsReady.Provider value={ready}>
          <AccountFeatureIndex />
        </NativeViewsReady.Provider>
        <NetworkFeatureIndex />
        <ListenerFeatureIndex />
      </ScrollView>
    </SafeAreaView>
  )
}
