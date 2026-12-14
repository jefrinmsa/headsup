// Focus, Android resume and native events can overlap. A late read must never undo a newer result.
export function watchReader<T>(read: () => Promise<T>, apply: (rows: T) => void) {
  let revision = 0
  function invalidate() {
    revision++
  }
  async function refresh() {
    const request = ++revision
    try {
      const rows = await read()
      if (request === revision) apply(rows)
    } catch {
      // Keep the last saved facts visible. A later event or resume can retry.
    }
  }
  return { refresh, invalidate }
}
