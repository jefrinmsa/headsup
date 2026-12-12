// Design tokens for the "Calm Instrument" system (docs/DESIGN.md §3). Every colour pair used for text meets
// WCAG AA; amber ("attention") is reserved for facts the Worker flags, green ("positive") for the app's own states.
import { type TextStyle } from 'react-native'

export const color = {
  canvas: '#F2F3F6',
  surface: '#FFFFFF',
  surfaceMuted: '#E9EBEF',
  hairline: '#E2E5EA',
  ink: '#0F1419',
  ink2: '#454D5A',
  ink3: '#5E6673',
  accent: '#3546C8',
  accentSoft: '#ECEEFD',
  attention: '#8A4300',
  attentionSoft: '#FFF1DE',
  positive: '#1D6B3B',
  positiveSoft: '#E5F4EA',
  critical: '#B42318',
  criticalSoft: '#FDECEA',
  scrim: 'rgba(15,20,25,0.4)',
  ripple: 'rgba(15,20,25,0.08)',
  rippleOnAccent: 'rgba(255,255,255,0.24)',
  onAccent: '#FFFFFF',
} as const

export type Tone = 'neutral' | 'accent' | 'attention' | 'positive' | 'critical'

export const tone: Record<Tone, { fg: string; bg: string }> = {
  neutral: { fg: color.ink2, bg: color.surfaceMuted },
  accent: { fg: color.accent, bg: color.accentSoft },
  attention: { fg: color.attention, bg: color.attentionSoft },
  positive: { fg: color.positive, bg: color.positiveSoft },
  critical: { fg: color.critical, bg: color.criticalSoft },
}

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 24, x3: 32, x4: 40 } as const

export const radius = { chip: 10, control: 14, card: 20, sheet: 28, full: 999 } as const

const tabular: TextStyle = { fontVariant: ['tabular-nums'] }

export const type = {
  largeTitle: { fontSize: 32, lineHeight: 38, fontWeight: '800', color: color.ink, letterSpacing: -0.4 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: color.ink, letterSpacing: -0.3 },
  title2: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: color.ink },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', color: color.ink, ...tabular },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400', color: color.ink },
  callout: { fontSize: 15, lineHeight: 21, fontWeight: '500', color: color.ink },
  subhead: { fontSize: 14, lineHeight: 20, fontWeight: '400', color: color.ink2, ...tabular },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: color.ink3, ...tabular },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: color.ink3, letterSpacing: 0.2 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: color.ink3 },
  mono: { fontSize: 13, lineHeight: 18, fontFamily: 'monospace', color: color.ink2 },
  number: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: color.ink, letterSpacing: -0.2, ...tabular },
} satisfies Record<string, TextStyle>
