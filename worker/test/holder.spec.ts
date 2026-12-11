import { env } from 'cloudflare:test';
import { describe, expect, it, vi } from 'vitest';
import { handle } from '../src/app';
import { USDC } from '../src/jupiter';
import wifInfo from './fixtures/wif_info.json';

const MINT = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
const WALLET = '51yZyDSnec4xnUv7XLRVYcDyV4x3wUtzrDcRaYbmQU5j';
const POOL = '9dyywXoUhFYGcqbVgxSBTnYdWPiUeGWvLnUoTZ9Rjdmm';
const NOW = Date.parse('2026-12-11T18:00:00Z');
const SIGNATURE = '1'.repeat(64);

function setup(dex = 'pumpswap') {
	const fetch = vi.fn(async (raw: string, init?: RequestInit) => {
		const url = new URL(raw);
		if (url.pathname.endsWith('/balances')) return Response.json({ data: { attributes: { balances: [
			{ network: 'solana', address: MINT, balance: '12.34', balance_raw: '12340000', decimals: 6, value_usd: '1.50' },
		] } } });
		if (url.pathname.endsWith('/info')) return Response.json(wifInfo);
		if (url.pathname.endsWith('/pools')) return Response.json({ data: [{
			attributes: { address: POOL, reserve_in_usd: '1000' },
			relationships: { quote_token: { data: { id: `solana_${MINT}` } }, dex: { data: { id: dex } } },
		}] });
		if (url.pathname.endsWith('/ohlcv/hour')) {
			expect(url.searchParams.get('token')).toBe(dex === 'orca' ? 'base' : 'quote');
			expect(url.searchParams.get('currency')).toBe('usd');
			return Response.json({ data: { attributes: { ohlcv_list: [[NOW / 1000, 2, 3, 1, 2.5, 100]] } } });
		}
		if (url.pathname.endsWith('/liquidity_events')) return Response.json({ data: [
			{ attributes: { kind: 'remove', tx_hash: SIGNATURE, block_timestamp: new Date(NOW - 2000).toISOString(), volume_in_usd: '10' } },
			{ attributes: { kind: 'remove', tx_hash: SIGNATURE, block_timestamp: new Date(NOW - 90_000_000).toISOString(), volume_in_usd: '20' } },
		] });
		if (url.pathname.endsWith('/order')) {
			expect(url.searchParams.get('outputMint')).toBe(USDC);
			expect(url.searchParams.get('taker')).toBe(WALLET);
			return Response.json({ inputMint: MINT, outputMint: USDC, taker: WALLET, inAmount: '1234', outAmount: '20000',
				otherAmountThreshold: '19900', priceImpact: -0.2, transaction: 'AQID', requestId: 'quoted-order' });
		}
		if (url.pathname.endsWith('/execute')) {
			expect(JSON.parse(String(init?.body))).toEqual({ signedTransaction: 'BAUG', requestId: 'quoted-order' });
			return Response.json({ status: 'Success', signature: SIGNATURE, outputAmountResult: '20000' });
		}
		return new Response(null, { status: 404 });
	});
	const request = (path: string, init?: RequestInit) => handle(new Request(`https://worker${path}`, init), env, { fetch, now: () => NOW });
	return { fetch, request };
}

describe('Prototype 6 Worker routes', () => {
	it('keeps holdings out of the public card cache and skips wallet lookup on tickers', async () => {
		const { request, fetch } = setup();
		const a = await request(`/v1/card?token=${MINT}&wallet=${WALLET}`);
		expect(await a.json()).toMatchObject({ held: { amount_raw: '12340000', decimals: 6, value_usd: 1.5 } });
		const b = await request(`/v1/card?token=${MINT}`);
		expect(await b.json()).not.toHaveProperty('held');
		await request(`/v1/card?token=%24WIF&wallet=${WALLET}`);
		expect(fetch.mock.calls.filter(([url]) => url.includes('/balances'))).toHaveLength(1);
	});
	it('uses the token side for candles and filters removals to the last day', async () => {
		const { request } = setup();
		const r = await request(`/v1/token/${MINT}/details`);
		expect(await r.json()).toMatchObject({ candles: [{ close: 2.5 }], liquidity_events: [{ tx: SIGNATURE, usd: 10 }] });
	});
	it('skips the liquidity events API on an unsupported DEX', async () => {
		const { request, fetch } = setup('orca');
		const r = await request(`/v1/token/${USDC}/details`);
		expect(await r.json()).toMatchObject({ liquidity_events: 'unavailable' });
		expect(fetch.mock.calls.some(([url]) => url.includes('liquidity_events'))).toBe(false);
	});
	it('pins the output mint and round-trips the Jupiter order and execute contracts', async () => {
		const { request } = setup();
		const r = await request(`/v1/quote/exit?mint=${MINT}&taker=${WALLET}&amount=1234`);
		expect(await r.json()).toMatchObject({ outAmount: '20000', minimumOutAmount: '19900', requestId: 'quoted-order' });
		const s = await request('/v1/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ signedTransaction: 'BAUG', requestId: 'quoted-order', lastValidBlockHeight: '' }) });
		expect(await s.json()).toEqual({ signature: SIGNATURE, received: '20000' });
	});
	it('rejects invalid amounts and extra execute fields before calling an upstream', async () => {
		const { request, fetch } = setup();
		const r = await request(`/v1/quote/exit?mint=${MINT}&taker=${WALLET}&amount=18446744073709551616`);
		expect(r.status).toBe(400);
		const s = await request('/v1/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ signedTransaction: 'BAUG', requestId: 'quoted-order', lastValidBlockHeight: '', wallet: WALLET }) });
		expect(s.status).toBe(400);
		expect(fetch).not.toHaveBeenCalled();
	});
});
