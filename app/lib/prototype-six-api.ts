import { withTimeout } from './with-timeout'
import { Platform } from 'react-native'
import { AppConfig } from '@/constants/app-config'
import { ExitError, type Request } from '@/lib/exit'
import { HeadsUpListener } from '@/modules/headsup-listener'

export const requestWorker: Request = async <T>(path: string, payload?: object) => {
  const barePath = path.split('?')[0]
  const method = payload ? 'POST' : 'GET'
  let status = 0
  try {
    return await withTimeout(barePath === '/v1/execute' ? 45000 : 15000, async (signal) => {
      const result = await fetch(AppConfig.workerUrl.replace(/\/$/, '') + path, {
        signal,
        method,
        headers: payload ? { 'content-type': 'application/json' } : undefined,
        body: payload ? JSON.stringify(payload) : undefined,
      })
      status = result.status
      const value = await result.json()
      if (!result.ok)
        throw new ExitError(
          value.error ?? 'unavailable',
          typeof value.signature === 'string' ? value.signature : undefined,
        )
      return value as T
    })
  } catch (error) {
    if (barePath === '/v1/execute' && !(error instanceof ExitError)) throw new ExitError('swap_status_unknown')
    throw error
  } finally {
    if (Platform.OS === 'android') void HeadsUpListener.logRequest(method, barePath, '', status).catch(() => undefined)
  }
}
