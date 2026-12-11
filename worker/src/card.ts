// Pure card builders: CoinGecko JSON in, card JSON out (FR-W2, FR-W3, API.md §3).
// No I/O here, so every rule is unit-testable against recorded fixtures.

import { age, pct, usd } from './format';
import { ATTRIBUTION, type Candidate, type Candidates, type Card, type CardFacts, type Unknown } from './types';

// ---------- CoinGecko response shapes (only the fields we read) ----------

type Rel = { data?: { id?: string } | null } | undefined;

export type CgInfo = {
	data?: {
		attributes?: {
			symbol?: string | null;
			name?: string | null;
			mint_authority?: string | null;
			freeze_authority?: string | null;
			is_honeypot?: string | null;
			gt_score?: number | null;
			holders?: { distribution_percentage?: { top_10?: string | number | null } | null } | null;
		};
	};
};

export type CgPool = {
	attributes?: {
		address?: string;
		name?: string;
		reserve_in_usd?: string | null;
		pool_created_at?: string | null;
		base_token_price_usd?: string | null;
		quote_token_price_usd?: string | null;
		price_change_percentage?: { h24?: string | null } | null;
	};
	relationships?: { base_token?: Rel; quote_token?: Rel; dex?: Rel };
};

export type CgPools = { data?: CgPool[] };

export type CgSearch = {
	data?: CgPool[];
	included?: Array<{ id?: string; type?: string; attributes?: { address?: string; name?: string | null; symbol?: string | null; coingecko_coin_id?: string | null } }>;
};

// ---------- helpers ----------

/** CoinGecko numbers arrive as strings; returns null for anything non-finite. */
export function num(v: unknown): number | null {
	if (v === null || v === undefined || v === '') return null;
	const n = typeof v === 'number' ? v : Number(v);
	return Number.isFinite(n) ? n : null;
}

/** "yes" → true, "no" → false, anything else → null (live API returns strings, see API.md §4). */
export function yesNo(v: unknown): boolean | null {
	if (v === true || v === 'yes') return true;
	if (v === false || v === 'no') return false;
	return null;
}

/** Strips a leading "$" from CoinGecko symbols ("$WIF" → "WIF"). */
export function cleanSymbol(s: string | null | undefined): string | null {
	if (!s) return null;
	const t = s.trim().replace(/^\$+/, '');
	return t === '' ? null : t;
}

function mintOf(rel: Rel): string | null {
	const id = rel?.data?.id;
	return id && id.startsWith('solana_') ? id.slice('solana_'.length) : null;
}

function hoursSince(iso: string | null | undefined, now: number): number | null {
	if (!iso) return null;
	const t = Date.parse(iso);
	return Number.isFinite(t) ? Math.max(0, (now - t) / 3_600_000) : null;
}

// ---------- forbidden words (facts, not verdicts) ----------

export const FORBIDDEN_WORDS = ['safe', 'legit', 'scam', 'rug', 'buy', 'sell', 'moon', 'recommend'];
const FORBIDDEN_RE = new RegExp(`\\b(${FORBIDDEN_WORDS.join('|')})\\w*`, 'i');

export function hasForbiddenWord(line: string): boolean {
	return FORBIDDEN_RE.test(line);
}

// ---------- mint card ----------

export function buildFacts(info: CgInfo | null, pools: CgPools | null, mint: string, now: number): CardFacts {
	const a = info?.data?.attributes ?? {};
	const list = pools?.data ?? [];

	let top: CgPool | null = null;
	let topReserve = -1;
	let baseTop: CgPool | null = null;
	let baseReserve = -1;
	for (const p of list) {
		const r = num(p.attributes?.reserve_in_usd) ?? 0;
		if (r > topReserve) {
			top = p;
			topReserve = r;
		}
		if (mintOf(p.relationships?.base_token) === mint && r > baseReserve) {
			baseTop = p;
			baseReserve = r;
		}
	}

	// Price and 24 h change are only meaningful from a pool where the token is the base side.
	let price: number | null = null;
	let change: number | null = null;
	if (baseTop) {
		price = num(baseTop.attributes?.base_token_price_usd);
		change = num(baseTop.attributes?.price_change_percentage?.h24);
	} else if (top && mintOf(top.relationships?.quote_token) === mint) {
		price = num(top.attributes?.quote_token_price_usd);
	}

	const hp = a.is_honeypot;
	return {
		liquidity_usd: top ? num(top.attributes?.reserve_in_usd) : null,
		pool_age_hours: top ? roundTo(hoursSince(top.attributes?.pool_created_at, now), 1) : null,
		price_usd: price,
		change_24h_pct: change,
		mint_authority: yesNo(a.mint_authority),
		freeze_authority: yesNo(a.freeze_authority),
		top10_pct: num(a.holders?.distribution_percentage?.top_10),
		honeypot: hp === 'yes' || hp === 'no' ? hp : 'unknown',
		gt_score: num(a.gt_score),
		pools_count: list.length,
		top_pool: top ? { address: top.attributes?.address ?? '', dex: top.relationships?.dex?.data?.id ?? null } : null,
	};
}

/** Plain-language lines, warnings first, at most 5 (API.md §3). */
export function buildLines(f: CardFacts): string[] {
	const warn: string[] = [];
	const rest: string[] = [];
	if (f.honeypot === 'yes') warn.push('Flagged as a honeypot: you may not be able to exit');
	if (f.freeze_authority === true) warn.push('Issuer can freeze tokens');
	if (f.mint_authority === true) warn.push('Issuer can mint more tokens');
	if (f.top10_pct !== null && f.top10_pct >= 50) warn.push(`Top 10 hold ${pct(f.top10_pct)}`);
	if (f.liquidity_usd === null) warn.push('No trading pools found');
	else if (f.liquidity_usd < 25_000) warn.push(`Only ${usd(f.liquidity_usd)} can be traded`);
	else rest.push(`Liquidity ${usd(f.liquidity_usd)}`);
	if (f.pool_age_hours !== null) rest.push(`Pool ${age(f.pool_age_hours)} old`);
	// Say so when both authorities are revoked: otherwise "no warning" and "not checked" look the same.
	if (f.mint_authority === false && f.freeze_authority === false) rest.push("Issuer can't mint more or freeze tokens");
	if (f.top10_pct !== null && f.top10_pct < 50) rest.push(`Top 10 hold ${pct(f.top10_pct)}`);
	if (f.change_24h_pct !== null) rest.push(`${pct(f.change_24h_pct, true)} in 24 h`);
	return [...warn, ...rest].slice(0, 5);
}

export function buildCard(info: CgInfo | null, pools: CgPools | null, mint: string, now: number): Card {
	const a = info?.data?.attributes ?? {};
	const facts = buildFacts(info, pools, mint, now);
	return {
		type: 'card',
		token: mint,
		symbol: cleanSymbol(a.symbol),
		name: a.name ?? null,
		facts,
		lines: buildLines(facts),
		attribution: ATTRIBUTION,
		fetched_at: new Date(now).toISOString(),
		cache: 'miss',
	};
}

export function unknownCard(token: string): Unknown {
	return {
		type: 'unknown',
		token,
		message: token.startsWith('$') ? `No Solana token called ${token} found` : 'No market data found for this address',
		attribution: ATTRIBUTION,
	};
}

// ---------- ticker candidates ----------

/**
 * Groups search results by base token, keeps exact (case-insensitive) symbol matches,
 * ranks listed-on-CoinGecko first, then by the token's deepest pool, returns up to 3.
 * Never picks one for the user.
 */
export function buildCandidates(search: CgSearch | null, ticker: string, now: number): Candidates | Unknown {
	const want = ticker.replace(/^\$/, '').toUpperCase();
	const tokens = new Map<string, { symbol: string; name: string | null; listed: boolean }>();
	for (const inc of search?.included ?? []) {
		if (inc.type !== 'token' || !inc.id?.startsWith('solana_')) continue;
		const sym = cleanSymbol(inc.attributes?.symbol);
		if (sym && sym.toUpperCase() === want) tokens.set(inc.id.slice(7), { symbol: sym, name: inc.attributes?.name ?? null, listed: !!inc.attributes?.coingecko_coin_id });
	}
	const best = new Map<string, Candidate>();
	for (const p of search?.data ?? []) {
		const mint = mintOf(p.relationships?.base_token);
		if (!mint || !tokens.has(mint)) continue;
		const liq = num(p.attributes?.reserve_in_usd);
		const prev = best.get(mint);
		if (!prev || (liq ?? -1) > (prev.liquidity_usd ?? -1)) {
			const t = tokens.get(mint)!;
			best.set(mint, {
				mint,
				symbol: t.symbol,
				name: t.name,
				liquidity_usd: liq,
				pool_age_hours: roundTo(hoursSince(p.attributes?.pool_created_at, now), 1),
				listed: t.listed,
			});
		}
	}
	// Listed-on-CoinGecko first (search liquidity is pool-level and can favour copycats), then deepest pool.
	const list = [...best.values()]
		.sort((x, y) => Number(y.listed) - Number(x.listed) || (y.liquidity_usd ?? -1) - (x.liquidity_usd ?? -1))
		.slice(0, 3);
	if (list.length === 0) return unknownCard(ticker);
	return { type: 'candidates', token: ticker, candidates: list, attribution: ATTRIBUTION, fetched_at: new Date(now).toISOString(), cache: 'miss' };
}

function roundTo(v: number | null, digits: number): number | null {
	if (v === null) return null;
	const m = 10 ** digits;
	return Math.round(v * m) / m;
}
