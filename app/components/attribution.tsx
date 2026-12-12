// FR-A8: "Data by CoinGecko API" on every view that shows CoinGecko data. Tapping opens the API page.
import { Linking, Pressable, StyleSheet, Text } from 'react-native'
import { Icon } from '@/components/icon'
import { color, space, type } from '@/constants/theme'
import { ATTRIBUTION } from '@/lib/worker'

export function Attribution({ align = 'center' }: { align?: 'center' | 'left' }) {
  return (
    <Pressable
      onPress={() => Linking.openURL(ATTRIBUTION.url)}
      testID="attribution"
      accessibilityRole="link"
      accessibilityLabel={`${ATTRIBUTION.text}. Opens the CoinGecko API website.`}
      style={[styles.row, align === 'center' && { alignSelf: 'center' }]}
      hitSlop={8}
    >
      <Text style={[type.footnote, styles.text]}>{ATTRIBUTION.text}</Text>
      <Icon name="open_in_new" size={14} color={color.ink3} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: space.xs, minHeight: 44 },
  text: { fontWeight: '500', textDecorationLine: 'underline' },
})
