// Card screen (FR-A4, FR-A8): opened from a card notification (headsup://card/<token>) or from Home.
// Shows facts, never verdicts. "Data by CoinGecko API" on every state that shows data.
import { useQuery } from '@tanstack/react-query'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Button, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { appStyles } from '@/constants/app-styles'
import { age, pct, usd } from '@/lib/format'
import { Attribution } from '@/components/attribution'
import { Btn } from '@/components/ui'
import { useCardPreferences } from '@/components/card-preferences'
import { ExitSheet } from '@/components/exit-sheet'
import { TokenDetails } from '@/components/token-details'
import { decimalAmount, USDC } from '@/lib/exit'
import { useNetwork } from '@/features/network/use-network'
import { WatchSheet } from '@/components/watch-sheet'
import { getWatchlist, type WatchEntry } from '@/lib/storage'
import { canWatch } from '@/lib/watch'
import { type Card, type Candidates, fetchCard, normaliseToken, type WorkerResult } from '@/lib/worker'
import { nativeTransport } from '@/lib/worker-transport'
import { ellipsify } from '@/utils/ellipsify'
import { HeadsUpListener } from '@/modules/headsup-listener'

export default function CardScreen() {
  const params = useLocalSearchParams<{ token?: string; action?: string }>()
  const token = normaliseToken(params.token)
  const { wallet, ready } = useCardPreferences()
  const { chain } = useNetwork()
  const [exitOpen, setExitOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [watchOpen, setWatchOpen] = useState(false)
  const [watching, setWatching] = useState<WatchEntry | null>(null)
  const autoOpened = useRef(false)

  const loadWatching = useCallback(() => {
    if (token === null) return
    getWatchlist()
      .then((l) => setWatching(l.find((e) => e.mint === token) ?? null))
      .catch(() => undefined)
  }, [token])
  useEffect(loadWatching, [loadWatching])

  // FR-C5: the card notification goes away however the screen was opened (body tap, action button, Home).
  useEffect(() => {
    if (token !== null && Platform.OS === 'android') HeadsUpListener.dismissCard(token)
  }, [token])

  const query = useQuery<WorkerResult>({
    queryKey: ['card', token, wallet],
    queryFn: () => fetchCard(token as string, nativeTransport),
    enabled: token !== null && ready, // T18: an invalid link sends no request
    staleTime: 60_000,
    retry: false,
  })

  // The notification's Watch action (headsup://card/<mint>?action=watch) opens the Watch sheet once the facts are in.
  // The wallet still asks before anything is signed.
  const card = ready && query.data?.type === 'card' ? query.data : null
  useEffect(() => {
    if (params.action === 'exit' && card && !autoOpened.current) {
      autoOpened.current = true
      setExitOpen(true)
    }
  }, [params.action, card])
  useEffect(() => {
    if (params.action === 'watch' && chain === 'solana:devnet' && card && canWatch(card.token) && !autoOpened.current) {
      autoOpened.current = true
      setWatchOpen(true)
    }
  }, [params.action, card, chain])

  const title = token === null ? 'Invalid token' : token.startsWith('$') ? token : ellipsify(token, 4)

  return (
    <SafeAreaView style={appStyles.screen} edges={['bottom', 'left', 'right']}>
      <Stack.Screen options={{ title }} />
      <ScrollView contentContainerStyle={[appStyles.stack, styles.pad]}>
        {token === null ? (
          <Invalid />
        ) : query.isPending || !ready ? (
          <View style={styles.center} testID="card-loading">
            <ActivityIndicator />
            <Text>Loading facts…</Text>
          </View>
        ) : (
          <Result
            result={query.data ?? { type: 'error', token, message: "Couldn't load facts", retryAfterS: null }}
            onRetry={() => query.refetch()}
            retrying={query.isFetching}
            watching={watching}
            onWatch={() => setWatchOpen(true)}
            watchAvailable={chain === 'solana:devnet'}
          />
        )}
        {card ? (
          <>
            {card.held ? (
              <Text testID="card-held">
                You hold {decimalAmount(card.held.amount_raw, card.held.decimals)} {card.symbol ?? 'tokens'}
                {card.held.value_usd !== null ? ' · ' + usd(card.held.value_usd) : ''}
              </Text>
            ) : null}
            <Btn
              kind="secondary"
              title={detailsOpen ? 'Hide details' : 'Details'}
              testID="token-details-toggle"
              onPress={() => setDetailsOpen(!detailsOpen)}
            />
            {detailsOpen ? <TokenDetails mint={card.token} /> : null}
            {card.token !== USDC ? (
              <Btn kind="secondary" title="Exit to USDC" testID="card-exit" onPress={() => setExitOpen(true)} />
            ) : null}
          </>
        ) : null}
      </ScrollView>
      {card && exitOpen ? (
        <ExitSheet
          key={card.token + ':' + (wallet ?? '')}
          card={card}
          close={() => setExitOpen(false)}
          onSwapped={() => {
            void query.refetch()
          }}
        />
      ) : null}
      {card && chain === 'solana:devnet' && canWatch(card.token) ? (
        <WatchSheet
          visible={watchOpen}
          onClose={() => setWatchOpen(false)}
          mint={card.token}
          symbol={card.symbol}
          name={card.name}
          onWatched={loadWatching}
        />
      ) : null}
    </SafeAreaView>
  )
}

function Result({
  result,
  onRetry,
  retrying,
  watching,
  onWatch,
  watchAvailable,
}: {
  result: WorkerResult
  onRetry: () => void
  retrying: boolean
  watching: WatchEntry | null
  onWatch: () => void
  watchAvailable: boolean
}) {
  switch (result.type) {
    case 'card':
      return <CardView card={result} watching={watching} onWatch={onWatch} watchAvailable={watchAvailable} />
    case 'candidates':
      return <CandidatesView data={result} />
    case 'unknown':
      return (
        <View style={appStyles.stack} testID="card-unknown">
          <Text style={appStyles.title}>No market data</Text>
          <Text>{result.message}</Text>
          <Attribution />
        </View>
      )
    case 'error':
      return (
        <View style={appStyles.stack} testID="card-error">
          <Text style={appStyles.title}>Couldn&apos;t load facts</Text>
          <Text>
            {result.retryAfterS
              ? `The data service is busy. Try again in ${result.retryAfterS} s.`
              : 'Check your connection and try again.'}
          </Text>
          <Button title={retrying ? 'Retrying…' : 'Retry'} disabled={retrying} onPress={onRetry} testID="card-retry" />
        </View>
      )
    case 'invalid':
      return <Invalid />
  }
}

function Invalid() {
  return (
    <View style={appStyles.stack} testID="card-invalid">
      <Text style={appStyles.title}>Invalid token</Text>
      <Text>This link doesn&apos;t contain a Solana token address or a $TICKER, so nothing was looked up.</Text>
      <Button title="Go home" onPress={() => router.replace('/')} />
    </View>
  )
}

const yesNo = (v: boolean | null) => (v === null ? 'Unknown' : v ? 'Yes' : 'No')

function CardView({
  card,
  watching,
  onWatch,
  watchAvailable,
}: {
  card: Card
  watching: WatchEntry | null
  onWatch: () => void
  watchAvailable: boolean
}) {
  const f = card.facts
  const rows: [string, string][] = [
    ['Liquidity', f.liquidity_usd === null ? 'Unknown' : usd(f.liquidity_usd)],
    ['Pool age', f.pool_age_hours === null ? 'Unknown' : age(f.pool_age_hours)],
    [
      'Price',
      f.price_usd === null ? 'Unknown' : f.price_usd >= 0.01 ? usd(f.price_usd) : `$${f.price_usd.toPrecision(3)}`,
    ],
    ['24 h change', f.change_24h_pct === null ? 'Unknown' : pct(f.change_24h_pct, true)],
    ['Issuer can mint more', yesNo(f.mint_authority)],
    ['Issuer can freeze', yesNo(f.freeze_authority)],
    ['Top 10 holders own', f.top10_pct === null ? 'Unknown' : pct(f.top10_pct)],
    ['Honeypot flag', f.honeypot === 'yes' ? 'Flagged' : f.honeypot === 'no' ? 'Not flagged' : 'Unknown'],
    ['Trading pools', String(f.pools_count)],
  ]
  return (
    <View style={appStyles.stack} testID="card-facts">
      <Text style={appStyles.title} accessibilityRole="header">
        {card.symbol ? `$${card.symbol}` : ellipsify(card.token, 6)}
        {card.name ? <Text style={styles.muted}> · {card.name}</Text> : null}
      </Text>
      <Text selectable style={styles.mono}>
        {card.token}
      </Text>
      {card.held && (
        <Text style={{ fontWeight: 'bold' }}>
          You hold {card.held.value_usd === null ? 'this token' : usd(card.held.value_usd)}
        </Text>
      )}
      <View style={appStyles.card}>
        {card.lines.map((line) => (
          <Text key={line} style={styles.line}>
            • {line}
          </Text>
        ))}
      </View>
      <View style={appStyles.card}>
        {rows.map(([k, v]) => (
          <View key={k} style={styles.row} accessible accessibilityLabel={`${k}: ${v}`}>
            <Text style={styles.muted}>{k}</Text>
            <Text>{v}</Text>
          </View>
        ))}
      </View>
      <Attribution />
      {watchAvailable && canWatch(card.token) ? (
        <View style={{ gap: 4 }}>
          {watching ? (
            <Text style={appStyles.textSuccess} testID="card-watching">
              Watching since {new Date(watching.at).toLocaleString()}
            </Text>
          ) : null}
          <Btn
            testID="card-watch"
            kind={watching ? 'secondary' : 'primary'}
            title={watching ? 'Watch again' : 'Watch'}
            onPress={onWatch}
            hint="Saves this token to your watch list with a note signed by your wallet on Solana devnet"
          />
        </View>
      ) : null}
    </View>
  )
}

function CandidatesView({ data }: { data: Candidates }) {
  const n = data.candidates.length
  return (
    <View style={appStyles.stack} testID="card-candidates">
      <Text style={appStyles.title}>
        {n} token{n === 1 ? '' : 's'} called {data.token}
      </Text>
      <Text style={styles.muted}>
        Several tokens can share a name. Pick the one you mean: Heads Up never picks for you.
      </Text>
      {data.candidates.map((c) => (
        <Pressable
          key={c.mint}
          testID="candidate-row"
          style={({ pressed }) => [appStyles.card, styles.candidate, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/card/[token]', params: { token: c.mint } })}
        >
          <Text style={{ fontWeight: 'bold' }}>
            {c.name ?? c.symbol} {c.listed ? <Text style={appStyles.textSuccess}>· On CoinGecko</Text> : null}
          </Text>
          <Text style={styles.mono}>{ellipsify(c.mint, 6)}</Text>
          <Text>
            Liquidity {c.liquidity_usd === null ? 'unknown' : usd(c.liquidity_usd)} · Pool{' '}
            {c.pool_age_hours === null ? 'age unknown' : `${age(c.pool_age_hours)} old`}
          </Text>
        </Pressable>
      ))}
      <Attribution />
    </View>
  )
}

const styles = StyleSheet.create({
  candidate: { gap: 2, padding: 8 },
  center: { alignItems: 'center', gap: 8, paddingVertical: 32 },
  line: { paddingVertical: 2 },
  mono: { color: '#555', fontFamily: 'monospace', fontSize: 12 },
  muted: { color: '#666' },
  pad: { paddingVertical: 12 },
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
})
