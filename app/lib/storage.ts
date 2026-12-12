// On-device app state in AsyncStorage: onboarding, settings and the Watch list (FR-A5).
// Nothing here leaves the phone.
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { SeekerStatus } from './seeker'

const K = {
  onboarded: 'headsup:onboarded:v1',
  personalise: 'headsup:personalise:v1',
  watchlist: 'headsup:watchlist:v1',
  seeker: 'headsup:seeker:v1',
} as const

export type WatchEntry = {
  mint: string
  symbol: string | null
  name: string | null
  signature: string
  status: 'confirmed' | 'sent'
  at: number
}

const MAX_WATCH = 100

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export async function isOnboarded(): Promise<boolean> {
  return (await AsyncStorage.getItem(K.onboarded)) === '1'
}

export async function setOnboarded(done: boolean): Promise<void> {
  if (done) await AsyncStorage.setItem(K.onboarded, '1')
  else await AsyncStorage.removeItem(K.onboarded)
}

/** Stored now, used from P6 (holdings on the card need the wallet address sent to the Worker). */
export async function getPersonalise(): Promise<boolean> {
  return (await AsyncStorage.getItem(K.personalise)) === '1'
}

export async function setPersonalise(on: boolean): Promise<void> {
  await AsyncStorage.setItem(K.personalise, on ? '1' : '0')
}

function isEntry(e: unknown): e is WatchEntry {
  const x = e as WatchEntry
  return !!x && typeof x.mint === 'string' && typeof x.signature === 'string' && typeof x.at === 'number'
}

/** Newest first. */
export async function getWatchlist(): Promise<WatchEntry[]> {
  const list = await readJson<unknown>(K.watchlist, [])
  return Array.isArray(list) ? list.filter(isEntry) : []
}

/** Adds or refreshes a token (one row per mint, newest first). */
export async function addToWatchlist(entry: WatchEntry): Promise<WatchEntry[]> {
  const rest = (await getWatchlist()).filter((e) => e.mint !== entry.mint)
  const next = [entry, ...rest].slice(0, MAX_WATCH)
  await AsyncStorage.setItem(K.watchlist, JSON.stringify(next))
  return next
}

export async function removeFromWatchlist(mint: string): Promise<WatchEntry[]> {
  const next = (await getWatchlist()).filter((e) => e.mint !== mint)
  await AsyncStorage.setItem(K.watchlist, JSON.stringify(next))
  return next
}

/** The last Seeker check answer (ADR-011), shown in Settings. Display only: the Worker decides the allowance. */
export async function getSeekerStatus(): Promise<SeekerStatus | null> {
  const s = await readJson<SeekerStatus | null>(K.seeker, null)
  return s && typeof s.address === 'string' && typeof s.seeker === 'boolean' ? s : null
}

export async function setSeekerStatus(s: SeekerStatus): Promise<void> {
  await AsyncStorage.setItem(K.seeker, JSON.stringify(s))
}

/** Activity → Clear data: forgets the watch list and Seeker answer (the memos stay on devnet: they are public). */
export async function clearLocalData(): Promise<void> {
  await AsyncStorage.multiRemove([K.watchlist, K.seeker])
}
