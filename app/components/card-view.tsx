// Card screen views (FR-A4, FR-A8). Facts, never verdicts: amber marks the facts the Worker flags,
// always with words; green never appears on a token. "Data by CoinGecko API" on every view with data.
import Clipboard from '@react-native-clipboard/clipboard'
import { router } from 'expo-router'
import React, { useEffect, useState, type ReactNode } from 'react'
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { Icon, type IconName } from '@/components/icon'
import { Button, Callout, Group, haptic, IconTile, Pill, Row, TokenAvatar } from '@/components/ui'
import { color, radius, space, type Tone, tone as tones, type } from '@/constants/theme'
import { decimalAmount } from '@/lib/exit'
import { factRows, type FactKey, standOutFacts } from '@/lib/facts'
import { age, pct, usd } from '@/lib/format'
import type { WatchEntry } from '@/lib/storage'
import type { Candidates, Card } from '@/lib/worker'
import { ellipsify } from '@/utils/ellipsify'
import { waitLabel } from '@/lib/card-refresh'
import { factsAge } from '@/utils/time'

const FACT_ICON: Record<FactKey, IconName> = {
  liquidity: 'water_drop',
  age: 'hourglass_bottom',
  price: 'payments',
  change: 'show_chart',
  mint: 'add_circle',
  freeze: 'ac_unit',
  top10: 'groups',
  honeypot: 'block',
  pools: 'layers',
}

/** C4: the card screen's bounded Refresh. `wait` is ms until a refresh is useful (0 = now, null = never). */
export type CardRefresh = {
  wait: number | null
  busy: boolean
  onPress: () => void
  note: { tone: 'positive' | 'attention'; text: string } | null
}

export function CardView({
  card,
  watching,
  refresh,
}: {
  card: Card
  watching: WatchEntry | null
  refresh?: CardRefresh
}) {
  const f = card.facts
  const flagged = standOutFacts(f)
  const flaggedKeys = new Set(flagged.map((x) => x.key))
  const label = card.symbol ? `$${card.symbol}` : ellipsify(card.token, 6)

  return (
    <View style={{ gap: space.xxl }} testID="card-facts">
      <View style={styles.hero}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
          <TokenAvatar token={card.token} symbol={card.symbol} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={type.title} accessibilityRole="header" numberOfLines={1}>
              {label}
            </Text>
            {card.name ? (
              <Text style={[type.callout, { color: color.ink2 }]} numberOfLines={1}>
                {card.name}
              </Text>
            ) : null}
          </View>
        </View>
        <AddressChip address={card.token} />
        {card.fetchedAt ? (
          <View style={{ gap: space.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }} testID="card-age">
              <Icon name="schedule" size={16} color={color.ink2} />
              <Text style={[type.footnote, { color: color.ink2, flex: 1 }]}>
                {factsAge(Date.parse(card.fetchedAt))}
              </Text>
              {refresh && refresh.wait !== null ? <RefreshControl refresh={refresh} /> : null}
            </View>
            {refresh?.note ? (
              <Text
                style={[type.footnote, { color: refresh.note.tone === 'positive' ? color.positive : color.attention }]}
                accessibilityLiveRegion="polite"
                testID="card-refresh-note"
              >
                {refresh.note.text}
              </Text>
            ) : null}
          </View>
        ) : null}
        {card.held || watching ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {card.held ? (
              <View testID="card-held">
                <Pill
                  tone="accent"
                  icon="account_balance_wallet"
                  label={`You hold ${decimalAmount(card.held.amount_raw, card.held.decimals)} ${card.symbol ?? 'tokens'}${
                    card.held.value_usd !== null ? ' · ' + usd(card.held.value_usd) : ''
                  }`}
                />
              </View>
            ) : null}
            {watching ? (
              <View testID="card-watching">
                <Pill
                  tone="accent"
                  icon="bookmark_added"
                  label={`Watching since ${new Date(watching.at).toLocaleDateString(undefined, {
                    day: 'numeric',
                    month: 'short',
                  })}`}
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.grid}>
        <Metric
          icon="water_drop"
          label="Liquidity"
          value={f.liquidity_usd === null ? 'None' : usd(f.liquidity_usd)}
          flagged={flaggedKeys.has('liquidity')}
        />
        <Metric
          icon="hourglass_bottom"
          label="Pool age"
          value={f.pool_age_hours === null ? 'Unknown' : age(f.pool_age_hours)}
        />
        <Metric
          icon="groups"
          label="Top 10 hold"
          value={f.top10_pct === null ? 'Unknown' : pct(f.top10_pct)}
          flagged={flaggedKeys.has('top10')}
        />
        <Metric
          icon={f.change_24h_pct !== null && f.change_24h_pct < 0 ? 'trending_down' : 'trending_up'}
          label="24 h change"
          value={f.change_24h_pct === null ? 'Unknown' : pct(f.change_24h_pct, true)}
        />
      </View>

      {flagged.length > 0 ? (
        <Group label="Stands out" testID="card-stand-out">
          {flagged.map((x) => (
            <Row
              key={x.key}
              title={x.text}
              icon={FACT_ICON[x.key]}
              iconTone="attention"
              titleStyle={{ color: color.attention, fontWeight: '600' }}
            />
          ))}
        </Group>
      ) : null}

      <Group
        label="All facts"
        footer={
          card.fetchedAt
            ? `${factsAge(Date.parse(card.fetchedAt))}. Heads Up keeps facts for up to 1 hour; Refresh gets newer ones once they are 10 min old.`
            : undefined
        }
      >
        {factRows(f).map((r) => (
          <Row
            key={r.key}
            title={r.label}
            value={r.value}
            icon={FACT_ICON[r.key]}
            iconTone={flaggedKeys.has(r.key) ? 'attention' : 'neutral'}
            label={`${r.label}: ${r.value}`}
          />
        ))}
      </Group>
      <Attribution />
    </View>
  )
}

function Metric({ icon, label, value, flagged }: { icon: IconName; label: string; value: string; flagged?: boolean }) {
  const t: Tone = flagged ? 'attention' : 'neutral'
  return (
    <View
      style={[styles.metric, flagged && { backgroundColor: color.attentionSoft }]}
      accessible
      accessibilityLabel={`${label}: ${value}${flagged ? ', stands out' : ''}`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        <Icon name={icon} size={16} color={flagged ? tones[t].fg : color.ink3} filled={flagged} />
        <Text style={[type.caption, { color: flagged ? tones[t].fg : color.ink3 }]}>{label}</Text>
      </View>
      <Text style={[type.number, flagged && { color: color.attention }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  )
}

function AddressChip({ address }: { address: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(t)
  }, [copied])
  return (
    <Pressable
      onPress={() => {
        Clipboard.setString(address)
        haptic('success')
        setCopied(true)
      }}
      accessibilityRole="button"
      accessibilityLabel={copied ? 'Address copied' : `Token address ${address}. Copy`}
      android_ripple={{ color: color.ripple }}
      style={styles.address}
    >
      <Text style={[type.mono, { flex: 1 }]} numberOfLines={1} ellipsizeMode="middle">
        {address}
      </Text>
      <Icon name={copied ? 'check' : 'content_copy'} size={18} color={copied ? color.positive : color.ink3} />
      <Text style={[type.caption, { color: copied ? color.positive : color.ink3 }]}>{copied ? 'Copied' : 'Copy'}</Text>
    </Pressable>
  )
}

export function CandidatesView({ data }: { data: Candidates }) {
  const n = data.candidates.length
  return (
    <View style={{ gap: space.xxl }} testID="card-candidates">
      <View style={{ gap: space.s }}>
        <Text style={type.title} accessibilityRole="header">
          {n} token{n === 1 ? '' : 's'} called {data.token}
        </Text>
        <Callout icon="info">
          Several tokens can share a name. Pick the one you mean: Heads Up never picks for you.
        </Callout>
      </View>
      <Group label="Choose one">
        {data.candidates.map((c) => (
          <Row
            key={c.mint}
            testID="candidate-row"
            title={c.name ?? c.symbol}
            titleStyle={{ fontWeight: '700' }}
            leading={<TokenAvatar token={c.mint} symbol={c.symbol} />}
            subtitle={
              <View style={{ gap: 4 }}>
                <Text style={type.mono} numberOfLines={1}>
                  {ellipsify(c.mint, 6)}
                </Text>
                <Text style={type.footnote}>
                  Liquidity {c.liquidity_usd === null ? 'unknown' : usd(c.liquidity_usd)} · Pool{' '}
                  {c.pool_age_hours === null ? 'age unknown' : `${age(c.pool_age_hours)} old`}
                </Text>
                {c.listed ? <Pill label="On CoinGecko" /> : null}
              </View>
            }
            label={`${c.name ?? c.symbol}, ${ellipsify(c.mint, 6)}. Liquidity ${
              c.liquidity_usd === null ? 'unknown' : usd(c.liquidity_usd)
            }. Pool ${c.pool_age_hours === null ? 'age unknown' : `${age(c.pool_age_hours)} old`}.${
              c.listed ? ' On CoinGecko.' : ''
            }`}
            chevron
            onPress={() => router.push({ pathname: '/card/[token]', params: { token: c.mint } })}
          />
        ))}
      </Group>
      <Attribution />
    </View>
  )
}

/** Centered empty / error state: icon, title, words, one action. */
export function StateView({
  icon,
  tone = 'neutral',
  title,
  text,
  action,
  testID,
  children,
}: {
  icon: IconName
  tone?: Tone
  title: string
  text: string
  action?: ReactNode
  testID?: string
  children?: ReactNode
}) {
  return (
    <View style={styles.state} testID={testID}>
      <IconTile icon={icon} tone={tone} size={64} />
      <Text style={[type.title2, { textAlign: 'center' }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[type.body, { textAlign: 'center', color: color.ink2 }]}>{text}</Text>
      {action ? <View style={{ alignSelf: 'stretch', marginTop: space.s }}>{action}</View> : null}
      {children}
    </View>
  )
}

/** Placeholder shapes while the facts load. */
export function CardSkeleton() {
  const [pulse] = useState(() => new Animated.Value(0.5))
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [pulse])
  const block = (h: number, w: number | `${number}%` = '100%', r: number = radius.chip) => (
    <View style={{ backgroundColor: color.surfaceMuted, borderRadius: r, height: h, width: w }} />
  )
  return (
    <Animated.View
      style={{ gap: space.xxl, opacity: pulse }}
      testID="card-loading"
      accessible
      accessibilityLabel="Loading facts…"
      accessibilityLiveRegion="polite"
    >
      <View style={styles.hero}>
        <View style={{ flexDirection: 'row', gap: space.l, alignItems: 'center' }}>
          {block(56, 56, radius.full)}
          <View style={{ flex: 1, gap: space.s }}>
            {block(26, '50%')}
            {block(16, '35%')}
          </View>
        </View>
        {block(40)}
      </View>
      <View style={styles.grid}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.metric, { gap: space.s }]}>
            {block(12, '50%')}
            {block(24, '70%')}
          </View>
        ))}
      </View>
      <Text style={[type.footnote, { textAlign: 'center' }]}>Loading facts…</Text>
    </Animated.View>
  )
}

export function RetryButton({ retrying, onPress }: { retrying: boolean; onPress: () => void }) {
  return (
    <Button
      title={retrying ? 'Retrying…' : 'Retry'}
      icon="refresh"
      busy={retrying}
      onPress={onPress}
      testID="card-retry"
    />
  )
}

const styles = StyleSheet.create({
  hero: { backgroundColor: color.surface, borderRadius: radius.sheet, gap: space.l, padding: space.xl },
  address: {
    alignItems: 'center',
    backgroundColor: color.canvas,
    borderRadius: radius.chip,
    flexDirection: 'row',
    gap: space.s,
    minHeight: 44,
    overflow: 'hidden',
    paddingHorizontal: space.m,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m },
  metric: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    flexBasis: '47%',
    flexGrow: 1,
    gap: space.xs,
    padding: space.l,
  },
  state: { alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingTop: space.x4 },
})

/** Refresh beside the facts' age: a button once the facts are 10 min old, otherwise how long until then. */
function RefreshControl({ refresh }: { refresh: CardRefresh }) {
  const wait = refresh.wait ?? 0
  if (refresh.busy) {
    return <Text style={[type.footnote, { color: color.ink2 }]}>Refreshing…</Text>
  }
  if (wait > 0) {
    return (
      <Text style={[type.footnote, { color: color.ink3 }]} testID="card-refresh-wait">
        {waitLabel(wait)}
      </Text>
    )
  }
  return (
    <Pressable
      onPress={refresh.onPress}
      accessibilityRole="button"
      accessibilityLabel="Refresh facts"
      testID="card-refresh"
      hitSlop={12}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
    >
      <Icon name="refresh" size={16} color={color.accent} />
      <Text style={[type.footnote, { color: color.accent, fontWeight: '600' }]}>Refresh</Text>
    </Pressable>
  )
}
