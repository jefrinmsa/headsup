import { describe, expect, it, vi } from 'vitest'

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }))
vi.mock('@/modules/headsup-listener', () => ({ HeadsUpListener: {} }))
vi.mock('@/constants/app-config', () => ({ AppConfig: { workerUrl: 'https://w.example/' } }))

const { fetchSkrName, parseSkrName, walletLabel } = await import('./skr-name')
const WALLET = '9dyywXoUhFYGcqbVgxSBTnYdWPiUeGWvLnUoTZ9Rjdmm'

describe('.skr names', () => {
  it('asks the Worker for the address and parses the answer', async () => {
    const urls: string[] = []
    const statuses: number[] = []
    const name = await fetchSkrName(
      WALLET,
      async (u) => (urls.push(u), new Response(JSON.stringify({ domain: 'alice.skr', primary: true }))),
      (s) => statuses.push(s),
    )
    expect(name).toEqual({ domain: 'alice.skr', primary: true })
    expect(urls).toEqual([`https://w.example/v1/skr/name?address=${WALLET}`])
    expect(statuses).toEqual([200])
  })

  it('falls back to no name on errors, outages and odd answers', async () => {
    expect(await fetchSkrName(WALLET, async () => new Response('{}', { status: 503 }))).toBeNull()
    expect(
      await fetchSkrName(WALLET, async () => {
        throw new Error('offline')
      }),
    ).toBeNull()
    for (const d of [null, '', 'alice.sol', 'a.b.skr', '<b>x</b>.skr', 'ALICE.skr', 5]) {
      expect(parseSkrName({ domain: d, primary: true })).toBeNull()
    }
    expect(parseSkrName({ domain: 'bob.skr' })).toEqual({ domain: 'bob.skr', primary: false })
  })

  it('always keeps the address beside the name', () => {
    expect(walletLabel('9dyy…dmm', { domain: 'alice.skr', primary: false })).toBe('alice.skr · 9dyy…dmm')
    expect(walletLabel('9dyy…dmm', null)).toBe('9dyy…dmm')
  })
})
