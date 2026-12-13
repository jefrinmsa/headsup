// Heads Up Worker logic (no runtime entrypoint here; see index.ts): CoinGecko proxy that turns a token string into a fact card (API.md).
// The CoinGecko key exists only here, as the CG_PRO_API_KEY secret.

import { buildCandidates, buildCard, unknownCard, type CgInfo, type CgPools, type CgSearch } from './card';
import { cgGet, cgPaths, type FetchFn } from './coingecko';
import type { AnyCard, Candidates, Card, ErrorCard, Unknown } from './types';
import { isPublicKey, parseCardQuery } from './validate';
import { cosignWatch, isBlockhash, prepareWatch, SEEKER_LIMIT_PER_HOUR, WALLET_LIMIT_PER_HOUR } from './watch';
import { issueChallenge, rpcLookup, verifySeeker, type SgtLookup } from './seeker';
import { rpcSkrLookup, skrName, type SkrLookup } from './skr';
import { holding, tokenDetails } from './holder';
import { executeExit, exitQuote } from './jupiter';

export const VERSION = '0.2.0';
const CARD_TTL_S = 3600;
/** C4: a manual refresh bypasses the cache only for a card at least this old, so each mint costs CoinGecko at most ~6 extra fetches an hour. */
export const REFRESH_MIN_AGE_S = 600;
const DEFAULT_RETRY_S = 30;

export type Deps = { fetch: FetchFn; now: () => number; sgtLookup?: SgtLookup | null; skrLookup?: SkrLookup | null };
const MAX_POST_BYTES = 4096;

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
	const ip = req.headers.get('CF-Connecting-IP');
	const limit = (env as Env & { REQUEST_LIMIT?: RateLimit }).REQUEST_LIMIT;
	if (ip && limit && !(await limit.limit({ key: ip })).success) {
		return new Response(JSON.stringify({ error: 'rate_limited', retry_after_s: 60 }), {
			status: 429, headers: { 'content-type': 'application/json', 'retry-after': '60' },
		});
	}
	if (url.pathname.startsWith('/v1/watch/')) return handleWatch(req, url, env, deps);
	if (url.pathname.startsWith('/v1/seeker/')) return handleSeeker(req, url, env, deps);
	if (url.pathname === '/v1/execute') {
		if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
		const body = await readJson(req, ['signedTransaction', 'requestId', 'lastValidBlockHeight']);
		if (url.search || !body) return json({ error: 'invalid_body' }, 400);
		const result = await executeExit(body, env.JUP_API_KEY, deps.fetch);
		return json(result.body, result.status);
	}
	if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
	if (hasBody(req)) return json({ error: 'body_not_allowed' }, 400);

	if (url.pathname === '/.well-known/assetlinks.json') {
		// Public release certificate only. Debug builds must never inherit this identity.
		return Response.json([{
			relation: ['delegate_permission/common.handle_all_urls'],
			target: {
				namespace: 'android_app',
				package_name: 'com.headsup.seeker',
				sha256_cert_fingerprints: ['4F:D0:E2:02:91:75:AE:1D:CA:0A:71:B4:17:91:F2:59:43:AC:4C:F5:BF:91:DB:5A:9C:06:45:85:C4:88:86:CD'],
			},
		}], { headers: { 'Cache-Control': 'public, max-age=3600' } });
	}

	if (url.pathname === '/health') {
		if ([...url.searchParams.keys()].length > 0) return json({ error: 'unknown_param' }, 400);
		return json({ ok: true, cg_ok: stats.cgOk, cache_hits: stats.cacheHits, cache_misses: stats.cacheMisses, version: VERSION });
	}

	if (url.pathname === '/v1/card') {
		const q = parseCardQuery(url.searchParams);
		if (!q.ok) return json({ error: q.error }, 400);
		if (q.kind === 'ticker') return json(await tickerCard(q.token, env, deps));
		const [card, held] = await Promise.all([
			mintCard(q.token, env, deps, q.refresh),
			q.wallet ? holding(env, deps.fetch, q.wallet, q.token) : undefined,
		]);
		if (card.type === 'card' && held) return json({ ...card, held });
		return json(card);
	}
	if (url.pathname === '/v1/quote/exit') {
		const result = await exitQuote(url.searchParams, env.JUP_API_KEY, deps.fetch);
		return json(result.body, result.status);
	}
	if (url.pathname === '/v1/skr/name') {
		const wallet = url.searchParams.get('address');
		if ([...url.searchParams.keys()].length !== 1 || !wallet || !isPublicKey(wallet)) return json({ error: 'invalid_wallet' }, 400);
		const lookup = deps.skrLookup !== undefined ? deps.skrLookup : rpcSkrLookup(env.MAINNET_RPC_URL);
		const name = await skrName(env.CARDS, wallet, lookup);
		return name ? json(name) : json({ error: 'names_unavailable' }, 503);
	}
	const details = /^\/v1\/token\/([^/]+)\/details$/.exec(url.pathname);
	if (details) {
		if (url.search || !isPublicKey(details[1])) return json({ error: 'invalid_token' }, 400);
		const result = await tokenDetails(env, deps.fetch, details[1], deps.now());
		return result ? json(result) : json({ error: 'details_unavailable' }, 502);
	}

	return json({ error: 'not_found' }, 404);
}

/** Reads a small JSON object body with exactly the given string keys; anything else is null. */
async function readJson(req: Request, keys: string[]): Promise<Record<string, string> | null> {
	const type = req.headers.get('content-type') ?? '';
	if (!type.toLowerCase().startsWith('application/json')) return null;
	const len = Number(req.headers.get('content-length') ?? NaN);
	if (Number.isFinite(len) && len > MAX_POST_BYTES) return null;
	let text: string;
	try {
		const buf = await req.arrayBuffer();
		if (buf.byteLength > MAX_POST_BYTES) return null;
		text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(buf);
	} catch {
		return null;
	}
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return null;
	}
	if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
	const got = Object.keys(body);
	const values = body as Record<string, unknown>;
	if (got.length !== keys.length || !keys.every((k) => typeof values[k] === 'string')) return null;
	return body as Record<string, string>;
}

async function handleWatch(req: Request, url: URL, env: Env, deps: Deps): Promise<Response> {
	if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
	if ([...url.searchParams.keys()].length > 0) return json({ error: 'unknown_param' }, 400);
	if (url.pathname === '/v1/watch/prepare') {
		const b = await readJson(req, ['mint', 'wallet', 'blockhash']);
		if (!b) return json({ error: 'invalid_body' }, 400);
		if (!isPublicKey(b.mint)) return json({ error: 'invalid_mint' }, 400);
		if (!isPublicKey(b.wallet)) return json({ error: 'invalid_wallet' }, 400);
		if (!isBlockhash(b.blockhash)) return json({ error: 'invalid_blockhash' }, 400);
		const r = await prepareWatch(env, b.mint, b.wallet, b.blockhash);
		return r.ok ? json(r.value) : json({ error: r.error, message: r.message }, r.status);
	}
	if (url.pathname === '/v1/watch/cosign') {
		const b = await readJson(req, ['transaction']);
		if (!b) return json({ error: 'invalid_body' }, 400);
		const r = await cosignWatch(env, b.transaction, deps.now());
		return r.ok ? json(r.value) : json({ error: r.error, message: r.message }, r.status);
	}
	return json({ error: 'not_found' }, 404);
}

/** ADR-011: Seeker Genesis Token check. POST only, exact JSON bodies, no query parameters. */
async function handleSeeker(req: Request, url: URL, env: Env, deps: Deps): Promise<Response> {
	if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
	if ([...url.searchParams.keys()].length > 0) return json({ error: 'unknown_param' }, 400);
	if (url.pathname === '/v1/seeker/challenge') {
		const b = await readJson(req, []);
		if (!b) return json({ error: 'invalid_body' }, 400);
		// Without a mainnet RPC the check can't finish, so don't ask the wallet for a pointless signature.
		const lookup = deps.sgtLookup !== undefined ? deps.sgtLookup : rpcLookup(env);
		if (!lookup) return json({ error: 'seeker_check_unavailable', message: 'The Seeker check is not available right now' }, 503);
		try {
			return json(await issueChallenge(env, deps.now()));
		} catch {
			return json({ error: 'seeker_check_unavailable', message: 'The Seeker check is not available right now' }, 503);
		}
	}
	if (url.pathname === '/v1/seeker/verify') {
		const b = await readJson(req, ['address', 'nonce', 'signature', 'signedMessage']);
		if (!b) return json({ error: 'invalid_body' }, 400);
		const lookup = deps.sgtLookup !== undefined ? deps.sgtLookup : rpcLookup(env);
		let r;
		try {
			r = await verifySeeker(env, { address: b.address, nonce: b.nonce, signature: b.signature, signedMessage: b.signedMessage }, lookup, deps.now());
		} catch {
			return json({ error: 'seeker_check_unavailable', message: 'The Seeker check is not available right now' }, 503);
		}
		if (!r.ok) return json({ error: r.error, message: r.message }, r.status);
		return json({ ...r.value, watch_limit_per_hour: r.value.seeker ? SEEKER_LIMIT_PER_HOUR : WALLET_LIMIT_PER_HOUR });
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

/** True when a manual refresh may skip this cached card: a full card whose facts are at least REFRESH_MIN_AGE_S old. */
export function refreshable(cached: Card | Unknown, now: number): boolean {
	if (cached.type !== 'card') return false;
	const at = Date.parse(cached.fetched_at);
	return Number.isFinite(at) && now - at >= REFRESH_MIN_AGE_S * 1000;
}

async function mintCard(mint: string, env: Env, deps: Deps, refresh = false): Promise<AnyCard> {
	const key = `card:${mint}`;
	const cached = await readCache<Card | Unknown>(env, key);
	const bypass = cached !== null && refresh && refreshable(cached, deps.now());
	if (cached && !bypass) {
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
		// A failed refresh keeps the facts the user already had rather than replacing them with an error.
		if (cached) return withHit(cached);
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
