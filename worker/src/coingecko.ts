// Thin CoinGecko Pro client (FR-W5): key header, 2 s timeout, status-only error reporting.

export const CG_BASE = 'https://pro-api.coingecko.com/api/v3';

export type CgResult<T> = { ok: true; json: T } | { ok: false; status: number; retryAfterS?: number };

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export async function cgGet<T>(path: string, key: string, fetchFn: FetchFn, timeoutMs = 2000): Promise<CgResult<T>> {
	try {
		const res = await fetchFn(`${CG_BASE}${path}`, {
			headers: { 'x-cg-pro-api-key': key, accept: 'application/json' },
			signal: AbortSignal.timeout(timeoutMs),
		});
		if (res.ok) return { ok: true, json: (await res.json()) as T };
		const ra = Number(res.headers.get('retry-after'));
		return { ok: false, status: res.status, retryAfterS: Number.isFinite(ra) && ra > 0 ? ra : undefined };
	} catch {
		return { ok: false, status: 0 }; // timeout or network error
	}
}

const net = 'onchain/networks/solana';

export const cgPaths = {
	tokenInfo: (mint: string) => `/${net}/tokens/${mint}/info`,
	tokenPools: (mint: string) => `/${net}/tokens/${mint}/pools`,
	searchPools: (ticker: string) => `/onchain/search/pools?query=${encodeURIComponent(ticker.replace(/^\$/, ''))}&network=solana&include=base_token`,
};
