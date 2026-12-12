// Input validation for every Worker endpoint (FR-W1, API.md §1).
// Anything that is not a well-formed token or wallet is rejected before any upstream call.

const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const B58_INDEX: Record<string, number> = Object.fromEntries([...B58_ALPHABET].map((c, i) => [c, i]));
const B58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TICKER_RE = /^\$[A-Za-z][A-Za-z0-9]{1,9}$/;

/** Decodes base58; returns null on any character outside the alphabet. */
export function base58Decode(s: string): Uint8Array | null {
	let zeros = 0;
	while (zeros < s.length && s[zeros] === '1') zeros++;
	const bytes: number[] = [];
	for (const ch of s) {
		const v = B58_INDEX[ch];
		if (v === undefined) return null;
		let carry = v;
		for (let j = 0; j < bytes.length; j++) {
			carry += bytes[j] * 58;
			bytes[j] = carry & 0xff;
			carry >>= 8;
		}
		while (carry > 0) {
			bytes.push(carry & 0xff);
			carry >>= 8;
		}
	}
	const out = new Uint8Array(zeros + bytes.length);
	for (let i = 0; i < bytes.length; i++) out[zeros + i] = bytes[bytes.length - 1 - i];
	return out;
}

/** True when s is base58, 32–44 chars, and decodes to exactly 32 bytes. */
export function isPublicKey(s: string): boolean {
	return B58_RE.test(s) && base58Decode(s)?.length === 32;
}

export function isTicker(s: string): boolean {
	return TICKER_RE.test(s);
}

export type CardQuery =
	| { ok: true; kind: 'mint'; token: string; wallet: string | null; refresh: boolean }
	| { ok: true; kind: 'ticker'; token: string; wallet: string | null; refresh: boolean }
	| { ok: false; error: 'unknown_param' | 'invalid_token' | 'invalid_wallet' | 'missing_token' };

const CARD_PARAMS = new Set(['token', 'wallet', 'refresh']);

/** Parses and validates `/v1/card` query parameters. Tickers are normalised to upper case. */
export function parseCardQuery(params: URLSearchParams): CardQuery {
	for (const key of params.keys()) if (!CARD_PARAMS.has(key)) return { ok: false, error: 'unknown_param' };
	if (params.getAll('token').length > 1 || params.getAll('wallet').length > 1 || params.getAll('refresh').length > 1)
		return { ok: false, error: 'unknown_param' };
	const refreshRaw = params.get('refresh');
	if (refreshRaw !== null && refreshRaw !== '1') return { ok: false, error: 'unknown_param' };
	const refresh = refreshRaw === '1';
	const token = params.get('token');
	if (token === null || token === '') return { ok: false, error: 'missing_token' };
	const walletRaw = params.get('wallet');
	if (walletRaw !== null && !isPublicKey(walletRaw)) return { ok: false, error: 'invalid_wallet' };
	const wallet = walletRaw ?? null;
	if (isPublicKey(token)) return { ok: true, kind: 'mint', token, wallet, refresh };
	if (isTicker(token)) return { ok: true, kind: 'ticker', token: token.toUpperCase(), wallet, refresh };
	return { ok: false, error: 'invalid_token' };
}
