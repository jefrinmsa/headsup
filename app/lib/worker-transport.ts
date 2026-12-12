// Production transport for lib/worker.ts: the native CardFetcher (same OkHttp client and network log
// as the listener). Kept separate so lib/worker.ts stays free of native imports in unit tests.
import { HeadsUpListener } from '@/modules/headsup-listener'
import type { Transport } from '@/lib/worker'

export const nativeTransport: Transport = (token, opts) => HeadsUpListener.fetchCard(token, opts?.refresh)
