import { describe, expect, it, vi } from 'vitest'
import { Base64 } from 'js-base64'
import {
  getAddressEncoder,
  getTransactionEncoder,
  type Address,
  type SignatureBytes,
  type Transaction,
} from '@solana/kit'
import { decimalAmount, quoteExit, rawAmount, submitExit, type ExitQuote, type Request } from './exit'

const taker = '51yZyDSnec4xnUv7XLRVYcDyV4x3wUtzrDcRaYbmQU5j' as Address
const encoder = getTransactionEncoder()
const message = new Uint8Array([
  1,
  0,
  0,
  1,
  ...getAddressEncoder().encode(taker),
  ...new Uint8Array(32),
  0,
]) as unknown as Transaction['messageBytes']
const base: Transaction = { messageBytes: message, signatures: { [taker]: null } }
const quote: ExitQuote = {
  transaction: Base64.fromUint8Array(Uint8Array.from(encoder.encode(base))),
  requestId: 'abc',
  inputMint: 'mint',
  taker,
  inAmount: '1234',
  outAmount: '20000',
  minimumOutAmount: '19900',
  priceImpact: -0.2,
  feeBps: 0,
  solFeeLamports: 0,
  expireAt: null,
  lastValidBlockHeight: null,
}
const encodeSigned = (messageBytes = message) =>
  Uint8Array.from(
    encoder.encode({
      messageBytes,
      signatures: { [taker]: new Uint8Array(64).fill(1) as SignatureBytes },
    }),
  )

describe('Jupiter Exit', () => {
  it('preserves exact raw units and refuses rounding, zero and amounts above holdings', () => {
    expect(decimalAmount('9007199254740993', 6)).toBe('9007199254.740993')
    expect(rawAmount('9007199254.740993', 6, '9007199254740993')).toBe('9007199254740993')
    for (const input of ['-1', '1e-4', '0', '1.0000001', '9007199254.740994']) {
      expect(rawAmount(input, 6, '9007199254740993')).toBeNull()
    }
  })
  it('rejects a quote for a different wallet', async () => {
    const request = vi.fn(async () => quote) as Request
    await expect(quoteExit(request, 'mint', 'different', '1234')).rejects.toMatchObject({ code: 'invalid_quote' })
  })
  it('passes the reviewed transaction to the wallet and submits the signed bytes with the order ID', async () => {
    const request = vi.fn(async () => ({ signature: 'result', received: '20000' }))
    const sign = vi.fn(async () => encodeSigned())
    await expect(submitExit(request as Request, quote, sign)).resolves.toEqual({
      signature: 'result',
      received: '20000',
    })
    expect(sign).toHaveBeenCalledWith(Base64.toUint8Array(quote.transaction))
    expect(request).toHaveBeenCalledWith('/v1/execute', {
      signedTransaction: Base64.fromUint8Array(encodeSigned()),
      requestId: 'abc',
      lastValidBlockHeight: '',
    })
  })
  it('does not execute for a declined signature, changed transaction or expired quote', async () => {
    const request = vi.fn() as Request
    const decline = vi.fn(async () => {
      throw new Error('declined')
    })
    await expect(submitExit(request, quote, decline)).rejects.toThrow('declined')
    const modified = Uint8Array.from(message)
    modified[40] = 2
    await expect(
      submitExit(request, quote, async () => encodeSigned(modified as unknown as Transaction['messageBytes'])),
    ).rejects.toMatchObject({
      code: 'invalid_signed_transaction',
    })
    await expect(submitExit(request, { ...quote, expireAt: '2000-01-01T00:00:00Z' }, decline)).rejects.toMatchObject({
      code: 'expired_quote',
    })
    expect(request).not.toHaveBeenCalled()
    expect(decline).toHaveBeenCalledTimes(1)
  })
})
