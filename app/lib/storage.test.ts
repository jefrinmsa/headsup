import AsyncStorage from '@react-native-async-storage/async-storage'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  addToWatchlist,
  clearLocalData,
  getPersonalise,
  getWatchlist,
  isOnboarded,
  removeFromWatchlist,
  setOnboarded,
  setPersonalise,
  type WatchEntry,
} from './storage'

const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const entry = (mint: string, at: number): WatchEntry => ({
  mint,
  symbol: null,
  name: null,
  signature: `sig${at}`,
  status: 'confirmed',
  at,
})

describe('storage', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
  })

  it('remembers onboarding and the personalise switch', async () => {
    expect(await isOnboarded()).toBe(false)
    await setOnboarded(true)
    expect(await isOnboarded()).toBe(true)
    await setOnboarded(false)
    expect(await isOnboarded()).toBe(false)
    expect(await getPersonalise()).toBe(false)
    await setPersonalise(true)
    expect(await getPersonalise()).toBe(true)
  })

  it('keeps one row per mint, newest first, and survives junk', async () => {
    await addToWatchlist(entry(WIF, 1))
    await addToWatchlist(entry(BONK, 2))
    await addToWatchlist(entry(WIF, 3))
    expect((await getWatchlist()).map((e) => [e.mint, e.at])).toEqual([
      [WIF, 3],
      [BONK, 2],
    ])
    await removeFromWatchlist(BONK)
    expect((await getWatchlist()).map((e) => e.mint)).toEqual([WIF])
    await AsyncStorage.setItem('headsup:watchlist:v1', '{not json')
    expect(await getWatchlist()).toEqual([])
    await AsyncStorage.setItem('headsup:watchlist:v1', JSON.stringify([{ mint: 1 }, entry(WIF, 4)]))
    expect((await getWatchlist()).map((e) => e.at)).toEqual([4])
  })

  it('clearLocalData forgets the watch list but not onboarding', async () => {
    await setOnboarded(true)
    await addToWatchlist(entry(WIF, 1))
    await clearLocalData()
    expect(await getWatchlist()).toEqual([])
    expect(await isOnboarded()).toBe(true)
  })
})
