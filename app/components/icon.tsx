// Material Symbols from the font bundled in the APK (no network). The fonts load once in the root layout
// (useIconFonts), so icons never flash in. Only the glyphs Heads Up uses are listed, by code point.
import { useFonts } from 'expo-font'
import { MaterialSymbols_400Regular } from '@expo-google-fonts/material-symbols/400Regular'
import { MaterialSymbols_400Regular_Filled } from '@expo-google-fonts/material-symbols/400Regular_Filled'
import { Text, type TextStyle } from 'react-native'
import { color as palette } from '@/constants/theme'

const GLYPHS = {
  visibility: 59636,
  notifications_active: 59383,
  notifications_off: 59382,
  lock: 59543,
  check_circle: 59500,
  check: 58826,
  error: 57344,
  warning: 57346,
  info: 59534,
  schedule: 59573,
  history: 59529,
  settings: 59576,
  chevron_right: 58828,
  open_in_new: 59550,
  content_copy: 57677,
  send: 57699,
  chat: 57527,
  apps: 58819,
  account_balance_wallet: 59472,
  bookmark: 59494,
  bookmark_added: 58777,
  swap_horiz: 59604,
  show_chart: 59105,
  water_drop: 59288,
  hourglass_bottom: 59996,
  groups: 62003,
  ac_unit: 60219,
  add_circle: 57671,
  payments: 61283,
  trending_up: 59621,
  trending_down: 59619,
  layers: 58683,
  block: 57675,
  sensors: 58654,
  close: 58829,
  refresh: 58837,
  delete: 59506,
  privacy_tip: 61660,
  public: 59403,
  receipt_long: 61294,
  toll: 59616,
  link: 57687,
  bolt: 59915,
  search: 59574,
  help: 59527,
  arrow_forward: 58824,
  radio_button_unchecked: 59446,
  expand_more: 58831,
  expand_less: 58830,
  wifi_off: 58952,
  key: 59196,
  pending: 61284,
  north_east: 61921,
  tune: 58409,
  smartphone: 58156,
  cloud_off: 58049,
  description: 59507,
  science: 59979,
} as const

export type IconName = keyof typeof GLYPHS

/** Call once in the root layout; returns true when both icon fonts are ready. */
export function useIconFonts(): boolean {
  const [loaded, error] = useFonts({ MaterialSymbols_400Regular, MaterialSymbols_400Regular_Filled })
  return loaded || error !== null
}

export function Icon({
  name,
  size = 22,
  color = palette.ink2,
  filled,
  style,
}: {
  name: IconName
  size?: number
  color?: string
  filled?: boolean
  style?: TextStyle
}) {
  return (
    <Text
      aria-hidden
      accessible={false}
      importantForAccessibility="no"
      allowFontScaling={false}
      style={[
        {
          fontFamily: filled ? 'MaterialSymbols_400Regular_Filled' : 'MaterialSymbols_400Regular',
          fontSize: size,
          lineHeight: size,
          width: size,
          height: size,
          color,
          textAlign: 'center',
          includeFontPadding: false,
        },
        style,
      ]}
    >
      {String.fromCodePoint(GLYPHS[name])}
    </Text>
  )
}
