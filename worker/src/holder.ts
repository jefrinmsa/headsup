import { cgGet, cgPaths, type FetchFn } from './coingecko';
import { num, type CgPools } from './card';
import { ATTRIBUTION, type Held } from './types';
import { isPublicKey } from './validate';

type Balance = { network?: string; address?: string; balance?: string; balance_raw?: string; decimals?: number; value_usd?: string | null };
type Balances = { data?: { attributes?: { balances?: Balance[] } } };

export async function holding(env: Env, fetch: FetchFn, wallet: string, mint: string): Promise<Held | undefined> {
	const key = `bal:${wallet}`;
	let balances = await env.CARDS.get<Balance[]>(key, 'json').catch(() => null);
	if (!balances) {
		const response = await cgGet<Balances>(`/onchain/wallets/${wallet}/balances?networks=solana`, env.CG_PRO_API_KEY, fetch);
		if (!response.ok || !Array.isArray(response.json.data?.attributes?.balances)) return;
		balances = response.json.data.attributes.balances;
		await env.CARDS.put(key, JSON.stringify(balances), { expirationTtl: 600 }).catch(() => undefined);
	}
	const row = balances.find((b) => b.network === 'solana' && b.address === mint);
	const amount = num(row?.balance);
	const raw = row?.balance_raw;
	const decimals = row?.decimals;
	if (amount === null || amount <= 0 || !raw || !isRawAmount(raw) || decimals === undefined || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) return;
	return { amount, amount_raw: raw, decimals, value_usd: num(row?.value_usd) };
}

export function isRawAmount(value: unknown): value is string {
	return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= 18446744073709551615n;
}

type Candles = { data?: { attributes?: { ohlcv_list?: number[][] } } };
type Events = { data?: Array<{ attributes?: { kind?: string; tx_hash?: string; block_timestamp?: string; volume_in_usd?: string } }> };

export async function tokenDetails(env: Env, fetch: FetchFn, mint: string, now: number) {
	const key = `details:${mint}`;
	const cached = await env.CARDS.get(key, 'json').catch(() => null);
	if (cached) return cached;
	const result = await cgGet<CgPools>(cgPaths.tokenPools(mint), env.CG_PRO_API_KEY, fetch);
	if (!result.ok && result.status !== 404) return null;
	const pools = (result.ok ? result.json.data ?? [] : []).flatMap((p) => {
		const a = p.attributes;
		if (!a?.address || !isPublicKey(a.address)) return [];
		return [{ address: a.address, name: a.name ?? null, dex: p.relationships?.dex?.data?.id ?? null, liquidity_usd: num(a.reserve_in_usd), side: p.relationships?.quote_token?.data?.id === `solana_${mint}` ? 'quote' : 'base' }];
	}).sort((a, b) => (b.liquidity_usd ?? 0) - (a.liquidity_usd ?? 0)).slice(0, 3);
	const top = pools[0];
	let candles: Array<{ at: number; close: number }> | null = null;
	let liquidity_events: 'unavailable' | 'error' | Array<{ at: string; tx: string; usd: number | null }> = 'unavailable';
	if (top) {
		const path = `/onchain/networks/solana/pools/${top.address}`;
		const covered = top.dex === 'pumpswap' || top.dex === 'meteora-damm-v2' || top.dex === 'meteora-v2';
		const [chart, removals] = await Promise.all([
			cgGet<Candles>(`${path}/ohlcv/hour?limit=24&currency=usd&token=${top.side}&include_empty_intervals=true`, env.CG_PRO_API_KEY, fetch),
			covered ? cgGet<Events>(`${path}/liquidity_events?kind=remove&per_page=50`, env.CG_PRO_API_KEY, fetch) : null,
		]);
		if (chart.ok) candles = (chart.json.data?.attributes?.ohlcv_list ?? [])
			.filter((c) => Number.isFinite(c[0]) && c[0] * 1000 >= now - 25 * 3600_000 && Number.isFinite(c[4]) && c[4] >= 0)
			.map((c) => ({ at: c[0], close: c[4] })).sort((a, b) => a.at - b.at);
		if (removals) liquidity_events = removals.ok ? (removals.json.data ?? []).flatMap(({ attributes: a }) => {
			if (a?.kind !== 'remove' || !a.tx_hash || !a.block_timestamp || !(Date.parse(a.block_timestamp) >= now - 86400_000)) return [];
			return [{ at: a.block_timestamp, tx: a.tx_hash, usd: num(a.volume_in_usd) }];
		}) : 'error';
	}
	const details = { type: 'details', mint, pools, candles, liquidity_events, fetched_at: new Date(now).toISOString(), attribution: ATTRIBUTION };
	if (candles !== null && liquidity_events !== 'error') await env.CARDS.put(key, JSON.stringify(details), { expirationTtl: 300 }).catch(() => undefined);
	return details;
}
