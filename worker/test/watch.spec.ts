import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
	address,
	appendTransactionMessageInstruction,
	compileTransaction,
	createKeyPairSignerFromPrivateKeyBytes,
	createNoopSigner,
	createTransactionMessage,
	getAddressEncoder,
	getBase58Decoder,
	getBase64Encoder,
	getBase64EncodedWireTransaction,
	getPublicKeyFromAddress,
	getTransactionDecoder,
	partiallySignTransaction,
	pipe,
	setTransactionMessageFeePayer,
	setTransactionMessageLifetimeUsingBlockhash,
	verifySignature,
	type Blockhash,
	type KeyPairSigner,
	type Transaction,
} from '@solana/kit';
import { getAddMemoInstruction } from '@solana-program/memo';
import { handle, type Deps } from '../src/app';
import { WALLET_LIMIT_PER_HOUR } from '../src/watch';

const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
const NOW = Date.parse('2026-12-11T05:00:00Z');
const BLOCKHASH = 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N';

async function signerFromSeed(n: number): Promise<KeyPairSigner> {
	return createKeyPairSignerFromPrivateKeyBytes(new Uint8Array(32).fill(n));
}

/** base58 of seed||pubkey, the 64-byte form the secret is stored in. */
async function secretOf(n: number): Promise<string> {
	const s = await signerFromSeed(n);
	const full = new Uint8Array(64);
	full.set(new Uint8Array(32).fill(n), 0);
	full.set(new Uint8Array(getAddressEncoder().encode(s.address)), 32);
	return getBase58Decoder().decode(full);
}

const PAYER_SEED = 7;
const testEnv = async (extra: Partial<Env> = {}) =>
	({ ...env, CG_PRO_API_KEY: 'test-key', DEVNET_FEE_PAYER_KEY: await secretOf(PAYER_SEED), ...extra }) as Env;

/** The Worker must never touch the network for Watch: any fetch fails the test. */
function noNet() {
	const calls: string[] = [];
	const deps: Deps = {
		fetch: async (input) => {
			calls.push(input);
			throw new Error(`unexpected fetch ${input}`);
		},
		now: () => NOW,
	};
	return { deps, calls };
}

const post = async (path: string, body: unknown, deps: Deps, e?: Env, headers: Record<string, string> = { 'content-type': 'application/json' }) =>
	handle(
		new Request(`http://w${path}`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }),
		e ?? (await testEnv()),
		deps,
	);

const decode = (b64: string) => getTransactionDecoder().decode(new Uint8Array(getBase64Encoder().encode(b64)));
const encode = (tx: Transaction) => getBase64EncodedWireTransaction(tx);

async function prepared(wallet: KeyPairSigner, deps: Deps) {
	const res = await post('/v1/watch/prepare', { mint: WIF, wallet: wallet.address, blockhash: BLOCKHASH }, deps);
	expect(res.status).toBe(200);
	return (await res.json()) as { transaction: string; fee_payer: string; memo: string };
}

/** Builds a transaction the way an attacker might, then has the wallet sign it. */
async function forged(wallet: KeyPairSigner, feePayer: string, build: (m: ReturnType<typeof baseMsg>) => Parameters<typeof compileTransaction>[0]) {
	const tx = compileTransaction(build(baseMsg(feePayer)));
	return partiallySignTransaction([wallet.keyPair], tx);
}

function baseMsg(feePayer: string) {
	return pipe(
		createTransactionMessage({ version: 0 }),
		(m) => setTransactionMessageFeePayer(address(feePayer), m),
		(m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: BLOCKHASH as Blockhash, lastValidBlockHeight: 1000n }, m),
	);
}

describe('/v1/watch/prepare', () => {
	it('builds an unsigned v0 memo tx paid by the Worker, with the wallet as memo signer, without network', async () => {
		const wallet = await signerFromSeed(1);
		const payer = await signerFromSeed(PAYER_SEED);
		const { deps, calls } = noNet();
		const p = await prepared(wallet, deps);
		expect(p.fee_payer).toBe(payer.address);
		expect(p.memo).toBe(`headsup:watch:${WIF}`);
		const tx = decode(p.transaction);
		expect(Object.keys(tx.signatures)).toEqual([payer.address, wallet.address]);
		expect(Object.values(tx.signatures).every((s) => s === null || s.every((b) => b === 0))).toBe(true);
		expect(calls).toHaveLength(0);
	});

	it('rejects bad bodies', async () => {
		const wallet = await signerFromSeed(1);
		const { deps } = noNet();
		const ok = { mint: WIF, wallet: wallet.address, blockhash: BLOCKHASH };
		const cases: Array<[unknown, Record<string, string>?]> = [
			[{ mint: WIF, wallet: wallet.address }],
			[{ ...ok, extra: 'x' }],
			[{ ...ok, mint: 'notamint' }],
			[{ ...ok, wallet: 'nope' }],
			[{ ...ok, wallet: 5 }],
			[{ ...ok, blockhash: 'short' }],
			[{ ...ok, blockhash: '0OIl' + BLOCKHASH.slice(4) }],
			['[1,2]'],
			['not json'],
			[ok, { 'content-type': 'text/plain' }],
			[JSON.stringify({ ...ok, pad: 'x'.repeat(5000) })],
		];
		for (const [body, headers] of cases) {
			const res = await post('/v1/watch/prepare', body, deps, undefined, headers);
			expect(res.status, JSON.stringify(body).slice(0, 80)).toBe(400);
		}
	});

	it('refuses GET, query params, unknown paths and the fee payer as wallet', async () => {
		const { deps } = noNet();
		const e = await testEnv();
		expect((await handle(new Request('http://w/v1/watch/prepare'), e, deps)).status).toBe(405);
		expect((await handle(new Request('http://w/v1/watch/cosign'), e, deps)).status).toBe(405);
		expect((await post('/v1/watch/prepare?x=1', {}, deps)).status).toBe(400);
		expect((await post('/v1/watch/send', {}, deps)).status).toBe(404);
		expect((await handle(new Request('http://w/v1/card?token=WIF', { method: 'POST' }), e, deps)).status).toBe(405);
		const payer = await signerFromSeed(PAYER_SEED);
		expect((await post('/v1/watch/prepare', { mint: WIF, wallet: payer.address, blockhash: BLOCKHASH }, deps)).status).toBe(400);
	});

	it('answers 503 when no fee payer is configured', async () => {
		const wallet = await signerFromSeed(1);
		for (const key of ['', 'notbase58!', '1111']) {
			const e = await testEnv({ DEVNET_FEE_PAYER_KEY: key });
			const r1 = await post('/v1/watch/prepare', { mint: WIF, wallet: wallet.address, blockhash: BLOCKHASH }, noNet().deps, e);
			expect(r1.status, key).toBe(503);
			expect(await r1.json()).toMatchObject({ error: 'sponsor_unavailable' });
			const r2 = await post('/v1/watch/cosign', { transaction: 'AAAA' }, noNet().deps, e);
			expect(r2.status, key).toBe(503);
		}
	});
});

describe('/v1/watch/cosign', () => {
	it('adds a valid fee-payer signature to a wallet-signed memo tx (happy path)', async () => {
		const wallet = await signerFromSeed(2);
		const payer = await signerFromSeed(PAYER_SEED);
		const { deps, calls } = noNet();
		const p = await prepared(wallet, deps);
		const signed = await partiallySignTransaction([wallet.keyPair], decode(p.transaction));
		const res = await post('/v1/watch/cosign', { transaction: encode(signed) }, deps);
		expect(res.status).toBe(200);
		const body = (await res.json()) as { transaction: string; mint: string };
		expect(body.mint).toBe(WIF);
		const tx = decode(body.transaction);
		expect(Object.keys(tx.signatures)).toEqual([payer.address, wallet.address]);
		for (const [addr, sig] of Object.entries(tx.signatures)) {
			expect(sig).not.toBeNull();
			expect(await verifySignature(await getPublicKeyFromAddress(address(addr)), sig!, tx.messageBytes)).toBe(true);
		}
		expect(tx.messageBytes).toEqual(signed.messageBytes);
		expect(calls).toHaveLength(0);
	});

	it('never signs anything but the exact memo shape', async () => {
		const wallet = await signerFromSeed(5);
		const other = await signerFromSeed(6);
		const payer = await signerFromSeed(PAYER_SEED);
		const { deps } = noNet();
		const p = await prepared(wallet, deps);
		const unsigned = decode(p.transaction);
		const memoIx = (text: string, s = wallet) => getAddMemoInstruction({ memo: text, signers: [createNoopSigner(s.address)] });
		const otherMsg = await forged(wallet, payer.address, (m) => appendTransactionMessageInstruction(memoIx(`headsup:watch:${WIF}x`), m));

		const bad: Array<[string, Transaction]> = [
			['unsigned by wallet', unsigned],
			['wallet sig from another message', { ...unsigned, signatures: { ...unsigned.signatures, [wallet.address]: otherMsg.signatures[wallet.address] } } as Transaction],
			['signed by another key in the wallet slot', { ...unsigned, signatures: { ...unsigned.signatures, [wallet.address]: (await partiallySignTransaction([other.keyPair], compileTransaction(appendTransactionMessageInstruction(memoIx(`headsup:watch:${WIF}`, other), baseMsg(payer.address))))).signatures[other.address] } } as Transaction],
			['fee payer already signed', await partiallySignTransaction([payer.keyPair, wallet.keyPair], unsigned)],
			['other memo text', await forged(wallet, payer.address, (m) => appendTransactionMessageInstruction(memoIx('hello'), m))],
			['memo with bad mint', await forged(wallet, payer.address, (m) => appendTransactionMessageInstruction(memoIx('headsup:watch:notamint'), m))],
			['memo with trailing text', await forged(wallet, payer.address, (m) => appendTransactionMessageInstruction(memoIx(`headsup:watch:${WIF} hi`), m))],
			['two memos', await forged(wallet, payer.address, (m) => appendTransactionMessageInstruction(memoIx(`headsup:watch:${WIF}`), appendTransactionMessageInstruction(memoIx(`headsup:watch:${WIF}`), m)))],
			['memo with no signer (wallet not in tx)', compileTransaction(appendTransactionMessageInstruction(getAddMemoInstruction({ memo: `headsup:watch:${WIF}` }), baseMsg(payer.address)))],
			['someone else pays', await forged(wallet, other.address, (m) => appendTransactionMessageInstruction(memoIx(`headsup:watch:${WIF}`), m))],
			['wallet pays itself', await forged(wallet, wallet.address, (m) => appendTransactionMessageInstruction(memoIx(`headsup:watch:${WIF}`), m))],
			['payer as memo signer (wallet not in tx)', compileTransaction(appendTransactionMessageInstruction(memoIx(`headsup:watch:${WIF}`, payer), baseMsg(payer.address)))],
			['extra signer', await partiallySignTransaction([other.keyPair], await forged(wallet, payer.address, (m) => appendTransactionMessageInstruction(getAddMemoInstruction({ memo: `headsup:watch:${WIF}`, signers: [createNoopSigner(wallet.address), createNoopSigner(other.address)] }), m)))],
		];
		for (const [name, tx] of bad) {
			const res = await post('/v1/watch/cosign', { transaction: encode(tx) }, deps);
			expect(res.status, name).toBe(400);
			expect(await res.json(), name).toMatchObject({ error: 'invalid_transaction' });
		}
		for (const junk of ['', '!!!', 'AAAA', btoa('x'.repeat(2000))]) {
			expect((await post('/v1/watch/cosign', { transaction: junk }, deps)).status, junk.slice(0, 10)).toBe(400);
		}
		expect((await post('/v1/watch/cosign', { transaction: 'x', more: 'y' }, deps)).status).toBe(400);
	});

	it(`rate-limits ${WALLET_LIMIT_PER_HOUR} sponsored memos per wallet per hour`, async () => {
		const wallet = await signerFromSeed(9);
		const { deps } = noNet();
		const p = await prepared(wallet, deps);
		const signed = encode(await partiallySignTransaction([wallet.keyPair], decode(p.transaction)));
		for (let i = 0; i < WALLET_LIMIT_PER_HOUR; i++) {
			expect((await post('/v1/watch/cosign', { transaction: signed }, deps)).status).toBe(200);
		}
		const res = await post('/v1/watch/cosign', { transaction: signed }, deps);
		expect(res.status).toBe(429);
		expect(await res.json()).toMatchObject({ error: 'rate_limited' });
		const later = { ...deps, now: () => NOW + 3600_000 };
		expect((await post('/v1/watch/cosign', { transaction: signed }, later)).status).toBe(200);
	});
});
