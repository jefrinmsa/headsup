// Response types (API.md §2). Keep in sync with app/lib/worker.ts.

export type Attribution = { text: 'Data by CoinGecko API'; url: 'https://www.coingecko.com/en/api' };

export const ATTRIBUTION: Attribution = { text: 'Data by CoinGecko API', url: 'https://www.coingecko.com/en/api' };

export type CardFacts = {
	liquidity_usd: number | null;
	pool_age_hours: number | null;
	price_usd: number | null;
	change_24h_pct: number | null;
	mint_authority: boolean | null;
	freeze_authority: boolean | null;
	top10_pct: number | null;
	honeypot: 'yes' | 'no' | 'unknown';
	gt_score: number | null;
	pools_count: number;
	top_pool: { address: string; dex: string | null } | null;
};

export type Held = { amount: number; amount_raw: string; decimals: number; value_usd: number | null };

export type Card = {
	type: 'card';
	token: string;
	symbol: string | null;
	name: string | null;
	facts: CardFacts;
	lines: string[];
	held?: Held;
	attribution: Attribution;
	fetched_at: string;
	cache: 'hit' | 'miss';
};

export type Candidate = {
	mint: string;
	symbol: string;
	name: string | null;
	liquidity_usd: number | null;
	pool_age_hours: number | null;
	/** Token has a CoinGecko coin page (coingecko_coin_id present). A fact, used only for ordering. */
	listed: boolean;
};

export type Candidates = {
	type: 'candidates';
	token: string;
	candidates: Candidate[];
	attribution: Attribution;
	fetched_at: string;
	cache: 'hit' | 'miss';
};

export type Unknown = { type: 'unknown'; token: string; message: string; attribution: Attribution };

export type ErrorCard = { type: 'error'; token: string; message: string; retry_after_s?: number };

export type AnyCard = Card | Candidates | Unknown | ErrorCard;
