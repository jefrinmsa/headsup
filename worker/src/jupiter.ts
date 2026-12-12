import type { FetchFn } from './coingecko';
import { isRawAmount } from './holder';
import { base58Decode, isPublicKey } from './validate';

export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
/** SKR, Solana Mobile's token (mint from the official launch post; 6 decimals, like USDC). */
export const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3';
/** Exit outputs the Worker allows: the output mint is pinned here, never taken from the request. */
export const EXIT_OUTPUTS = { usdc: USDC, skr: SKR } as const;
type ExitOutput = keyof typeof EXIT_OUTPUTS;
const BASE = 'https://api.jup.ag/swap/v2';
const encodedTx = (v: unknown): v is string => typeof v === 'string' && v.length <= 1650 && v.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(v);
const orderId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);
const signature = (v: unknown): v is string => typeof v === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(v) && base58Decode(v)?.length === 64;

async function call(path: string, key: string | undefined, fetch: FetchFn, body?: object) {
	try {
		const result = await fetch(BASE + path, {
			method: body ? 'POST' : 'GET',
			headers: { ...(key ? { 'x-api-key': key } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
			body: body ? JSON.stringify(body) : undefined,
			signal: AbortSignal.timeout(body ? 30_000 : 8000),
		});
		const data = await result.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
		return { status: result.status, data };
	} catch {
		return { status: 503, data: {} as Record<string, unknown> };
	}
}

export async function exitQuote(params: URLSearchParams, key: string | undefined, fetch: FetchFn) {
	const mint = params.get('mint');
	const taker = params.get('taker');
	const amount = params.get('amount');
	const outParam = params.get('output');
	const known = new Set(['mint', 'taker', 'amount', 'output']);
	const keys = [...params.keys()];
	const output: ExitOutput | null = outParam === null ? 'usdc' : outParam === 'usdc' || outParam === 'skr' ? outParam : null;
	const outMint = output ? EXIT_OUTPUTS[output] : null;
	if (keys.length !== new Set(keys).size || keys.length !== (outParam === null ? 3 : 4) || !keys.every((k) => known.has(k)) ||
		!outMint || !mint || mint === outMint || mint === USDC || !isPublicKey(mint) || !taker || !isPublicKey(taker) || !isRawAmount(amount)) {
		return { status: 400, body: { error: 'invalid_quote' } };
	}
	const query = new URLSearchParams({ inputMint: mint, outputMint: outMint, amount, taker });
	const { data: d, status } = await call(`/order?${query}`, key, fetch);
	if (status === 429) return { status, body: { error: 'jupiter_busy' } };
	if (status >= 500 || status === 401 || status === 403) return { status: 502, body: { error: 'jupiter_unavailable' } };
	if (status !== 200 || !encodedTx(d.transaction) || !orderId(d.requestId)) return { status: 422, body: { error: 'no_route' } };
	if (d.inputMint !== mint || d.outputMint !== outMint || d.taker !== taker || d.inAmount !== amount ||
		!isRawAmount(d.outAmount) || !isRawAmount(d.otherAmountThreshold) || BigInt(d.otherAmountThreshold) > BigInt(d.outAmount)) {
		return { status: 502, body: { error: 'invalid_jupiter_quote' } };
	}
	const solFee = ['signature', 'prioritization', 'rent'].reduce((total, type) => {
		const fee = d[`${type}FeeLamports`];
		return total + (d[`${type}FeePayer`] === taker && typeof fee === 'number' && Number.isSafeInteger(fee) && fee >= 0 ? fee : 0);
	}, 0);
	return { status: 200, body: { transaction: d.transaction, requestId: d.requestId, inputMint: mint, outputMint: outMint, output, taker, inAmount: amount,
		outAmount: d.outAmount, minimumOutAmount: d.otherAmountThreshold,
		priceImpact: typeof d.priceImpact === 'number' && Number.isFinite(d.priceImpact) ? d.priceImpact : null,
		feeBps: typeof d.feeBps === 'number' && Number.isFinite(d.feeBps) ? d.feeBps : null,
		solFeeLamports: solFee, expireAt: typeof d.expireAt === 'string' ? d.expireAt : null,
		lastValidBlockHeight: isRawAmount(d.lastValidBlockHeight) ? d.lastValidBlockHeight : null } };
}

export async function executeExit(body: Record<string, unknown>, key: string | undefined, fetch: FetchFn) {
	const { signedTransaction, requestId, lastValidBlockHeight } = body;
	if (!encodedTx(signedTransaction) || !orderId(requestId) || (lastValidBlockHeight !== '' && !isRawAmount(lastValidBlockHeight))) {
		return { status: 400, body: { error: 'invalid_execution' } };
	}
	const { status, data } = await call('/execute', key, fetch, {
		signedTransaction, requestId, ...(lastValidBlockHeight ? { lastValidBlockHeight } : {}),
	});
	if (status === 200 && data.status === 'Success' && signature(data.signature)) {
		return { status: 200, body: { signature: data.signature, received: isRawAmount(data.outputAmountResult) ? data.outputAmountResult : null } };
	}
	return { status: status === 200 ? 422 : 502, body: { error: status === 200 && data.status === 'Failed' ? 'swap_failed' : 'swap_status_unknown',
		...(signature(data.signature) ? { signature: data.signature } : {}) } };
}
