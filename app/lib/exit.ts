import { getTransactionDecoder, type Address } from '@solana/kit'
import { Base64 } from 'js-base64'

export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
/** SKR, Solana Mobile's token (official mint; 6 decimals). Must match worker/src/jupiter.ts. */
export const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
export const EXIT_OUTPUTS = {
  usdc: { mint: USDC, symbol: 'USDC', decimals: 6 },
  skr: { mint: SKR, symbol: 'SKR', decimals: 6 },
} as const
export type ExitOutput = keyof typeof EXIT_OUTPUTS

/** Outputs this token can exit into: not into itself, and none for USDC (Exit leaves a token for a stable one). */
export function exitOutputs(mint: string): ExitOutput[] {
  if (mint === USDC) return []
  return (Object.keys(EXIT_OUTPUTS) as ExitOutput[]).filter((o) => EXIT_OUTPUTS[o].mint !== mint)
}

export type ExitQuote = {
  transaction: string
  requestId: string
  inputMint: string
  outputMint: string
  output: ExitOutput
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

export async function quoteExit(
  request: Request,
  mint: string,
  wallet: string,
  amount: string,
  output: ExitOutput = 'usdc',
) {
  if (!exitOutputs(mint).includes(output)) throw new ExitError('invalid_quote')
  const query = new URLSearchParams({ mint, taker: wallet, amount, output })
  const quote = await request<ExitQuote>(`/v1/quote/exit?${query}`)
  if (
    quote.inputMint !== mint ||
    quote.outputMint !== EXIT_OUTPUTS[output].mint ||
    quote.output !== output ||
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
