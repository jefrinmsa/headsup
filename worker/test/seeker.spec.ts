import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
	createKeyPairSignerFromPrivateKeyBytes,
	getAddressEncoder,
	getBase58Decoder,
	getBase64Decoder,
	getBase64Encoder,
	getBase64EncodedWireTransaction,
	getTransactionDecoder,
	partiallySignTransaction,
	signBytes,
	type KeyPairSigner,
} from '@solana/kit';
import { createSignInMessage } from '@solana/wallet-standard-util';
import { handle, type Deps } from '../src/app';
import { SIWS_DOMAIN, SEEKER_TTL_S, verifySiws, type SgtLookup, type SiwsPayload } from '../src/seeker';
import fakewallet from './fixtures/fakewallet-siws.json';
import { SEEKER_LIMIT_PER_HOUR, WALLET_LIMIT_PER_HOUR } from '../src/watch';

const NOW = Date.parse('2026-12-12T10:00:00Z');
const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
const BLOCKHASH = 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N';
const SGT_A = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te';
const SGT_B = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

const signer = (n: number) => createKeyPairSignerFromPrivateKeyBytes(new Uint8Array(32).fill(n));

async function secretOf(n: number): Promise<string> {
	const s = await signer(n);
	const full = new Uint8Array(64);
	full.set(new Uint8Array(32).fill(n), 0);
	full.set(new Uint8Array(getAddressEncoder().encode(s.address)), 32);
	return getBase58Decoder().decode(full);
}

const testEnv = async () => ({ ...env, CG_PRO_API_KEY: 'test-key', DEVNET_FEE_PAYER_KEY: await secretOf(7) }) as Env;
const b64 = (b: Uint8Array) => getBase64Decoder().decode(b);

/** No network: the SGT lookup is injected. Records which addresses were looked up. */
function deps(lookup: SgtLookup | null, now = NOW) {
	const looked: string[] = [];
	const d: Deps = {
		fetch: async (input) => {
			throw new Error(`unexpected fetch ${input}`);
		},
		now: () => now,
		sgtLookup: lookup
			? async (owner) => {
					looked.push(owner);
					return lookup(owner);
				}
			: null,
	};
	return { d, looked };
}

const post = (path: string, body: unknown, d: Deps, e: Env) =>
	handle(
		new Request(`http://w${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
		e,
		d,
	);

async function challenge(d: Deps, e: Env): Promise<SiwsPayload> {
	const res = await post('/v1/seeker/challenge', {}, d, e);
	expect(res.status).toBe(200);
	return (await res.json()) as SiwsPayload;
}

/** What a wallet returns from signIn: the SIWS message for (payload + address), signed by `who`. */
async function signIn(payload: SiwsPayload, addressInMessage: string, who: KeyPairSigner) {
	const signedMessage = createSignInMessage({ ...payload, address: addressInMessage });
	const signature = await signBytes(who.keyPair.privateKey, signedMessage);
	return { signature: b64(new Uint8Array(signature)), signedMessage: b64(signedMessage) };
}

describe('/v1/seeker (ADR-011)', () => {
	it('issues a pinned, single-use payload', async () => {
		const e = await testEnv();
		const { d } = deps(async () => []);
		const p = await challenge(d, e);
		expect(p).toMatchObject({ domain: SIWS_DOMAIN, uri: `https://${SIWS_DOMAIN}`, version: '1', chainId: 'solana:mainnet' });
		expect(p.nonce).toMatch(/^[0-9a-f]{32}$/);
		expect(Date.parse(p.expirationTime) - Date.parse(p.issuedAt)).toBe(300_000);
		expect(await e.CARDS.get(`siws:${p.nonce}`, 'json')).toEqual(p);
		expect((await challenge(d, e)).nonce).not.toBe(p.nonce);
	});

	it('verifies a Seeker owner, checks the SGT of the signing address, and consumes the nonce', async () => {
		const e = await testEnv();
		const wallet = await signer(11);
		const { d, looked } = deps(async () => [SGT_A]);
		const p = await challenge(d, e);
		const body = { address: wallet.address, nonce: p.nonce, ...(await signIn(p, wallet.address, wallet)) };
		const res = await post('/v1/seeker/verify', body, d, e);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			seeker: true,
			devices: 1,
			expires_at: new Date(NOW + SEEKER_TTL_S * 1000).toISOString(),
			watch_limit_per_hour: SEEKER_LIMIT_PER_HOUR,
		});
		expect(looked).toEqual([wallet.address]);
		expect(await e.CARDS.get(`seeker:${wallet.address}`, 'json')).toMatchObject({ mints: [SGT_A] });
		// Replaying the same signature fails: the nonce is gone.
		const again = await post('/v1/seeker/verify', body, d, e);
		expect(again.status).toBe(400);
		expect(await again.json()).toMatchObject({ error: 'expired_nonce' });
	});

	it('says plainly when the wallet holds no SGT, and keeps the normal Watch limit', async () => {
		const e = await testEnv();
		const wallet = await signer(12);
		await e.CARDS.put(`seeker:${wallet.address}`, JSON.stringify({ mints: [SGT_A] }));
		const { d } = deps(async () => []);
		const p = await challenge(d, e);
		const res = await post('/v1/seeker/verify', { address: wallet.address, nonce: p.nonce, ...(await signIn(p, wallet.address, wallet)) }, d, e);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ seeker: false, devices: 0, expires_at: null, watch_limit_per_hour: WALLET_LIMIT_PER_HOUR });
		expect(await e.CARDS.get(`seeker:${wallet.address}`)).toBeNull();
	});

	it('refuses a signature by anyone but the address being verified', async () => {
		const e = await testEnv();
		const owner = await signer(13);
		const attacker = await signer(14);
		const { d, looked } = deps(async () => [SGT_A]);
		const p = await challenge(d, e);
		// The attacker names the Seeker owner's address but signs with their own key.
		const res = await post('/v1/seeker/verify', { address: owner.address, nonce: p.nonce, ...(await signIn(p, owner.address, attacker)) }, d, e);
		expect(res.status).toBe(400);
		expect(await res.json()).toMatchObject({ error: 'invalid_signature' });
		expect(looked).toEqual([]);
	});

	it('refuses a message that differs from the issued payload or names another address', async () => {
		const e = await testEnv();
		const wallet = await signer(15);
		const other = await signer(16);
		const { d } = deps(async () => [SGT_A]);
		const p1 = await challenge(d, e);
		const evil = await signIn({ ...p1, domain: 'evil.example' }, wallet.address, wallet);
		expect((await post('/v1/seeker/verify', { address: wallet.address, nonce: p1.nonce, ...evil }, d, e)).status).toBe(400);
		const p2 = await challenge(d, e);
		const wrongAddress = await signIn(p2, other.address, wallet);
		expect((await post('/v1/seeker/verify', { address: wallet.address, nonce: p2.nonce, ...wrongAddress }, d, e)).status).toBe(400);
	});

	it('refuses expired and unknown nonces, and bad bodies', async () => {
		const e = await testEnv();
		const wallet = await signer(17);
		const { d } = deps(async () => [SGT_A]);
		const p = await challenge(d, e);
		const signed = await signIn(p, wallet.address, wallet);
		const late = deps(async () => [SGT_A], NOW + 301_000).d;
		expect((await post('/v1/seeker/verify', { address: wallet.address, nonce: p.nonce, ...signed }, late, e)).status).toBe(400);
		const unknown = { address: wallet.address, nonce: 'a'.repeat(32), ...signed };
		expect((await post('/v1/seeker/verify', unknown, d, e)).status).toBe(400);
		for (const bad of [
			{ address: wallet.address, nonce: p.nonce, ...signed, extra: 'x' },
			{ address: 'nope', nonce: p.nonce, ...signed },
			{ address: wallet.address, nonce: 'xyz', ...signed },
			{ address: wallet.address, nonce: p.nonce, signature: '!!', signedMessage: signed.signedMessage },
			{ address: wallet.address, nonce: p.nonce, signature: b64(new Uint8Array(10)), signedMessage: signed.signedMessage },
		]) {
			expect((await post('/v1/seeker/verify', bad, d, e)).status, JSON.stringify(bad).slice(0, 60)).toBe(400);
		}
		expect((await post('/v1/seeker/challenge', { x: 1 }, d, e)).status).toBe(400);
		const get = await handle(new Request('http://w/v1/seeker/challenge'), e, d);
		expect(get.status).toBe(405);
	});

	it('answers 503, never "no Seeker", when mainnet is unreachable or not configured', async () => {
		const e = await testEnv();
		const wallet = await signer(18);
		const down = deps(async () => {
			throw new Error('rpc down');
		}).d;
		const p = await challenge(down, e);
		const res = await post('/v1/seeker/verify', { address: wallet.address, nonce: p.nonce, ...(await signIn(p, wallet.address, wallet)) }, down, e);
		expect(res.status).toBe(503);
		expect(await res.json()).toMatchObject({ error: 'seeker_check_unavailable' });
		// No MAINNET_RPC_URL secret: no lookup at all. The challenge is refused, so the wallet is never asked to sign.
		const none = deps(null).d;
		const refused = await post('/v1/seeker/challenge', {}, none, e);
		expect(refused.status).toBe(503);
		expect(await refused.json()).toMatchObject({ error: 'seeker_check_unavailable' });
		// A challenge issued while a provider was configured still can't be verified once it is gone.
		const p2 = await challenge(down, e);
		const res2 = await post('/v1/seeker/verify', { address: wallet.address, nonce: p2.nonce, ...(await signIn(p2, wallet.address, wallet)) }, none, e);
		expect(res2.status).toBe(503);
	});
});

describe('a real wallet signature (fakewallet over MWA, captured from the app)', () => {
	const bytes = (s: string) => new Uint8Array(getBase64Encoder().encode(s));
	const issued = fakewallet.issued as SiwsPayload;

	it('verifies against the payload the Worker issued', () => {
		expect(verifySiws(issued, fakewallet.address, bytes(fakewallet.signature), bytes(fakewallet.signedMessage))).toBe(true);
	});

	it('fails for another address, another payload, or a flipped signature bit', async () => {
		const other = (await signer(31)).address;
		expect(verifySiws(issued, other, bytes(fakewallet.signature), bytes(fakewallet.signedMessage))).toBe(false);
		expect(verifySiws({ ...issued, nonce: 'f'.repeat(32) }, fakewallet.address, bytes(fakewallet.signature), bytes(fakewallet.signedMessage))).toBe(false);
		const sig = bytes(fakewallet.signature);
		sig[0] ^= 1;
		expect(verifySiws(issued, fakewallet.address, sig, bytes(fakewallet.signedMessage))).toBe(false);
	});
});

describe('Watch allowance for verified Seeker owners', () => {
	const decode = (s: string) => getTransactionDecoder().decode(new Uint8Array(getBase64Encoder().encode(s)));

	async function signedWatch(wallet: KeyPairSigner, d: Deps, e: Env): Promise<string> {
		const res = await post('/v1/watch/prepare', { mint: WIF, wallet: wallet.address, blockhash: BLOCKHASH }, d, e);
		const p = (await res.json()) as { transaction: string };
		return getBase64EncodedWireTransaction(await partiallySignTransaction([wallet.keyPair], decode(p.transaction)));
	}

	it(`counts a verified wallet per device at ${SEEKER_LIMIT_PER_HOUR} an hour`, async () => {
		const e = await testEnv();
		const wallet = await signer(21);
		await e.CARDS.put(`seeker:${wallet.address}`, JSON.stringify({ mints: [SGT_A], verified_at: '', expires_at: '' }));
		const { d } = deps(null);
		const tx = await signedWatch(wallet, d, e);
		for (let i = 0; i < SEEKER_LIMIT_PER_HOUR; i++) {
			expect((await post('/v1/watch/cosign', { transaction: tx }, d, e)).status, `memo ${i + 1}`).toBe(200);
		}
		expect((await post('/v1/watch/cosign', { transaction: tx }, d, e)).status).toBe(429);
	});

	it('shares one device allowance across wallets holding the same SGT', async () => {
		const e = await testEnv();
		const a = await signer(22);
		const b = await signer(23);
		for (const w of [a, b]) await e.CARDS.put(`seeker:${w.address}`, JSON.stringify({ mints: [SGT_B], verified_at: '', expires_at: '' }));
		const { d } = deps(null);
		const ta = await signedWatch(a, d, e);
		const tb = await signedWatch(b, d, e);
		for (let i = 0; i < SEEKER_LIMIT_PER_HOUR; i++) {
			expect((await post('/v1/watch/cosign', { transaction: i % 2 ? tb : ta }, d, e)).status).toBe(200);
		}
		expect((await post('/v1/watch/cosign', { transaction: tb }, d, e)).status).toBe(429);
	});

	it(`keeps ${WALLET_LIMIT_PER_HOUR} an hour for unverified wallets`, async () => {
		const e = await testEnv();
		const wallet = await signer(24);
		const { d } = deps(null);
		const tx = await signedWatch(wallet, d, e);
		for (let i = 0; i < WALLET_LIMIT_PER_HOUR; i++) expect((await post('/v1/watch/cosign', { transaction: tx }, d, e)).status).toBe(200);
		expect((await post('/v1/watch/cosign', { transaction: tx }, d, e)).status).toBe(429);
	});
});
