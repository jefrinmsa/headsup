import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { handle, type Deps } from '../src/app';
import type { SkrLookup } from '../src/skr';

const WALLET = '9dyywXoUhFYGcqbVgxSBTnYdWPiUeGWvLnUoTZ9Rjdmm';
const e = { ...env, CG_PRO_API_KEY: 'k' } as Env;

function deps(lookup: SkrLookup | null) {
	const calls: string[] = [];
	const d: Deps = {
		fetch: async (u) => {
			throw new Error(`unexpected fetch ${u}`);
		},
		now: () => 0,
		skrLookup: lookup
			? async (w) => {
					calls.push(w);
					return lookup(w);
				}
			: null,
	};
	return { d, calls };
}
const get = (q: string, d: Deps) => handle(new Request(`https://w/v1/skr/name?${q}`), e, d);

describe('/v1/skr/name', () => {
	it('returns the name and caches it, negatives included', async () => {
		const { d, calls } = deps(async () => ({ domain: 'alice.skr', primary: true }));
		const r = await get(`address=${WALLET}`, d);
		expect(r.status).toBe(200);
		expect(await r.json()).toEqual({ domain: 'alice.skr', primary: true });
		await get(`address=${WALLET}`, d);
		expect(calls).toEqual([WALLET]);
		const other = '51yZyDSnec4xnUv7XLRVYcDyV4x3wUtzrDcRaYbmQU5j';
		const none = deps(async () => ({ domain: null, primary: false }));
		expect(await (await get(`address=${other}`, none.d)).json()).toEqual({ domain: null, primary: false });
		await get(`address=${other}`, none.d);
		expect(none.calls).toEqual([other]);
	});
	it('answers 503, never "no name", when mainnet fails or is not configured', async () => {
		const w = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
		const down = deps(async () => {
			throw new Error('rpc down');
		});
		expect((await get(`address=${w}`, down.d)).status).toBe(503);
		expect((await get(`address=${w}`, deps(null).d)).status).toBe(503);
	});
	it('drops names that are not plain .skr labels', async () => {
		const w = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te';
		const { d } = deps(async () => ({ domain: '<b>x</b>.skr', primary: true }));
		expect(await (await get(`address=${w}`, d)).json()).toEqual({ domain: null, primary: false });
	});
	it('validates the query before any lookup', async () => {
		const { d, calls } = deps(async () => ({ domain: 'a.skr', primary: true }));
		for (const q of ['', 'address=nope', `address=${WALLET}&x=1`, `wallet=${WALLET}`]) expect((await get(q, d)).status, q).toBe(400);
		expect(calls).toEqual([]);
	});
});
