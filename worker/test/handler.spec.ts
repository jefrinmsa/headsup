import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { handle, stats, type Deps } from '../src/app';
import type { FetchFn } from '../src/coingecko';
import wifInfo from './fixtures/wif_info.json';
import wifPools from './fixtures/wif_pools.json';
import searchWif from './fixtures/search_wif.json';

const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
const NOW = Date.parse('2026-12-11T05:00:00Z');
const testEnv = { ...env, CG_PRO_API_KEY: 'test-key' } as Env;

type Route = { status: number; body?: unknown; headers?: Record<string, string>; throws?: boolean };

/** Fake CoinGecko: maps a URL substring to a canned response, and records every call. */
function fakeCg(routes: Record<string, Route>) {
	const calls: Array<{ url: string; key: string | null }> = [];
	const fetchFn: FetchFn = async (input, init) => {
		calls.push({ url: input, key: new Headers(init?.headers).get('x-cg-pro-api-key') });
		const hit = Object.entries(routes).find(([k]) => input.includes(k));
		if (!hit) return new Response('{"status":{"error_code":404}}', { status: 404 });
		const r = hit[1];
		if (r.throws) throw new Error('timeout');
		return new Response(JSON.stringify(r.body ?? {}), { status: r.status, headers: r.headers });
	};
	const deps: Deps = { fetch: fetchFn, now: () => NOW };
	return { deps, calls };
}

const get = (path: string, deps: Deps, init?: RequestInit) => handle(new Request(`http://w${path}`, init), testEnv, deps);

describe('/v1/card for a mint', () => {
	it('builds a card, then serves it from KV (T15)', async () => {
		const { deps, calls } = fakeCg({
			[`tokens/${WIF}/info`]: { status: 200, body: wifInfo },
			[`tokens/${WIF}/pools`]: { status: 200, body: wifPools },
		});
		const misses = stats.cacheMisses;
		const hits = stats.cacheHits;

		const r1 = await get(`/v1/card?token=${WIF}`, deps);
		expect(r1.status).toBe(200);
		const c1 = (await r1.json()) as { type: string; cache: string; symbol: string; attribution: { text: string } };
		expect(c1).toMatchObject({ type: 'card', cache: 'miss', symbol: 'WIF' });
		expect(c1.attribution.text).toBe('Data by CoinGecko API');
		expect(calls).toHaveLength(2);
		expect(calls.every((c) => c.key === 'test-key')).toBe(true);

		const c2 = (await (await get(`/v1/card?token=${WIF}`, deps)).json()) as { cache: string };
		expect(c2.cache).toBe('hit');
		expect(calls).toHaveLength(2); // no new upstream calls
		expect(stats.cacheMisses).toBe(misses + 1);
		expect(stats.cacheHits).toBe(hits + 1);

		const h = (await (await get('/health', deps)).json()) as Record<string, unknown>;
		expect(h).toMatchObject({ ok: true, cg_ok: true });
		expect(h.cache_hits).toBe(stats.cacheHits);
	});

	it('returns unknown when CoinGecko has neither info nor pools', async () => {
		const { deps } = fakeCg({});
		const addr = '4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T';
		const c = (await (await get(`/v1/card?token=${addr}`, deps)).json()) as { type: string; message: string };
		expect(c.type).toBe('unknown');
		expect(c.message).toBe('No market data found for this address');
	});

	it('returns a 200 error card on 429, with retry hint, and does not cache it (T16)', async () => {
		const mint = 'So11111111111111111111111111111111111111112';
		const failing = fakeCg({ [`tokens/${mint}`]: { status: 429, headers: { 'retry-after': '12' } } });
		const r = await get(`/v1/card?token=${mint}`, failing.deps);
		expect(r.status).toBe(200);
		expect(await r.json()).toEqual({ type: 'error', token: mint, message: "Couldn't load facts", retry_after_s: 12 });
		expect(stats.cgOk).toBe(false);

		const healthy = fakeCg({ [`tokens/${mint}/info`]: { status: 200, body: wifInfo } });
		const c = (await (await get(`/v1/card?token=${mint}`, healthy.deps)).json()) as { type: string; cache: string };
		expect(c).toMatchObject({ type: 'card', cache: 'miss' }); // error was not cached
		expect(healthy.calls.length).toBe(2);
	});

	it('returns an error card on timeout', async () => {
		const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
		const { deps } = fakeCg({ [`tokens/${mint}`]: { status: 0, throws: true } });
		const c = (await (await get(`/v1/card?token=${mint}`, deps)).json()) as { type: string; retry_after_s: number };
		expect(c.type).toBe('error');
		expect(c.retry_after_s).toBe(30);
	});
});

describe('/v1/card refresh=1 (C4)', () => {
	const MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
	const routes = (status = 200) => ({
		[`tokens/${MINT}/info`]: { status, body: wifInfo },
		[`tokens/${MINT}/pools`]: { status, body: wifPools },
	});
	const at = (deps: Deps, t: number): Deps => ({ ...deps, now: () => t });
	const card = async (r: Response) => (await r.json()) as { type: string; cache: string; fetched_at: string };

	it('serves the cached card when it is younger than 10 min, and refetches once it is older', async () => {
		await testEnv.CARDS.delete(`card:${MINT}`);
		const { deps, calls } = fakeCg(routes());
		const first = await card(await get(`/v1/card?token=${MINT}`, deps));
		expect(first.cache).toBe('miss');
		expect(calls).toHaveLength(2);

		const early = await card(await get(`/v1/card?token=${MINT}&refresh=1`, at(deps, NOW + 9 * 60_000)));
		expect(early.cache).toBe('hit');
		expect(early.fetched_at).toBe(first.fetched_at);
		expect(calls).toHaveLength(2);

		const late = await card(await get(`/v1/card?token=${MINT}&refresh=1`, at(deps, NOW + 10 * 60_000)));
		expect(late.cache).toBe('miss');
		expect(Date.parse(late.fetched_at)).toBe(NOW + 10 * 60_000);
		expect(calls).toHaveLength(4);

		const again = await card(await get(`/v1/card?token=${MINT}&refresh=1`, at(deps, NOW + 11 * 60_000)));
		expect(again.cache).toBe('hit');
		expect(calls).toHaveLength(4);
	});

	it('keeps the cached facts when the refresh fails', async () => {
		await testEnv.CARDS.delete(`card:${MINT}`);
		const ok = fakeCg(routes());
		const first = await card(await get(`/v1/card?token=${MINT}`, ok.deps));
		const down = fakeCg(routes(500));
		const r = await card(await get(`/v1/card?token=${MINT}&refresh=1`, at(down.deps, NOW + 20 * 60_000)));
		expect(r.type).toBe('card');
		expect(r.cache).toBe('hit');
		expect(r.fetched_at).toBe(first.fetched_at);
		expect(down.calls.length).toBeGreaterThan(0);
	});

	it('rejects any refresh value but 1, and a repeated refresh', async () => {
		const { deps } = fakeCg(routes());
		for (const q of ['refresh=0', 'refresh=true', 'refresh=', 'refresh=1&refresh=1']) {
			const r = await get(`/v1/card?token=${MINT}&${q}`, deps);
			expect(r.status, q).toBe(400);
		}
	});
});

describe('/v1/card for a ticker', () => {
	it('returns candidates and sends only the ticker upstream', async () => {
		const { deps, calls } = fakeCg({ 'search/pools': { status: 200, body: searchWif } });
		const c = (await (await get('/v1/card?token=%24wif', deps)).json()) as { type: string; token: string; candidates: unknown[] };
		expect(c.type).toBe('candidates');
		expect(c.token).toBe('$WIF');
		expect(c.candidates).toHaveLength(1);
		expect(calls[0].url).toContain('query=WIF&network=solana&include=base_token');
	});
});

describe('validation (T13)', () => {
	const { deps, calls } = fakeCg({});
	const cases: Array<[string, number]> = [
		['/v1/card?token=not-a-token', 400],
		[`/v1/card?token=${WIF}&text=hi`, 400],
		[`/v1/card?token=${WIF}a`, 400],
		['/v1/card', 400],
		[`/v1/card?token=${WIF}&wallet=xyz`, 400],
		['/health?x=1', 400],
		['/nope', 404],
	];
	for (const [path, status] of cases) {
		it(`${path} → ${status}`, async () => {
			expect((await get(path, deps)).status).toBe(status);
		});
	}

	it('rejects non-GET and GET with a body', async () => {
		expect((await get(`/v1/card?token=${WIF}`, deps, { method: 'POST', body: 'x' })).status).toBe(405);
		const withBody = new Request(`http://w/v1/card?token=${WIF}`, { headers: { 'content-length': '5' } });
		expect((await handle(withBody, testEnv, deps)).status).toBe(400);
	});

	it('made no upstream calls for invalid input', () => {
		expect(calls).toHaveLength(0);
	});
});

describe('runtime entrypoint', () => {
	it('boots and serves /health through the real Worker module', async () => {
		const r = await SELF.fetch('http://w/health');
		expect(r.status).toBe(200);
		expect(await r.json()).toMatchObject({ ok: true });
	});
});

it('serves only the signed Heads Up release identity to Android wallets', async () => {
	const response = await SELF.fetch('https://heads-up-worker.msajefrin1.workers.dev/.well-known/assetlinks.json');
	expect(response.status).toBe(200);
	expect(response.headers.get('content-type')).toContain('application/json');
	expect(await response.json()).toEqual([{
		relation: ['delegate_permission/common.handle_all_urls'],
		target: {
			namespace: 'android_app',
			package_name: 'com.headsup.seeker',
			sha256_cert_fingerprints: ['4F:D0:E2:02:91:75:AE:1D:CA:0A:71:B4:17:91:F2:59:43:AC:4C:F5:BF:91:DB:5A:9C:06:45:85:C4:88:86:CD'],
		},
	}]);
});
