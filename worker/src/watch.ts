// ADR-008: the Worker sponsors the devnet "Watch" memo so a wallet with 0 SOL (Fake Wallet, judges) can sign it.
// The Worker builds the transaction with itself as fee payer; the wallet signs only as the memo signer;
// the Worker then checks the exact shape before adding its signature, so the key can pay for nothing else.
// The Worker never talks to Solana: the public devnet RPC answers 403 to requests from Workers (CF-Worker
// header), so the app fetches the blockhash and submits the co-signed transaction itself.
// DEVNET ONLY. The key (DEVNET_FEE_PAYER_KEY, base58 64-byte secret) is a Worker secret and holds test SOL.

import {
	address,
	appendTransactionMessageInstruction,
	compileTransaction,
	createKeyPairSignerFromBytes,
	createNoopSigner,
	createTransactionMessage,
	getBase58Encoder,
	getBase64Encoder,
	getBase64EncodedWireTransaction,
	getCompiledTransactionMessageDecoder,
	getPublicKeyFromAddress,
	getTransactionDecoder,
	partiallySignTransaction,
	pipe,
	setTransactionMessageFeePayer,
	setTransactionMessageLifetimeUsingBlockhash,
	verifySignature,
	type Address,
	type Blockhash,
	type KeyPairSigner,
	type SignatureBytes,
	type Transaction,
} from '@solana/kit';
import { getAddMemoInstruction, MEMO_PROGRAM_ADDRESS } from '@solana-program/memo';
import { seekerDevice } from './seeker';
import { base58Decode, isPublicKey } from './validate';

export const MEMO_PREFIX = 'headsup:watch:';
export const WALLET_LIMIT_PER_HOUR = 10;
export const GLOBAL_LIMIT_PER_DAY = 500;
/** ADR-011: a wallet verified to hold a Seeker Genesis Token, counted per device (SGT mint). */
export const SEEKER_LIMIT_PER_HOUR = 30;
/** ADR-011: Seeker owners draw from their own daily pool, so other traffic can't use it up. */
export const SEEKER_GLOBAL_LIMIT_PER_DAY = 500;
const MAX_TX_BYTES = 1232; // Solana packet limit

export type WatchEnv = { DEVNET_FEE_PAYER_KEY?: string; CARDS: KVNamespace };
export type WatchError = { ok: false; status: number; error: string; message: string };
type Ok<T> = { ok: true; value: T };

const fail = (status: number, error: string, message: string): WatchError => ({ ok: false, status, error, message });

let cachedSigner: { key: string; signer: KeyPairSigner } | null = null;

/** The fee payer, built once per isolate from the secret. */
export async function feePayer(env: WatchEnv): Promise<KeyPairSigner | null> {
	const key = env.DEVNET_FEE_PAYER_KEY;
	if (!key) return null;
	if (cachedSigner?.key === key) return cachedSigner.signer;
	try {
		const bytes = new Uint8Array(getBase58Encoder().encode(key));
		if (bytes.length !== 64) return null;
		const signer = await createKeyPairSignerFromBytes(bytes);
		cachedSigner = { key, signer };
		return signer;
	} catch {
		return null; // malformed secret: Watch is unavailable, the rest of the Worker keeps working
	}
}

/** A recent blockhash as the app read it from devnet: base58 of 32 bytes. */
export function isBlockhash(s: string): boolean {
	return s.length >= 32 && s.length <= 44 && base58Decode(s)?.length === 32;
}

/** Builds the unsigned memo transaction: fee payer = Worker, memo signer = wallet. */
export async function prepareWatch(
	env: WatchEnv,
	mint: string,
	wallet: string,
	blockhash: string,
): Promise<Ok<{ transaction: string; fee_payer: string; memo: string }> | WatchError> {
	const payer = await feePayer(env);
	if (!payer) return fail(503, 'sponsor_unavailable', 'Watch is not available right now');
	if (wallet === payer.address) return fail(400, 'invalid_wallet', 'Invalid wallet');
	const memo = `${MEMO_PREFIX}${mint}`;
	const tx = pipe(
		createTransactionMessage({ version: 0 }),
		(m) => setTransactionMessageFeePayer(payer.address, m),
		// lastValidBlockHeight is not part of the wire format; the app tracks expiry itself.
		(m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: blockhash as Blockhash, lastValidBlockHeight: 0n }, m),
		(m) => appendTransactionMessageInstruction(getAddMemoInstruction({ memo, signers: [createNoopSigner(address(wallet))] }), m),
		compileTransaction,
	);
	return { ok: true, value: { transaction: getBase64EncodedWireTransaction(tx), fee_payer: payer.address, memo } };
}

/**
 * Accepts only the exact transaction shape prepareWatch builds:
 * v0, no lookup tables, accounts [fee payer, wallet, memo program], one memo instruction whose only
 * account is the wallet and whose data is "headsup:watch:<mint>", a valid wallet signature, and an
 * empty fee-payer signature slot.
 */
export async function verifyWatch(
	tx: Transaction,
	payer: Address,
): Promise<Ok<{ wallet: Address; mint: string }> | WatchError> {
	const bad = (why: string) => fail(400, 'invalid_transaction', why);
	let msg;
	try {
		msg = getCompiledTransactionMessageDecoder().decode(tx.messageBytes);
	} catch {
		return bad('Not a transaction');
	}
	if (msg.version !== 0) return bad('Wrong version');
	if (msg.addressTableLookups && msg.addressTableLookups.length > 0) return bad('Lookup tables are not allowed');
	const keys = msg.staticAccounts;
	const h = msg.header;
	if (keys.length !== 3 || keys[0] !== payer || keys[2] !== MEMO_PROGRAM_ADDRESS) return bad('Unexpected accounts');
	if (h.numSignerAccounts !== 2 || h.numReadonlySignerAccounts !== 1 || h.numReadonlyNonSignerAccounts !== 1) {
		return bad('Unexpected signers');
	}
	const ixs = msg.instructions;
	if (ixs.length !== 1) return bad('Exactly one instruction is allowed');
	const ix = ixs[0];
	if (ix.programAddressIndex !== 2) return bad('Only the memo program is allowed');
	if (!ix.accountIndices || ix.accountIndices.length !== 1 || ix.accountIndices[0] !== 1) return bad('Unexpected memo accounts');
	const data = ix.data ? new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(ix.data) : '';
	if (!data.startsWith(MEMO_PREFIX)) return bad('Unexpected memo');
	const mint = data.slice(MEMO_PREFIX.length);
	if (!isPublicKey(mint)) return bad('Unexpected memo');

	const wallet = keys[1];
	const sigs = tx.signatures as Record<string, SignatureBytes | null>;
	if (Object.keys(sigs).length !== 2) return bad('Unexpected signatures');
	const payerSig = sigs[payer];
	if (payerSig && payerSig.some((b) => b !== 0)) return bad('Fee payer slot must be empty');
	const walletSig = sigs[wallet];
	if (!walletSig || walletSig.every((b) => b === 0)) return bad('The wallet has not signed');
	try {
		const ok = await verifySignature(await getPublicKeyFromAddress(wallet), walletSig, tx.messageBytes);
		if (!ok) return bad('Wallet signature does not match');
	} catch {
		return bad('Wallet signature does not match');
	}
	return { ok: true, value: { wallet, mint } };
}

/**
 * Counts a sponsored memo against the hourly and daily limits. KV is best-effort.
 * A wallet verified to hold a Seeker Genesis Token (ADR-011) is counted per device, at the Seeker limit,
 * from the Seeker pool; any other wallet per wallet address, from the shared pool.
 */
async function underLimits(env: WatchEnv, wallet: string, now: number): Promise<boolean> {
	const hour = new Date(now).toISOString().slice(0, 13);
	const day = hour.slice(0, 10);
	const device = await seekerDevice(env, wallet);
	const wk = device ? `watch:d:${device}:${hour}` : `watch:w:${wallet}:${hour}`;
	const gk = device ? `watch:gs:${day}` : `watch:g:${day}`;
	const perHour = device ? SEEKER_LIMIT_PER_HOUR : WALLET_LIMIT_PER_HOUR;
	const perDay = device ? SEEKER_GLOBAL_LIMIT_PER_DAY : GLOBAL_LIMIT_PER_DAY;
	try {
		const [w, g] = await Promise.all([env.CARDS.get(wk), env.CARDS.get(gk)]);
		const wn = Number(w ?? 0);
		const gn = Number(g ?? 0);
		if (wn >= perHour || gn >= perDay) return false;
		await Promise.all([
			env.CARDS.put(wk, String(wn + 1), { expirationTtl: 2 * 3600 }),
			env.CARDS.put(gk, String(gn + 1), { expirationTtl: 2 * 86400 }),
		]);
		return true;
	} catch {
		return true;
	}
}

/** Verifies the wallet-signed transaction, counts it against the limits, and adds the fee payer's signature. */
export async function cosignWatch(
	env: WatchEnv,
	txBase64: string,
	now: number,
): Promise<Ok<{ transaction: string; mint: string }> | WatchError> {
	const payer = await feePayer(env);
	if (!payer) return fail(503, 'sponsor_unavailable', 'Watch is not available right now');
	let bytes: Uint8Array;
	try {
		bytes = new Uint8Array(getBase64Encoder().encode(txBase64));
	} catch {
		return fail(400, 'invalid_transaction', 'Not base64');
	}
	if (bytes.length === 0 || bytes.length > MAX_TX_BYTES) return fail(400, 'invalid_transaction', 'Wrong size');
	let tx: Transaction;
	try {
		tx = getTransactionDecoder().decode(bytes);
	} catch {
		return fail(400, 'invalid_transaction', 'Not a transaction');
	}
	const v = await verifyWatch(tx, payer.address);
	if (!v.ok) return v;
	if (!(await underLimits(env, v.value.wallet, now))) {
		return fail(429, 'rate_limited', 'Too many Watch requests. Try again later.');
	}
	const signed = await partiallySignTransaction([payer.keyPair], tx);
	return { ok: true, value: { transaction: getBase64EncodedWireTransaction(signed), mint: v.value.mint } };
}
