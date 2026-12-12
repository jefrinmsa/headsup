// Card screen (FR-A4, FR-A8): opened from a card notification (headsup://card/<token>) or from Home.
// Shows facts, never verdicts. "Data by CoinGecko API" on every state that shows data.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import {
  CandidatesView,
  CardSkeleton,
  CardView,
  type CardRefresh,
  RetryButton,
  StateView,
} from '@/components/card-view'
import { useCardPreferences } from '@/components/card-preferences'
import { ExitSheet } from '@/components/exit-sheet'
import { TokenDetails } from '@/components/token-details'
import { Button, Group, haptic, Row, Screen } from '@/components/ui'
import { WatchSheet } from '@/components/watch-sheet'
import { space } from '@/constants/theme'
import { useNetwork } from '@/features/network/use-network'
import { refreshNote, refreshWait } from '@/lib/card-refresh'
import { EXIT_OUTPUTS, exitOutputs } from '@/lib/exit'
import { getWatchlist, removeFromWatchlist, type WatchEntry } from '@/lib/storage'
import { canWatch } from '@/lib/watch'
import { fetchCard, normaliseToken, type WorkerResult } from '@/lib/worker'
import { nativeTransport } from '@/lib/worker-transport'
import { HeadsUpListener } from '@/modules/headsup-listener'
import { ellipsify } from '@/utils/ellipsify'

export default function CardScreen() {
  const params = useLocalSearchParams<{ token?: string; action?: string }>()
  const token = normaliseToken(params.token)
  const { wallet, ready } = useCardPreferences()
  const { chain } = useNetwork()
  const [exitOpen, setExitOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [watchOpen, setWatchOpen] = useState(false)
  const [watching, setWatching] = useState<WatchEntry | null>(null)
  const autoOpened = useRef(false)
  const queryClient = useQueryClient()
  // C4: re-render every 30 s so the facts' age and the Refresh button keep up with the clock.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])
  const [refreshing, setRefreshing] = useState(false)
  const [refreshResult, setRefreshResult] = useState<CardRefresh['note']>(null)

  const loadWatching = useCallback(() => {
    if (token === null) return
    getWatchlist()
      .then((l) => setWatching(l.find((e) => e.mint === token) ?? null))
      .catch(() => undefined)
  }, [token])
  useEffect(loadWatching, [loadWatching])

  async function stopWatching(mint: string) {
    setRemoving(true)
    try {
      if (Platform.OS === 'android') await HeadsUpListener.removeWatch(mint)
      await removeFromWatchlist(mint)
      setWatching((entry) => (entry?.mint === mint ? null : entry))
    } catch {
      Alert.alert("Couldn't finish removing this Watch", 'Please try again.')
    } finally {
      setRemoving(false)
    }
  }

  function confirmStop(entry: WatchEntry) {
    Alert.alert(
      'Stop watching ' + (entry.symbol ? '$' + entry.symbol : ellipsify(entry.mint, 6)) + '?',
      'This phone will stop checking the token and remove it from Watching. The public devnet note will remain.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Stop watching', style: 'destructive', onPress: () => void stopWatching(entry.mint) },
      ],
    )
  }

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

  const refresh = useCallback(async () => {
    if (!card || refreshing) return
    setRefreshing(true)
    setRefreshResult(null)
    const before = card.fetchedAt
    const r = await fetchCard(card.token, nativeTransport, { refresh: true })
    if (r.type === 'card') queryClient.setQueryData(['card', token, wallet], r)
    const note = refreshNote(before, r)
    haptic(note.tone === 'positive' ? 'success' : 'warning')
    setRefreshResult(note)
    setNow(Date.now())
    setRefreshing(false)
  }, [card, refreshing, queryClient, token, wallet])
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

  const title =
    token === null
      ? 'Invalid token'
      : card?.symbol
        ? `$${card.symbol}`
        : token.startsWith('$')
          ? token
          : ellipsify(token, 4)
  const watchAvailable = !!card && chain === 'solana:devnet' && canWatch(card.token)
  const result: WorkerResult | null =
    token === null
      ? null
      : query.isPending || !ready
        ? null
        : (query.data ?? { type: 'error', token, message: "Couldn't load facts", retryAfterS: null })

  return (
    <Screen
      footer={
        watchAvailable ? (
          <Button
            testID="card-watch"
            disabled={removing}
            kind={watching ? 'tonal' : 'filled'}
            icon={watching ? 'bookmark_added' : 'bookmark'}
            title={watching ? 'Watch again' : 'Watch'}
            onPress={() => setWatchOpen(true)}
            hint="Saves this token to your watch list with a note signed by your wallet on Solana devnet"
            style={{ flex: 1 }}
          />
        ) : undefined
      }
    >
      <Stack.Screen options={{ title }} />
      {token === null ? (
        <Invalid />
      ) : result === null ? (
        <CardSkeleton />
      ) : result.type === 'card' ? (
        <>
          <CardView
            card={result}
            watching={watching}
            refresh={{
              wait: refreshWait(result.fetchedAt, now),
              busy: refreshing,
              onPress: () => void refresh(),
              note: refreshResult,
            }}
          />
          <Group label="More">
            <Row
              testID="token-details-toggle"
              title={detailsOpen ? 'Hide details' : 'Details'}
              subtitle="Hourly price, top pools, liquidity removals"
              icon="show_chart"
              iconTone="accent"
              trailing={null}
              chevron={false}
              onPress={() => setDetailsOpen(!detailsOpen)}
              label={detailsOpen ? 'Hide details' : 'Details: hourly price, top pools, liquidity removals'}
            />
            {exitOutputs(result.token).length > 0 ? (
              <Row
                testID="card-exit"
                title={`Exit to ${exitOutputs(result.token)
                  .map((o) => EXIT_OUTPUTS[o].symbol)
                  .join(' or ')}`}
                subtitle={chain === 'solana:mainnet' ? 'Swap with Jupiter on Solana Mainnet' : 'Needs Solana Mainnet'}
                icon="swap_horiz"
                iconTone="accent"
                chevron
                onPress={() => setExitOpen(true)}
              />
            ) : null}
          </Group>
          {detailsOpen ? <TokenDetails mint={result.token} /> : null}
        </>
      ) : result.type === 'candidates' ? (
        <CandidatesView data={result} />
      ) : result.type === 'unknown' ? (
        <StateView icon="search" title="No market data" text={result.message} testID="card-unknown">
          <Attribution />
        </StateView>
      ) : result.type === 'error' ? (
        <StateView
          icon="cloud_off"
          tone="critical"
          title="Couldn't load facts"
          text={
            result.retryAfterS
              ? `The data service is busy. Try again in ${result.retryAfterS} s.`
              : 'Check your connection and try again.'
          }
          action={<RetryButton retrying={query.isFetching} onPress={() => query.refetch()} />}
          testID="card-error"
        />
      ) : (
        <Invalid />
      )}
      {watching && watching.mint === token ? (
        <Button
          testID="stop-watching"
          title="Stop watching"
          kind="destructive"
          busy={removing}
          onPress={() => confirmStop(watching)}
        />
      ) : null}
      <View style={{ height: space.s }} />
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
      {card && watchAvailable ? (
        <WatchSheet
          visible={watchOpen}
          onClose={() => setWatchOpen(false)}
          mint={card.token}
          symbol={card.symbol}
          name={card.name}
          facts={card.facts}
          onWatched={loadWatching}
        />
      ) : null}
    </Screen>
  )
}

function Invalid() {
  return (
    <StateView
      icon="link"
      title="Invalid token"
      text="This link doesn't contain a Solana token address or a $TICKER, so nothing was looked up."
      action={<Button title="Go home" kind="tonal" icon="arrow_forward" onPress={() => router.replace('/')} />}
      testID="card-invalid"
    />
  )
}
