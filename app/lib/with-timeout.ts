// React Native's HTTP client waits forever by default, so a stalled connection would leave a spinner on screen.

/** Runs `work` with a signal that aborts after `ms`. Pass the signal to fetch and read the body inside `work`. */
export async function withTimeout<T>(ms: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const c = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      c.abort()
      reject(new Error('timeout'))
    }, ms)
  })
  try {
    return await Promise.race([work(c.signal), late])
  } finally {
    clearTimeout(timer)
  }
}
