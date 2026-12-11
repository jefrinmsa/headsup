// Heads Up Worker logic (no runtime entrypoint here; see index.ts): CoinGecko proxy that turns a token string into a fact card (API.md).
// The CoinGecko key exists only here, as the CG_PRO_API_KEY secret.

import { buildCandidates, buildCard, unknownCard, type CgInfo, type CgPools, type CgSearch } from './card';
import { cgGet, cgPaths, type FetchFn } from './coingecko';
import type { AnyCard, Candidates, Card, ErrorCard, Unknown } from './types';
import { parseCardQuery } from './validate';

export const VERSION = '0.2.0';
const CARD_TTL_S = 3600;
const DEFAULT_RETRY_S = 30;

export type Deps = { fetch: FetchFn; now: () => number };

/** Per-isolate counters for /health (reset when the isolate is recycled). */
export const stats = { cacheHits: 0, cacheMisses: 0, cgOk: null as boolean | null };

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
	});
}

function hasBody(req: Request): boolean {
	const len = req.headers.get('content-length');
	return (len !== null && len !== '0') || req.headers.has('transfer-encoding');
}

export async function handle(req: Request, env: Env, deps: Deps): Promise<Response> {
	const url = new URL(req.url);
	if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
	if (hasBody(req)) return json({ error: 'body_not_allowed' }, 400);

	if (url.pathname === '/health') {
		if ([...url.searchParams.keys()].length > 0) return json({ error: 'unknown_param' }, 400);
		return json({ ok: true, cg_ok: stats.cgOk, cache_hits: stats.cacheHits, cache_misses: stats.cacheMisses, version: VERSION });
	}

	if (url.pathname === '/v1/card') {
		const q = parseCardQuery(url.searchParams);
		if (!q.ok) return json({ error: q.error }, 400);
		const card = q.kind === 'mint' ? await mintCard(q.token, env, deps) : await tickerCard(q.token, env, deps);
		return json(card);
	}

	return json({ error: 'not_found' }, 404);
}

async function readCache<T extends Card | Candidates | Unknown>(env: Env, key: string): Promise<T | null> {
	try {
		return await env.CARDS.get<T>(key, 'json');
	} catch {
		return null;
	}
}

async function writeCache(env: Env, key: string, value: Card | Candidates | Unknown): Promise<void> {
	try {
		await env.CARDS.put(key, JSON.stringify(value), { expirationTtl: CARD_TTL_S });
	} catch {
		// cache is best-effort
	}
}

function withHit<T extends AnyCard>(c: T): T {
	return c.type === 'card' || c.type === 'candidates' ? { ...c, cache: 'hit' } : c;
}

function errorCard(token: string, retry?: number): ErrorCard {
	return { type: 'error', token, message: "Couldn't load facts", retry_after_s: retry ?? DEFAULT_RETRY_S };
}

async function mintCard(mint: string, env: Env, deps: Deps): Promise<AnyCard> {
	const key = `card:${mint}`;
	const cached = await readCache<Card | Unknown>(env, key);
	if (cached) {
		stats.cacheHits++;
		return withHit(cached);
	}
	stats.cacheMisses++;

	const [info, pools] = await Promise.all([
		cgGet<CgInfo>(cgPaths.tokenInfo(mint), env.CG_PRO_API_KEY, deps.fetch),
		cgGet<CgPools>(cgPaths.tokenPools(mint), env.CG_PRO_API_KEY, deps.fetch),
	]);

	// 404 means "CoinGecko has no data", which is an answer, not a failure.
	const failed = [info, pools].filter((r) => !r.ok && r.status !== 404);
	if (failed.length > 0) {
		stats.cgOk = false;
		const retry = failed.map((r) => (!r.ok ? r.retryAfterS : undefined)).find((v) => v !== undefined);
		return errorCard(mint, retry);
	}
	stats.cgOk = true;

	const infoJson = info.ok ? info.json : null;
	const poolsJson = pools.ok ? pools.json : null;
	const noPools = (poolsJson?.data?.length ?? 0) === 0;
	const result: Card | Unknown = infoJson === null && noPools ? unknownCard(mint) : buildCard(infoJson, poolsJson, mint, deps.now());
	await writeCache(env, key, result);
	return result;
}

async function tickerCard(ticker: string, env: Env, deps: Deps): Promise<AnyCard> {
	const key = `cands:${ticker}`;
	const cached = await readCache<Candidates | Unknown>(env, key);
	if (cached) {
		stats.cacheHits++;
		return withHit(cached);
	}
	stats.cacheMisses++;

	const search = await cgGet<CgSearch>(cgPaths.searchPools(ticker), env.CG_PRO_API_KEY, deps.fetch);
	if (!search.ok) {
		stats.cgOk = false;
		return errorCard(ticker, search.retryAfterS);
	}
	stats.cgOk = true;
	const result = buildCandidates(search.json, ticker, deps.now());
	await writeCache(env, key, result);
	return result;
}
