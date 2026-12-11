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
  clearData(): Promise<void>
  addListener(event: 'onMention', listener: (m: Mention) => void): EventSubscription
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
  clearData: () => native.clearData(),
  onMention: (cb: (m: Mention) => void): EventSubscription => native.addListener('onMention', cb),
}
