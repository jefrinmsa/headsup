// JS API for the native listener module (TRD §4.1). Android only.
// The native side never sends notification text: only tokens, source packages and timings.
import { type EventSubscription, requireNativeModule } from 'expo-modules-core'

export type ListenerStatus = {
  listenerEnabled: boolean
  listenerConnected: boolean
  notificationsAllowed: boolean
  sdkInt: number
  hiddenPreviewApps: string[]
  debugBuild: boolean
}

export type ChatApp = { packageName: string; label: string; installed: boolean; enabled: boolean }

export type CardStatus = 'pending' | 'queued' | 'card' | 'candidates' | 'unknown' | 'error'

export type Mention = {
  id: number
  token: string
  sourcePackage: string
  detectedAt: number
  cardStatus: CardStatus
  cardLatencyMs?: number | null
}

/** Sent when the native pipeline finished a card (fetched, notified if allowed, recorded). */
export type CardEvent = {
  id: number
  token: string
  cardStatus: CardStatus
  cardLatencyMs: number
  notified: boolean
}

/** Raw Worker answer for the card screen. status 0 = no response; 400 without a request = invalid token. */
export type RawCardResponse = { status: number; body: string | null }

export type NetworkLogEntry = {
  id: number
  at: number
  method: 'GET' | 'POST'
  path: string
  query: string
  status: number
}

/** Public token facts a watch compares (a subset of the Worker card's `facts`). */
export type WatchFacts = {
  liquidityUsd: number | null
  priceUsd: number | null
  mintAuthority: boolean | null
  freezeAuthority: boolean | null
  top10Pct: number | null
}

/** FR-A13: one watched token as the native background check sees it. */
export type NativeWatch = {
  mint: string
  symbol: string | null
  watchedAt: number
  /** Facts when you watched (null until the first check for a watch synced without them). */
  base: WatchFacts | null
  /** Facts at the latest check. */
  last: WatchFacts | null
  attemptedAt?: number | null
  checkedAt: number | null
  /** When the Worker fetched those facts from CoinGecko (cards are cached up to an hour). */
  dataAt: number | null
  /** Changes that hold now, in the same words as the alert. */
  changes: string[]
}

export type WatchCheckResult = { busy: boolean; checked: number; alerts: number; watches: NativeWatch[] }

type HeadsUpListenerNative = {
  getStatus(): Promise<ListenerStatus>
  openNotificationAccessSettings(): void
  openAppDetailsSettings(): void
  getChatApps(): Promise<ChatApp[]>
  setAllowlist(packages: string[]): Promise<void>
  setConfig(workerUrl: string, wallet: string | null, personalise: boolean): Promise<void>
  getMentions(limit: number): Promise<Mention[]>
  getNetworkLog(limit: number): Promise<NetworkLogEntry[]>
  fetchCard(token: string, refresh?: boolean): Promise<RawCardResponse>
  dismissCard(token: string): void
  postTestNotification(): Promise<boolean>
  logRequest(method: 'GET' | 'POST', path: string, query: string, status: number): Promise<void>
  clearData(): Promise<void>
  setWatch(mint: string, symbol: string | null, watchedAt: number, baseJson: string | null): Promise<void>
  removeWatch(mint: string): Promise<void>
  syncWatches(json: string): Promise<void>
  getWatches(): Promise<NativeWatch[]>
  checkWatchesNow(): Promise<WatchCheckResult>
  addListener(event: 'onMention', listener: (m: Mention) => void): EventSubscription
  addListener(event: 'onWatchUpdate', listener: () => void): EventSubscription
  addListener(event: 'onCard', listener: (c: CardEvent) => void): EventSubscription
}

const native = requireNativeModule<HeadsUpListenerNative>('HeadsUpListener')

export const HeadsUpListener = {
  getStatus: () => native.getStatus(),
  openNotificationAccessSettings: () => native.openNotificationAccessSettings(),
  openAppDetailsSettings: () => native.openAppDetailsSettings(),
  getChatApps: () => native.getChatApps(),
  setAllowlist: (packages: string[]) => native.setAllowlist(packages),
  setConfig: (cfg: { workerUrl: string; wallet?: string | null; personalise: boolean }) =>
    native.setConfig(cfg.workerUrl, cfg.wallet ?? null, cfg.personalise),
  getMentions: (limit = 50) => native.getMentions(limit),
  getNetworkLog: (limit = 50) => native.getNetworkLog(limit),
  fetchCard: (token: string, refresh?: boolean) => (refresh ? native.fetchCard(token, true) : native.fetchCard(token)),
  dismissCard: (token: string) => native.dismissCard(token),
  /** Posts the sample chat message (WIF mint). false = notifications are blocked, nothing posted. */
  postTestNotification: () => native.postTestNotification(),
  /** Adds a JS-side request to the on-device network log (Activity). Paths and addresses only. */
  logRequest: (method: 'GET' | 'POST', path: string, query: string, status: number) =>
    native.logRequest(method, path, query, status),
  clearData: () => native.clearData(),
  /**
   * FR-A13: start re-checking a watched token in the background. `base` is the card's `facts` when the
   * user watched (snake_case, as the Worker sends them); null keeps an existing baseline.
   */
  setWatch: (w: { mint: string; symbol: string | null; at: number; base: Record<string, unknown> | null }) =>
    native.setWatch(w.mint, w.symbol, w.at, w.base ? JSON.stringify(w.base) : null),
  removeWatch: (mint: string) => native.removeWatch(mint),
  /** Makes the background check follow the app's watch list (adds missing, removes the rest). */
  syncWatches: (list: { mint: string; symbol: string | null; at: number }[]) =>
    native.syncWatches(JSON.stringify(list.map(({ mint, symbol, at }) => ({ mint, symbol, at })))),
  getWatches: () => native.getWatches(),
  /** Checks every watch now, posts alerts for new changes, returns the updated watches. */
  checkWatchesNow: () => native.checkWatchesNow(),
  onMention: (cb: (m: Mention) => void): EventSubscription => native.addListener('onMention', cb),
  onWatchUpdate: (cb: () => void): EventSubscription => native.addListener('onWatchUpdate', cb),
  onCard: (cb: (c: CardEvent) => void): EventSubscription => native.addListener('onCard', cb),
}
