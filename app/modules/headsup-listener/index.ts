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

type HeadsUpListenerNative = {
  getStatus(): Promise<ListenerStatus>
  openNotificationAccessSettings(): void
  openAppDetailsSettings(): void
  getChatApps(): Promise<ChatApp[]>
  setAllowlist(packages: string[]): Promise<void>
  setConfig(workerUrl: string, wallet: string | null, personalise: boolean): Promise<void>
  getMentions(limit: number): Promise<Mention[]>
  getNetworkLog(limit: number): Promise<NetworkLogEntry[]>
  fetchCard(token: string): Promise<RawCardResponse>
  dismissCard(token: string): void
  postTestNotification(): Promise<boolean>
  logRequest(method: 'GET' | 'POST', path: string, query: string, status: number): Promise<void>
  clearData(): Promise<void>
  addListener(event: 'onMention', listener: (m: Mention) => void): EventSubscription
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
  fetchCard: (token: string) => native.fetchCard(token),
  dismissCard: (token: string) => native.dismissCard(token),
  /** Posts the sample chat message (WIF mint). false = notifications are blocked, nothing posted. */
  postTestNotification: () => native.postTestNotification(),
  /** Adds a JS-side request to the on-device network log (Activity). Paths and addresses only. */
  logRequest: (method: 'GET' | 'POST', path: string, query: string, status: number) =>
    native.logRequest(method, path, query, status),
  clearData: () => native.clearData(),
  onMention: (cb: (m: Mention) => void): EventSubscription => native.addListener('onMention', cb),
  onCard: (cb: (c: CardEvent) => void): EventSubscription => native.addListener('onCard', cb),
}
