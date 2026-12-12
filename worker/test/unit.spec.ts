import { describe, expect, it } from 'vitest';
import { buildCandidates, buildCard, buildLines, FORBIDDEN_WORDS, hasForbiddenWord, type CgInfo, type CgPools, type CgSearch } from '../src/card';
import { age, pct, usd } from '../src/format';
import { base58Decode, isPublicKey, parseCardQuery } from '../src/validate';
import wifInfo from './fixtures/wif_info.json';
import wifPools from './fixtures/wif_pools.json';
import searchWif from './fixtures/search_wif.json';
import searchBonk from './fixtures/search_bonk.json';
import riskyInfo from './fixtures/risky_info.json';
import riskyPools from './fixtures/risky_pools.json';

const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
const RISKY = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const NOW = Date.parse('2026-12-11T05:00:00Z');

describe('validate', () => {
	it('decodes base58 public keys to 32 bytes', () => {
		expect(base58Decode(WIF)?.length).toBe(32);
		expect(base58Decode('11111111111111111111111111111111')?.length).toBe(32);
		expect(base58Decode('0OIl')).toBeNull();
	});

	it('accepts mints, rejects look-alikes', () => {
		expect(isPublicKey(WIF)).toBe(true);
		expect(isPublicKey(WIF + 'a')).toBe(false); // 45 chars
		expect(isPublicKey('5'.repeat(88))).toBe(false); // signature length
		expect(isPublicKey('EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcj0')).toBe(false); // '0' not base58
		expect(isPublicKey('z'.repeat(44))).toBe(false); // decodes to 33 bytes
	});

	it('parses /v1/card queries (T13)', () => {
		expect(parseCardQuery(new URLSearchParams({ token: WIF }))).toEqual({ ok: true, kind: 'mint', token: WIF, wallet: null, refresh: false });
		expect(parseCardQuery(new URLSearchParams({ token: '$wif' }))).toEqual({ ok: true, kind: 'ticker', token: '$WIF', wallet: null, refresh: false });
		expect(parseCardQuery(new URLSearchParams({ token: WIF, refresh: '1' }))).toEqual({ ok: true, kind: 'mint', token: WIF, wallet: null, refresh: true });
		expect(parseCardQuery(new URLSearchParams({ token: WIF, text: 'hi' }))).toEqual({ ok: false, error: 'unknown_param' });
		expect(parseCardQuery(new URLSearchParams('token=' + WIF + '&token=' + WIF))).toEqual({ ok: false, error: 'unknown_param' });
		expect(parseCardQuery(new URLSearchParams({ token: '$1' }))).toEqual({ ok: false, error: 'invalid_token' });
		expect(parseCardQuery(new URLSearchParams({ token: '$ABCDEFGHIJK' }))).toEqual({ ok: false, error: 'invalid_token' });
		expect(parseCardQuery(new URLSearchParams({ token: 'gm everyone' }))).toEqual({ ok: false, error: 'invalid_token' });
		expect(parseCardQuery(new URLSearchParams({ token: WIF, wallet: 'nope' }))).toEqual({ ok: false, error: 'invalid_wallet' });
		expect(parseCardQuery(new URLSearchParams())).toEqual({ ok: false, error: 'missing_token' });
	});
});

describe('format', () => {
	it('formats USD compactly', () => {
		expect(usd(812)).toBe('$812');
		expect(usd(6100.5)).toBe('$6.1k');
		expect(usd(25_000)).toBe('$25k');
		expect(usd(3_294_629.74)).toBe('$3.3M');
		expect(usd(1_250_000_000)).toBe('$1.3B');
		expect(usd(0.42)).toBe('$0.42');
	});

	it('formats percentages: 0 decimals at ≥ 10, else 1', () => {
		expect(pct(44.9141)).toBe('45%');
		expect(pct(3.14)).toBe('3.1%');
		expect(pct(-1.15, true)).toBe('−1.1%');
		expect(pct(312.4, true)).toBe('+312%');
	});

	it('formats ages', () => {
		expect(age(5.2)).toBe('5 h');
		expect(age(72)).toBe('3 d');
		expect(age(24 * 365 * 3.06)).toBe('3.1 y');
	});
});

describe('mint card (live WIF fixtures)', () => {
	const card = buildCard(wifInfo as CgInfo, wifPools as CgPools, WIF, NOW);

	it('maps CoinGecko strings to typed facts', () => {
		expect(card.symbol).toBe('WIF'); // "$WIF" stripped
		expect(card.name).toBe('dogwifhat');
		expect(card.facts.mint_authority).toBe(false);
		expect(card.facts.freeze_authority).toBe(false);
		expect(card.facts.honeypot).toBe('unknown');
		expect(card.facts.top10_pct).toBeCloseTo(44.9141, 3);
		expect(card.facts.gt_score).toBeCloseTo(78.075, 2);
	});

	it('uses the deepest pool for liquidity, and a base-side pool for price', () => {
		expect(card.facts.pools_count).toBe(20);
		expect(card.facts.liquidity_usd).toBeCloseTo(3294629.7446, 2);
		expect(card.facts.top_pool).toEqual({ address: 'EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx', dex: 'raydium' });
		expect(card.facts.price_usd).toBeCloseTo(0.1164936047, 8);
		expect(card.facts.change_24h_pct).toBeCloseTo(-1.15, 2);
	});

	it('builds plain lines with no warnings for an old liquid token', () => {
		expect(card.lines).toEqual([
			'Liquidity $3.3M',
			'Pool 3.1 y old',
			"Issuer can't mint more or freeze tokens",
			'Top 10 hold 45%',
			'−1.1% in 24 h',
		]);
		expect(card.attribution.text).toBe('Data by CoinGecko API');
	});
});

describe('mint card (synthetic risky token)', () => {
	const card = buildCard(riskyInfo as CgInfo, riskyPools as CgPools, RISKY, NOW);

	it('puts warnings first and caps at 5 lines', () => {
		expect(card.lines).toEqual([
			'Flagged as a honeypot: you may not be able to exit',
			'Issuer can freeze tokens',
			'Issuer can mint more tokens',
			'Top 10 hold 72%',
			'Only $6.1k can be traded',
		]);
		expect(card.facts.pool_age_hours).toBe(5);
		expect(card.symbol).toBe('FROG');
	});

	it('shows age and change when there is room', () => {
		const lines = buildLines({ ...card.facts, honeypot: 'no', freeze_authority: false, mint_authority: false });
		expect(lines).toEqual([
			'Top 10 hold 72%',
			'Only $6.1k can be traded',
			'Pool 5 h old',
			"Issuer can't mint more or freeze tokens",
			'+312% in 24 h',
		]);
	});

	it('says nothing about authorities when either is unknown', () => {
		const lines = buildLines({ ...card.facts, honeypot: 'no', freeze_authority: null, mint_authority: false });
		expect(lines.some((l) => l.startsWith('Issuer'))).toBe(false);
	});

	it('handles a token with info but no pools', () => {
		const c = buildCard(riskyInfo as CgInfo, { data: [] }, RISKY, NOW);
		expect(c.facts.liquidity_usd).toBeNull();
		expect(c.lines).toContain('No trading pools found');
	});
});

describe('ticker candidates (T7)', () => {
	it('keeps exact symbol matches only, sorted by liquidity', () => {
		const r = buildCandidates(searchWif as CgSearch, '$WIF', NOW);
		expect(r.type).toBe('candidates');
		if (r.type !== 'candidates') return;
		expect(r.candidates.map((c) => c.mint)).toEqual([WIF]); // SWIF, KWIF, wifout etc. excluded
		expect(r.candidates[0].symbol).toBe('WIF');
		expect(r.candidates[0].liquidity_usd).toBeCloseTo(3294629.7446, 2);
		expect(r.candidates.length).toBeLessThanOrEqual(3);
	});

	it('ranks the CoinGecko-listed token above an unlisted copycat with deeper search liquidity', () => {
		const r = buildCandidates(searchBonk as CgSearch, '$BONK', NOW);
		expect(r.type).toBe('candidates');
		if (r.type !== 'candidates') return;
		expect(r.candidates[0].mint).toBe('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263');
		expect(r.candidates[0].listed).toBe(true);
		expect(r.candidates.some((c) => !c.listed)).toBe(true); // the copycat is still shown, never hidden
	});

	it('returns unknown when nothing matches', () => {
		expect(buildCandidates(searchWif as CgSearch, '$NOPEZZ', NOW).type).toBe('unknown');
		expect(buildCandidates({ data: [], included: [] }, '$WIF', NOW).type).toBe('unknown');
	});

	it('never auto-selects: returns several when several match', () => {
		const s = searchWif as CgSearch;
		const clone: CgSearch = JSON.parse(JSON.stringify(s));
		// make a second token also called $WIF
		const other = clone.included!.find((i) => i.attributes?.symbol !== '$WIF')!;
		other.attributes!.symbol = 'wif';
		const r = buildCandidates(clone, '$WIF', NOW);
		expect(r.type).toBe('candidates');
		if (r.type === 'candidates') expect(r.candidates.length).toBe(2);
	});
});

describe('facts, not verdicts (T14)', () => {
	it('no generated line contains a forbidden word', () => {
		const cards = [buildCard(wifInfo as CgInfo, wifPools as CgPools, WIF, NOW), buildCard(riskyInfo as CgInfo, riskyPools as CgPools, RISKY, NOW)];
		const all = cards.flatMap((c) => [
			...c.lines,
			...buildLines({ ...c.facts, honeypot: 'no', freeze_authority: false, mint_authority: false }),
			...buildLines({ ...c.facts, liquidity_usd: null }),
		]);
		for (const line of all) expect(hasForbiddenWord(line), line).toBe(false);
	});

	it('the guard itself catches each forbidden word', () => {
		for (const w of FORBIDDEN_WORDS) expect(hasForbiddenWord(`This is ${w}`)).toBe(true);
		expect(hasForbiddenWord('Pool is SAFE')).toBe(true);
		expect(hasForbiddenWord('Liquidity $3.3M')).toBe(false);
	});
});
