import { getTransactionDecoder, type Address } from '@solana/kit'
import { Base64 } from 'js-base64'

export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

export type ExitQuote = {
  transaction: string
  requestId: string
  inputMint: string
  taker: string
  inAmount: string
  outAmount: string
  minimumOutAmount: string
  priceImpact: number | null
  feeBps: number | null
  solFeeLamports: number
  expireAt: string | null
  lastValidBlockHeight: string | null
}

export function decimalAmount(raw: string, decimals: number) {
  const padded = raw.padStart(decimals + 1, '0')
  if (!decimals) return padded
  const integer = padded.slice(0, -decimals)
  const fraction = padded.slice(-decimals).replace(/0+$/, '')
  return fraction ? `${integer}.${fraction}` : integer
}

export function rawAmount(value: string, decimals: number, max: string): string | null {
  const [whole, fraction = ''] = value.trim().split('.')
  if (!/^\d{1,20}(\.\d*)?$/.test(value.trim()) || fraction.length > decimals) return null
  const raw = (whole + fraction.padEnd(decimals, '0')).replace(/^0+/, '')
  return raw && BigInt(raw) <= BigInt(max) ? raw : null
}

export type Request = <T>(path: string, payload?: object) => Promise<T>
export class ExitError extends Error {
  constructor(
    public code: string,
    public signature?: string,
  ) {
    super(code)
  }
}

export async function quoteExit(request: Request, mint: string, wallet: string, amount: string) {
  const query = new URLSearchParams({ mint, taker: wallet, amount })
  const quote = await request<ExitQuote>(`/v1/quote/exit?${query}`)
  if (
    quote.inputMint !== mint ||
    quote.taker !== wallet ||
    quote.inAmount !== amount ||
    !/^\d+$/.test(quote.outAmount) ||
    !/^\d+$/.test(quote.minimumOutAmount) ||
    !quote.transaction ||
    !quote.requestId
  ) {
    throw new ExitError('invalid_quote')
  }
  return quote
}

export async function submitExit(request: Request, quote: ExitQuote, sign: (bytes: Uint8Array) => Promise<Uint8Array>) {
  if (quote.expireAt && Date.parse(quote.expireAt) <= Date.now()) throw new ExitError('expired_quote')
  const bytes = Base64.toUint8Array(quote.transaction)
  if (!bytes.length || bytes.length > 1232) throw new ExitError('invalid_quote')
  const decode = getTransactionDecoder()
  const original = decode.decode(bytes)
  const taker = quote.taker as Address
  if (!(taker in original.signatures)) throw new ExitError('invalid_quote')
  const signed = await sign(bytes)
  const verified = decode.decode(signed)
  if (
    !verified.signatures[taker] ||
    original.messageBytes.length !== verified.messageBytes.length ||
    original.messageBytes.some((byte, index) => byte !== verified.messageBytes[index])
  ) {
    throw new ExitError('invalid_signed_transaction')
  }
  return request<{ signature: string; received: string | null }>('/v1/execute', {
    signedTransaction: Base64.fromUint8Array(signed),
    requestId: quote.requestId,
    lastValidBlockHeight: quote.lastValidBlockHeight ?? '',
  })
}
