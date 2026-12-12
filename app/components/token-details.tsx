// Details (FR-A11): 24 hourly closes, top pools, liquidity removals. Facts only, with attribution.
import { useQuery } from '@tanstack/react-query'
import { Linking, StyleSheet, Text, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { Button, Callout, Card, Group, Row } from '@/components/ui'
import { color, radius, space, type } from '@/constants/theme'
import { priceText } from '@/lib/facts'
import { pct, usd } from '@/lib/format'
import { requestWorker } from '@/lib/prototype-six-api'
import { timeAgoInline } from '@/utils/time'

type Details = {
  pools: { address: string; name: string | null; dex: string | null; liquidity_usd: number | null }[]
  candles: { at: number; close: number }[] | null
  liquidity_events: 'unavailable' | 'error' | { at: string; tx: string; usd: number | null }[]
  fetched_at: string
}

const CHART_H = 120

export function TokenDetails({ mint }: { mint: string }) {
  const query = useQuery({
    queryKey: ['token-details', mint],
    queryFn: () => requestWorker<Details>(`/v1/token/${mint}/details`),
    retry: false,
    staleTime: 60_000,
  })
  if (query.isPending)
    return (
      <Card testID="token-details">
        <Text style={type.subhead} accessibilityLiveRegion="polite">
          Loading token details…
        </Text>
      </Card>
    )
  if (!query.data)
    return (
      <View style={{ gap: space.m }} testID="token-details">
        <Callout tone="critical" title="Couldn't load details">
          Check your connection and try again.
        </Callout>
        <Button kind="tonal" icon="refresh" title="Retry details" onPress={() => query.refetch()} />
      </View>
    )

  const data = query.data
  const candles = data.candles ?? []
  const values = candles.map((c) => c.close)
  const min = values.length ? Math.min(...values) : 0
  const max = values.length ? Math.max(...values) : 0
  const first = candles[0]
  const last = candles.at(-1)
  const change = first && last && first.close > 0 ? ((last.close - first.close) / first.close) * 100 : null
  const events = data.liquidity_events

  return (
    <View style={{ gap: space.xxl }} testID="token-details">
      <Card>
        <Text style={type.label}>Price, last 24 hours</Text>
        {last ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
              <Text style={type.title}>{priceText(last.close)}</Text>
              {change !== null ? <Text style={[type.callout, { color: color.ink2 }]}>{pct(change, true)}</Text> : null}
            </View>
            <View
              accessible
              accessibilityLabel={`Hourly close chart. ${candles.length} points. Lowest ${priceText(min)}, highest ${priceText(max)}, latest ${priceText(last.close)}`}
              style={styles.chart}
            >
              {candles.map((c, i) => (
                <View
                  key={c.at}
                  style={[
                    styles.bar,
                    {
                      height: max === min ? CHART_H / 2 : 6 + ((CHART_H - 6) * (c.close - min)) / (max - min),
                      backgroundColor: i === candles.length - 1 ? color.accent : '#B9C0F2',
                    },
                  ]}
                />
              ))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={type.footnote}>Low {priceText(min)}</Text>
              <Text style={type.footnote}>High {priceText(max)}</Text>
            </View>
          </>
        ) : (
          <Text style={type.subhead}>Hourly prices are unavailable for this pool.</Text>
        )}
      </Card>

      <Group label="Top pools by liquidity">
        {data.pools.length ? (
          data.pools.map((p) => (
            <Row
              key={p.address}
              title={p.name ?? p.address}
              subtitle={p.dex ?? 'Unknown DEX'}
              icon="layers"
              value={p.liquidity_usd === null ? 'Unknown' : usd(p.liquidity_usd)}
            />
          ))
        ) : (
          <Row title="No pools found." icon="layers" />
        )}
      </Group>

      <Group label="Liquidity removals, top pool">
        {events === 'unavailable' ? (
          <Row title="Not available for this DEX." icon="info" />
        ) : events === 'error' ? (
          <Row title="Could not load liquidity removals." icon="cloud_off" />
        ) : events.length === 0 ? (
          <Row title="No removals returned in the last 24 hours." icon="check" />
        ) : (
          events
            .slice(0, 5)
            .map((e) => (
              <Row
                key={e.tx + e.at}
                title={e.usd === null ? 'Withdrawal' : `${usd(e.usd)} removed`}
                subtitle={new Date(e.at).toLocaleString()}
                icon="water_drop"
                chevron
                hint="Opens the transaction on Solana Explorer"
                onPress={() => Linking.openURL(`https://explorer.solana.com/tx/${e.tx}`)}
              />
            ))
        )}
      </Group>

      <View style={{ alignItems: 'center' }}>
        <Text style={type.footnote}>Fetched {timeAgoInline(Date.parse(data.fetched_at))}</Text>
        <Attribution />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  chart: { alignItems: 'flex-end', flexDirection: 'row', gap: 3, height: CHART_H, marginVertical: space.s },
  bar: { borderRadius: radius.full, flex: 1, minHeight: 6 },
})
