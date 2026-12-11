// FR-A8: "Data by CoinGecko API" on every view that shows CoinGecko data. Tapping opens the API page.
import { Linking, Pressable, StyleSheet, Text } from 'react-native'
import { ATTRIBUTION } from '@/lib/worker'

export function Attribution() {
  return (
    <Pressable
      onPress={() => Linking.openURL(ATTRIBUTION.url)}
      testID="attribution"
      accessibilityRole="link"
      accessibilityLabel={`${ATTRIBUTION.text}. Opens the CoinGecko API website.`}
    >
      <Text style={styles.text}>{ATTRIBUTION.text}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  text: { color: '#555', fontSize: 12, paddingVertical: 8, textDecorationLine: 'underline' },
})
