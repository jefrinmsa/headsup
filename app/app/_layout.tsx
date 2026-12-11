import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'

// A card deep link opened on cold start (from a card notification) gets Home underneath it,
// so Back returns to Home instead of leaving the app.
export const unstable_settings = { anchor: 'index' }

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="card/[token]" options={{ title: 'Token facts' }} />
        <Stack.Screen name="activity" options={{ title: 'Activity' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy policy' }} />
        <Stack.Screen name="dev" options={{ title: 'Developer tools' }} />
      </Stack>
      <StatusBar style="auto" />
    </AppProviders>
  )
}
