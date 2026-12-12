// Shared building blocks for the "Calm Instrument" design system (docs/DESIGN.md §4).
// 48 dp+ targets, ripple feedback, icon + words for every state, one sentence per row for TalkBack.
import * as Haptics from 'expo-haptics'
import {
  Children,
  Fragment,
  isValidElement,
  type PropsWithChildren,
  type ReactNode,
  type Ref,
  useEffect,
  useState,
} from 'react'
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, type IconName } from '@/components/icon'
import { color, radius, space, tone as tones, type Tone, type } from '@/constants/theme'

export function haptic(kind: 'tap' | 'success' | 'warning' = 'tap') {
  const run =
    kind === 'tap'
      ? Haptics.selectionAsync()
      : Haptics.notificationAsync(
          kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
        )
  run.catch(() => undefined)
}

/** Grey grouped canvas with safe areas and a scrolling column. `header: false` screens draw their own title. */
export function Screen({
  children,
  testID,
  edges = ['bottom', 'left', 'right'],
  footer,
  scroll = true,
  contentStyle,
  scrollRef,
  ...rest
}: PropsWithChildren<{
  testID?: string
  edges?: ('top' | 'bottom' | 'left' | 'right')[]
  footer?: ReactNode
  scroll?: boolean
  contentStyle?: StyleProp<ViewStyle>
  /** Lets a screen scroll itself, for example to the next onboarding step. */
  scrollRef?: Ref<ScrollViewInstance>
}> &
  Pick<ScrollViewProps, 'refreshControl'>) {
  const insets = useSafeAreaInsets()
  // Without the bottom edge, content scrolls behind the gesture bar; keep the last item clear of it.
  const tail = !footer && !edges.includes('bottom') ? { paddingBottom: space.x4 + insets.bottom } : null
  return (
    <SafeAreaView style={s.screen} edges={edges}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[s.scroll, tail, contentStyle]}
          testID={testID}
          keyboardShouldPersistTaps="handled"
          {...rest}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[s.scroll, { flex: 1 }, contentStyle]} testID={testID}>
          {children}
        </View>
      )}
      {footer ? <View style={s.footer}>{footer}</View> : null}
    </SafeAreaView>
  )
}

/** Large title (Apple pattern) with optional trailing actions and a subtitle line. */
export function LargeTitle({
  title,
  subtitle,
  trailing,
}: {
  title: string
  subtitle?: ReactNode
  trailing?: ReactNode
}) {
  return (
    <View style={s.largeTitle}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.largeTitle} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? typeof subtitle === 'string' ? <Text style={type.subhead}>{subtitle}</Text> : subtitle : null}
      </View>
      {trailing ? <View style={s.trailing}>{trailing}</View> : null}
    </View>
  )
}

export function IconButton({
  icon,
  label,
  onPress,
  testID,
  tint = color.ink,
  background = color.surface,
}: {
  icon: IconName
  label: string
  onPress: () => void
  testID?: string
  tint?: string
  background?: string
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: color.ripple, borderless: true, radius: 24 }}
      hitSlop={4}
      style={[s.iconButton, { backgroundColor: background }]}
    >
      <Icon name={icon} size={22} color={tint} />
    </Pressable>
  )
}

export type ButtonKind = 'filled' | 'tonal' | 'plain' | 'destructive'

export function Button({
  title,
  onPress,
  kind = 'filled',
  icon,
  disabled,
  busy,
  testID,
  style,
  hint,
  compact,
}: {
  title: string
  onPress: () => void
  kind?: ButtonKind
  icon?: IconName
  disabled?: boolean
  busy?: boolean
  testID?: string
  style?: StyleProp<ViewStyle>
  hint?: string
  compact?: boolean
}) {
  const off = disabled || busy
  const fg =
    kind === 'filled'
      ? color.onAccent
      : kind === 'destructive'
        ? color.critical
        : kind === 'plain'
          ? color.accent
          : color.ink
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        if (kind === 'filled') haptic('tap')
        onPress()
      }}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      accessibilityHint={hint}
      android_ripple={{ color: kind === 'filled' ? color.rippleOnAccent : color.ripple }}
      style={[
        s.button,
        compact && s.buttonCompact,
        kind === 'filled' && { backgroundColor: color.accent },
        kind === 'tonal' && { backgroundColor: color.surfaceMuted },
        kind === 'destructive' && { backgroundColor: color.criticalSoft },
        kind === 'plain' && { backgroundColor: 'transparent', minHeight: 44, paddingHorizontal: space.s },
        off && { opacity: 0.45 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <Text style={[type.callout, { color: fg, fontWeight: '600' }]} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  )
}

/** Small status label. Always words; the icon is optional decoration. */
export function Pill({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const t = tones[tone]
  return (
    <View style={[s.pill, { backgroundColor: t.bg }]}>
      {icon ? <Icon name={icon} size={14} color={t.fg} filled /> : null}
      <Text style={[type.caption, { color: t.fg }]}>{label}</Text>
    </View>
  )
}

/** Icon in a soft circle, the leading element of rows and status lines. */
export function IconTile({ icon, tone = 'neutral', size = 40 }: { icon: IconName; tone?: Tone; size?: number }) {
  const t = tones[tone]
  return (
    <View style={[s.iconTile, { width: size, height: size, backgroundColor: t.bg }]}>
      <Icon name={icon} size={Math.round(size * 0.55)} color={t.fg} filled={tone !== 'neutral'} />
    </View>
  )
}

/** Inset grouped list (Apple Settings): optional label above, white card, hairlines between children. */
export function Group({
  label,
  footer,
  children,
  testID,
  style,
}: PropsWithChildren<{ label?: string; footer?: ReactNode; testID?: string; style?: StyleProp<ViewStyle> }>) {
  const items = Children.toArray(children) // drops null, false and undefined
  return (
    <View style={{ gap: space.s }} testID={testID}>
      {label ? (
        <Text style={[type.label, s.groupLabel]} accessibilityRole="header">
          {label}
        </Text>
      ) : null}
      <View style={[s.group, style]}>
        {items.map((child, i) => (
          <Fragment key={isValidElement(child) && child.key !== null ? child.key : i}>
            {i > 0 ? <View style={s.hairline} /> : null}
            {child}
          </Fragment>
        ))}
      </View>
      {footer ? (
        typeof footer === 'string' ? (
          <Text style={[type.footnote, s.groupFooter]}>{footer}</Text>
        ) : (
          footer
        )
      ) : null}
    </View>
  )
}

/** Padding for free-form content inside a Group. */
export function Pad({ children }: PropsWithChildren) {
  return <View style={{ padding: space.l }}>{children}</View>
}

/** A white card with padding, for free-form content. */
export function Card({
  children,
  style,
  testID,
  onLayout,
}: PropsWithChildren<{
  style?: StyleProp<ViewStyle>
  testID?: string
  onLayout?: (e: LayoutChangeEvent) => void
}>) {
  return (
    <View style={[s.card, style]} testID={testID} onLayout={onLayout}>
      {children}
    </View>
  )
}

/** One list row: leading tile, title + subtitle, trailing value / control / chevron. Pressable when onPress is set. */
export function Row({
  title,
  subtitle,
  icon,
  iconTone,
  leading,
  trailing,
  value,
  chevron,
  onPress,
  testID,
  label,
  hint,
  titleStyle,
  mono,
}: {
  title: string
  subtitle?: ReactNode
  icon?: IconName
  iconTone?: Tone
  leading?: ReactNode
  trailing?: ReactNode
  value?: string
  chevron?: boolean
  onPress?: () => void
  testID?: string
  label?: string
  hint?: string
  titleStyle?: StyleProp<import('react-native').TextStyle>
  mono?: boolean
}) {
  const body = (
    <>
      {leading ?? (icon ? <IconTile icon={icon} tone={iconTone} size={36} /> : null)}
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={[mono ? [type.mono, { color: color.ink }] : type.callout, titleStyle]}
          numberOfLines={mono ? 3 : 2}
        >
          {title}
        </Text>
        {subtitle ? typeof subtitle === 'string' ? <Text style={type.footnote}>{subtitle}</Text> : subtitle : null}
      </View>
      {value ? <Text style={[type.callout, { color: color.ink2, fontVariant: ['tabular-nums'] }]}>{value}</Text> : null}
      {trailing}
      {chevron ? <Icon name="chevron_right" size={22} color={color.ink3} /> : null}
    </>
  )
  const a11y = label ?? [title, typeof subtitle === 'string' ? subtitle : null, value].filter(Boolean).join('. ')
  if (!onPress)
    return (
      <View style={s.row} testID={testID} accessible accessibilityLabel={a11y}>
        {body}
      </View>
    )
  return (
    <Pressable
      style={s.row}
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint={hint}
      android_ripple={{ color: color.ripple }}
    >
      {body}
    </Pressable>
  )
}

export type StatusState = 'ok' | 'todo' | 'checking' | 'info'

/** One line of state: an icon tile, a sentence, optional detail and the action that fixes it. */
export function StatusRow({
  state,
  text,
  detail,
  testID,
  icon,
  children,
}: PropsWithChildren<{ state: StatusState; text: string; detail?: string; testID?: string; icon?: IconName }>) {
  const t: Tone = state === 'ok' ? 'positive' : state === 'todo' ? 'attention' : 'neutral'
  const glyph: IconName = icon ?? (state === 'ok' ? 'check_circle' : state === 'todo' ? 'error' : 'pending')
  const prefix =
    state === 'checking' ? 'Checking' : state === 'ok' ? 'Done' : state === 'todo' ? 'Needs action' : 'Note'
  return (
    <View style={{ gap: space.m }} testID={testID}>
      <View style={s.statusLine} accessible accessibilityLabel={`${prefix}: ${text}${detail ? `. ${detail}` : ''}`}>
        {state === 'checking' ? (
          <View style={[s.iconTile, { width: 36, height: 36, backgroundColor: color.surfaceMuted }]}>
            <ActivityIndicator size="small" color={color.ink3} />
          </View>
        ) : (
          <IconTile icon={glyph} tone={t} size={36} />
        )}
        <View style={[{ flex: 1, gap: 2, paddingTop: 1 }, !detail && { alignSelf: 'center', paddingTop: 0 }]}>
          <Text style={type.headline}>{text}</Text>
          {detail ? <Text style={type.subhead}>{detail}</Text> : null}
        </View>
      </View>
      {children ? <View style={{ gap: space.s }}>{children}</View> : null}
    </View>
  )
}

/** Tinted note: info, errors, hints. Words first; tone only reinforces. */
export function Callout({
  tone = 'neutral',
  icon,
  title,
  children,
  testID,
  live,
}: PropsWithChildren<{
  tone?: Tone
  icon?: IconName
  title?: string
  testID?: string
  live?: 'polite' | 'assertive'
}>) {
  const t = tones[tone]
  const glyph: IconName =
    icon ??
    (tone === 'attention' ? 'warning' : tone === 'critical' ? 'error' : tone === 'positive' ? 'check_circle' : 'info')
  return (
    <View style={[s.callout, { backgroundColor: t.bg }]} testID={testID} accessibilityLiveRegion={live}>
      <Icon name={glyph} size={20} color={t.fg} filled />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Text style={[type.callout, { color: t.fg, fontWeight: '700' }]}>{title}</Text> : null}
        {typeof children === 'string' ? (
          <Text style={[type.subhead, { color: tone === 'neutral' ? color.ink2 : t.fg }]}>{children}</Text>
        ) : (
          children
        )}
      </View>
    </View>
  )
}

/** Initials in a soft circle. The hue comes from the token string and carries no meaning. */
export function TokenAvatar({ token, symbol, size = 40 }: { token: string; symbol?: string | null; size?: number }) {
  const text = (symbol ?? (token.startsWith('$') ? token.slice(1) : token)).replace('$', '').slice(0, 2).toUpperCase()
  let h = 0
  for (const ch of token) h = (h * 31 + ch.charCodeAt(0)) % 360
  return (
    <View
      style={[s.iconTile, { width: size, height: size, backgroundColor: `hsl(${h}, 55%, 92%)` }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={{ color: `hsl(${h}, 45%, 28%)`, fontSize: size * 0.36, fontWeight: '800' }}>{text}</Text>
    </View>
  )
}

/** Bottom sheet: scrim fades, panel slides; drag handle, title row, close button. */
export function Sheet({
  visible,
  onClose,
  title,
  icon,
  iconTone = 'accent',
  children,
  testID,
  dismissable = true,
}: PropsWithChildren<{
  visible: boolean
  onClose: () => void
  title: string
  icon?: IconName
  iconTone?: Tone
  testID?: string
  dismissable?: boolean
}>) {
  const insets = useSafeAreaInsets()
  const [y] = useState(() => new Animated.Value(600))
  useEffect(() => {
    if (!visible) return
    y.setValue(600)
    Animated.timing(y, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start()
  }, [visible, y])
  const close = () => {
    if (dismissable) onClose()
  }
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim }]}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <Animated.View
          style={[
            s.sheet,
            { paddingBottom: Math.max(insets.bottom, space.l) + space.s, transform: [{ translateY: y }] },
          ]}
          testID={testID}
        >
          <View style={s.handle} />
          <View style={s.sheetHeader}>
            {icon ? <IconTile icon={icon} tone={iconTone} size={40} /> : null}
            <Text style={[type.title2, { flex: 1 }]} accessibilityRole="header" numberOfLines={2}>
              {title}
            </Text>
            {dismissable ? (
              <IconButton
                icon="close"
                label="Close"
                onPress={close}
                background={color.surfaceMuted}
                tint={color.ink2}
              />
            ) : null}
          </View>
          <ScrollView bounces={false} contentContainerStyle={{ gap: space.l }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  )
}

export type Step = { label: string; state: 'done' | 'current' | 'todo' }

/** Signing progress: done steps tick, the current one spins, the rest wait. */
export function StepTracker({ steps, testID }: { steps: Step[]; testID?: string }) {
  return (
    <View style={{ gap: space.m }} testID={testID} accessibilityLiveRegion="polite">
      {steps.map((st) => (
        <View key={st.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          {st.state === 'done' ? (
            <Icon name="check_circle" size={22} color={color.positive} filled />
          ) : st.state === 'current' ? (
            <ActivityIndicator size="small" color={color.accent} style={{ width: 22 }} />
          ) : (
            <Icon name="radio_button_unchecked" size={22} color={color.hairline} />
          )}
          <Text
            style={[
              type.callout,
              {
                color: st.state === 'todo' ? color.ink3 : color.ink,
                fontWeight: st.state === 'current' ? '700' : '500',
              },
            ]}
          >
            {st.label}
          </Text>
        </View>
      ))}
    </View>
  )
}

/** Monospace block for addresses, memos and request lines. */
export function Code({ children, testID }: { children: string; testID?: string }) {
  return (
    <View style={s.code} testID={testID}>
      <Text style={type.mono} selectable>
        {children}
      </Text>
    </View>
  )
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  scroll: { gap: space.xxl, padding: space.l, paddingBottom: space.x4 },
  footer: {
    backgroundColor: color.canvas,
    borderTopColor: color.hairline,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: space.s,
    paddingHorizontal: space.l,
    paddingVertical: space.m,
  },
  largeTitle: { alignItems: 'center', flexDirection: 'row', gap: space.m, paddingTop: space.s },
  trailing: { flexDirection: 'row', gap: space.s },
  iconButton: { alignItems: 'center', borderRadius: radius.full, height: 44, justifyContent: 'center', width: 44 },
  button: {
    alignItems: 'center',
    borderRadius: radius.control,
    flexDirection: 'row',
    gap: space.s,
    justifyContent: 'center',
    minHeight: 52,
    overflow: 'hidden',
    paddingHorizontal: space.xl,
  },
  buttonCompact: { minHeight: 44, paddingHorizontal: space.l },
  pill: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  iconTile: { alignItems: 'center', borderRadius: radius.full, justifyContent: 'center' },
  groupLabel: { marginLeft: space.l },
  groupFooter: { marginHorizontal: space.l },
  group: { backgroundColor: color.surface, borderRadius: radius.card, overflow: 'hidden' },
  card: { backgroundColor: color.surface, borderRadius: radius.card, gap: space.m, padding: space.l },
  hairline: { backgroundColor: color.hairline, height: StyleSheet.hairlineWidth, marginLeft: space.l },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: space.m,
    minHeight: 56,
    paddingHorizontal: space.l,
    paddingVertical: space.m,
  },
  statusLine: { alignItems: 'flex-start', flexDirection: 'row', gap: space.m },
  callout: { borderRadius: radius.control, flexDirection: 'row', gap: space.m, padding: space.m + 2 },
  sheet: {
    backgroundColor: color.canvas,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    gap: space.l,
    maxHeight: '92%',
    paddingHorizontal: space.l,
    paddingTop: space.s,
  },
  handle: { alignSelf: 'center', backgroundColor: color.hairline, borderRadius: 3, height: 5, width: 40 },
  sheetHeader: { alignItems: 'center', flexDirection: 'row', gap: space.m },
  code: {
    backgroundColor: color.surfaceMuted,
    borderRadius: radius.chip,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
})
