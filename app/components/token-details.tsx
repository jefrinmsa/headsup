import { useQuery } from '@tanstack/react-query'
import { Linking, Text, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { Btn, Section, ui } from '@/components/ui'
import { usd } from '@/lib/format'
import { requestWorker } from '@/lib/prototype-six-api'

type Details = {
  pools: { address: string; name: string | null; dex: string | null; liquidity_usd: number | null }[]
  candles: { at: number; close: number }[] | null
  liquidity_events: 'unavailable' | 'error' | { at: string; tx: string; usd: number | null }[]
  fetched_at: string
}

export function TokenDetails({ mint }: { mint: string }) {
  const query = useQuery({
    queryKey: ['token-details', mint],
    queryFn: () => requestWorker<Details>(`/v1/token/${mint}/details`),
    retry: false,
    staleTime: 60_000,
  })
  if (query.isPending) return <Text style={ui.body}>Loading token details…</Text>
  if (!query.data) return <Btn kind="secondary" title="Retry details" onPress={() => query.refetch()} />
  const data = query.data
  const candles = data.candles ?? []
  const values = candles.map((c) => c.close)
  const min = values.length ? Math.min(...values) : 0
  const max = values.length ? Math.max(...values) : 0
  const last = candles.at(-1)
  const formatPrice = (v: number) => (v >= 0.01 ? usd(v) : `$${v.toPrecision(3)}`)
  return (
    <Section title="Token details" testID="token-details">
      <Text style={ui.body}>Hourly USD close over the last 24 hours</Text>
      {last ? (
        <>
          <View
            accessible
            accessibilityLabel={`Hourly close chart. ${candles.length} points. Lowest ${formatPrice(min)}, highest ${formatPrice(max)}, latest ${formatPrice(last.close)}`}
            style={{ height: 72, flexDirection: 'row', gap: 3, alignItems: 'flex-end' }}
          >
            {candles.map((c) => (
              <View
                key={c.at}
                style={{
                  flex: 1,
                  minHeight: 3,
                  height: max === min ? 36 : 3 + (69 * (c.close - min)) / (max - min),
                  backgroundColor: '#38768e',
                }}
              />
            ))}
          </View>
          <Text style={ui.muted}>
            Low {formatPrice(min)} · High {formatPrice(max)} · Latest {formatPrice(last.close)}
          </Text>
        </>
      ) : (
        <Text style={ui.muted}>Hourly prices are unavailable for this pool.</Text>
      )}
      <Text style={ui.body}>Top pools by liquidity</Text>
      {data.pools.length ? (
        data.pools.map((p) => (
          <Text key={p.address} style={ui.muted}>
            {p.name ?? p.address} · {p.dex ?? 'Unknown DEX'} ·{' '}
            {p.liquidity_usd === null ? 'Unknown liquidity' : usd(p.liquidity_usd)}
          </Text>
        ))
      ) : (
        <Text style={ui.muted}>No pools found.</Text>
      )}
      <Text style={ui.body}>Liquidity removals from the top pool</Text>
      {data.liquidity_events === 'unavailable' ? (
        <Text style={ui.muted}>Not available for this DEX.</Text>
      ) : data.liquidity_events === 'error' ? (
        <Text style={ui.muted}>Could not load liquidity removals.</Text>
      ) : data.liquidity_events.length === 0 ? (
        <Text style={ui.muted}>No removals returned in the last 24 hours.</Text>
      ) : (
        data.liquidity_events
          .slice(0, 5)
          .map((e) => (
            <Btn
              key={e.tx + e.at}
              kind="secondary"
              title={`${e.usd === null ? 'Withdrawal' : usd(e.usd)} · ${new Date(e.at).toLocaleString()}`}
              onPress={() => Linking.openURL(`https://explorer.solana.com/tx/${e.tx}`)}
            />
          ))
      )}
      <Text style={ui.muted}>Fetched {new Date(data.fetched_at).toLocaleString()}</Text>
      <Attribution />
    </Section>
  )
}
