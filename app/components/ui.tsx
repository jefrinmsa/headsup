// Small shared building blocks: big tap targets (48 dp), plain status rows, sections.
import { PropsWithChildren } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native'

export const colors = {
  text: '#1b1b1f',
  muted: '#5f5f66',
  line: '#d9d9de',
  bg: '#f6f6f8',
  card: '#ffffff',
  accent: '#3b5bdb',
  ok: '#1b6b30',
  warn: '#8a4b00',
  danger: '#b3261e',
}

export function Section({ title, children, testID }: PropsWithChildren<{ title?: string; testID?: string }>) {
  return (
    <View style={ui.section} testID={testID}>
      {title ? (
        <Text style={ui.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  )
}

export function Btn({
  title,
  onPress,
  kind = 'primary',
  disabled,
  busy,
  testID,
  style,
  hint,
}: {
  title: string
  onPress: () => void
  kind?: 'primary' | 'secondary' | 'danger'
  disabled?: boolean
  busy?: boolean
  testID?: string
  style?: ViewStyle
  hint?: string
}) {
  const off = disabled || busy
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      accessibilityHint={hint}
      style={({ pressed }) => [
        ui.btn,
        kind === 'primary' ? ui.btnPrimary : kind === 'danger' ? ui.btnDanger : ui.btnSecondary,
        off && ui.btnOff,
        pressed && ui.pressed,
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={kind === 'secondary' ? colors.accent : '#fff'} /> : null}
      <Text style={[ui.btnText, kind === 'secondary' && ui.btnTextSecondary]}>{title}</Text>
    </Pressable>
  )
}

/** One line of state: a mark, a sentence, and optionally the button that fixes it. */
export function StatusRow({
  ok,
  text,
  detail,
  testID,
  children,
}: PropsWithChildren<{ ok: boolean | null; text: string; detail?: string; testID?: string }>) {
  const mark = ok === null ? '…' : ok ? '✓' : '!'
  return (
    <View style={ui.statusRow} testID={testID}>
      <View
        style={ui.statusLine}
        accessible
        accessibilityLabel={`${ok === null ? 'Checking' : ok ? 'Done' : 'Needs action'}: ${text}`}
      >
        <Text style={[ui.mark, { color: ok === null ? colors.muted : ok ? colors.ok : colors.warn }]}>{mark}</Text>
        <Text style={[ui.statusText, { color: ok === false ? colors.warn : colors.text }]}>{text}</Text>
      </View>
      {detail ? <Text style={ui.detail}>{detail}</Text> : null}
      {children}
    </View>
  )
}

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { gap: 14, padding: 16, paddingBottom: 32 },
  section: {
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  h1: { color: colors.text, fontSize: 26, fontWeight: '800' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  mono: { color: colors.muted, fontFamily: 'monospace', fontSize: 12 },
  btn: {
    alignItems: 'center',
    borderRadius: 10,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
  },
  btnPrimary: { backgroundColor: colors.accent },
  btnSecondary: { backgroundColor: '#fff', borderColor: colors.accent, borderWidth: 1 },
  btnDanger: { backgroundColor: colors.danger },
  btnOff: { opacity: 0.5 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  btnTextSecondary: { color: colors.accent },
  pressed: { opacity: 0.7 },
  statusRow: { gap: 6 },
  statusLine: { alignItems: 'flex-start', flexDirection: 'row', gap: 8 },
  mark: { fontSize: 16, fontWeight: '800', width: 18 },
  statusText: { flex: 1, fontSize: 15, fontWeight: '600' },
  detail: { color: colors.muted, fontSize: 13, lineHeight: 18, marginLeft: 26 },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 44 },
  badge: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 2 },
  link: { color: colors.accent, fontSize: 14, fontWeight: '600', paddingVertical: 8 },
})
