import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { useIconFonts } from '@/components/icon'
import { color } from '@/constants/theme'

// A card deep link opened on cold start (from a card notification) gets Home underneath it,
// so Back returns to Home instead of leaving the app.
export const unstable_settings = { anchor: 'index' }

SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function RootLayout() {
  const fontsReady = useIconFonts()
  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync().catch(() => undefined)
  }, [fontsReady])
  if (!fontsReady) return null

  return (
    <AppProviders>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: color.canvas },
          headerShadowVisible: false,
          headerTintColor: color.ink,
          headerTitleStyle: { fontWeight: '700', fontSize: 18, color: color.ink },
          contentStyle: { backgroundColor: color.canvas },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="card/[token]" options={{ title: '' }} />
        <Stack.Screen name="activity" options={{ title: 'Activity' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy policy' }} />
        <Stack.Screen name="dev" options={{ title: 'Developer tools' }} />
      </Stack>
      <StatusBar style="dark" />
    </AppProviders>
  )
}
