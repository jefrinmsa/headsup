// Seeker Genesis Token check (ADR-011). Two halves, both required:
//  1. the wallet proves control by signing a Sign-In With Solana message whose every field the Worker issued
//     (domain, nonce, times, chain) and stored under a single-use nonce for 5 minutes;
//  2. the Worker reads that same address's Token-2022 accounts on mainnet and keeps the mints that decode as
//     Seeker Genesis Tokens (@solana-mobile/skr-genesis-token checks the group member and metadata pointer).
// The verified wallet gets the Seeker Watch allowance (watch.ts): counted per device (SGT mint), from its own
// daily pool. Public Solana RPCs refuse requests from Workers (CF-Worker header), so the mainnet RPC is a
// provider URL kept as the MAINNET_RPC_URL secret; without it the check answers 503 and Watch is unchanged.

import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token';
import { address, createSolanaRpc, getBase58Encoder, getBase64Encoder } from '@solana/kit';
import { verifySignIn } from '@solana/wallet-standard-util';
import { isPublicKey } from './validate';

export const SIWS_TTL_S = 300;
/** How long a verified wallet keeps the Seeker allowance before it has to sign in again. */
export const SEEKER_TTL_S = 7 * 86400;
/** Must match the host of the app's wallet identity (AppConfig.identity.uri), which the wallet shows. */
export const SIWS_DOMAIN = 'heads-up-worker.msajefrin1.workers.dev';
export const SIWS_STATEMENT = 'Heads Up: verify this wallet holds a Seeker Genesis Token. This signs no transaction and moves no funds.';

export type SeekerEnv = { CARDS: KVNamespace; MAINNET_RPC_URL?: string };

/** The Sign-In With Solana payload the Worker issues; the app adds only `address`. */
export type SiwsPayload = {
	domain: string;
	statement: string;
	uri: string;
	version: '1';
	chainId: 'solana:mainnet';
	nonce: string;
	issuedAt: string;
	expirationTime: string;
};

/** What the Worker remembers about a verified wallet. Public data only (mints are public). */
export type SeekerRecord = { mints: string[]; verified_at: string; expires_at: string };

export type SeekerResult =
	| { ok: true; value: { seeker: boolean; devices: number; expires_at: string | null } }
	| { ok: false; status: number; error: string; message: string };

const fail = (status: number, error: string, message: string): SeekerResult => ({ ok: false, status, error, message });

function hex(bytes: Uint8Array): string {
	return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Issues and stores a fresh payload. The nonce is 128 random bits, single use, valid 5 minutes. */
export async function issueChallenge(env: SeekerEnv, now: number): Promise<SiwsPayload> {
	const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
	const payload: SiwsPayload = {
		domain: SIWS_DOMAIN,
		statement: SIWS_STATEMENT,
		uri: `https://${SIWS_DOMAIN}`,
		version: '1',
		// SGTs exist only on mainnet: a signature scoped to another chain proves nothing about a device.
		chainId: 'solana:mainnet',
		nonce,
		issuedAt: new Date(now).toISOString(),
		expirationTime: new Date(now + SIWS_TTL_S * 1000).toISOString(),
	};
	await env.CARDS.put(`siws:${nonce}`, JSON.stringify(payload), { expirationTtl: SIWS_TTL_S });
	return payload;
}

/** Strict base64 → bytes, or null. */
function b64(s: string): Uint8Array | null {
	if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s) || s.length % 4 !== 0) return null;
	try {
		return new Uint8Array(getBase64Encoder().encode(s));
	} catch {
		return null;
	}
}

/**
 * True when `signature` is the wallet at `walletAddress` signing exactly the message built from `issued`
 * plus that address. The verifying key is derived from the address, never taken from the request.
 */
export function verifySiws(issued: SiwsPayload, walletAddress: string, signature: Uint8Array, signedMessage: Uint8Array): boolean {
	if (signature.length !== 64 || signedMessage.length === 0 || signedMessage.length > 2048) return false;
	const publicKey = new Uint8Array(getBase58Encoder().encode(walletAddress));
	if (publicKey.length !== 32) return false;
	try {
		return verifySignIn(
			{ ...issued, address: walletAddress },
			{ account: { address: walletAddress, chains: [], features: [], publicKey }, signature, signedMessage },
		);
	} catch {
		return false;
	}
}

/** Mints of the Seeker Genesis Tokens held by `owner`, sorted. Throws on RPC failure (never "none"). */
export type SgtLookup = (owner: string) => Promise<string[]>;

export function rpcLookup(env: SeekerEnv): SgtLookup | null {
	const url = env.MAINNET_RPC_URL;
	if (!url || !/^https:\/\//.test(url)) return null;
	return async (owner) => {
		const rpc = createSolanaRpc(url);
		const tokens = await getSeekerGenesisTokens(rpc, address(owner), { abortSignal: AbortSignal.timeout(5000) });
		return tokens.map((t) => String(t.mint)).sort();
	};
}

/** Consumes the nonce, checks the signature for this address, then looks up that same address's SGTs. */
export async function verifySeeker(
	env: SeekerEnv,
	body: { address: string; nonce: string; signature: string; signedMessage: string },
	lookup: SgtLookup | null,
	now: number,
): Promise<SeekerResult> {
	if (!isPublicKey(body.address)) return fail(400, 'invalid_wallet', 'Invalid wallet');
	if (!/^[0-9a-f]{32}$/.test(body.nonce)) return fail(400, 'invalid_nonce', 'Invalid nonce');
	const signature = b64(body.signature);
	const signedMessage = b64(body.signedMessage);
	if (!signature || !signedMessage) return fail(400, 'invalid_signature', 'Invalid signature');
	if (!lookup) return fail(503, 'seeker_check_unavailable', 'The Seeker check is not available right now');

	// Single use. KV has no atomic get-and-delete: two racing requests with one nonce could both pass, which
	// only verifies the same wallet twice (the result is idempotent), never a different wallet.
	const key = `siws:${body.nonce}`;
	const stored = await env.CARDS.get<SiwsPayload>(key, 'json');
	if (!stored) return fail(400, 'expired_nonce', 'The sign-in request expired. Try again.');
	await env.CARDS.delete(key);
	if (Date.parse(stored.expirationTime) < now) return fail(400, 'expired_nonce', 'The sign-in request expired. Try again.');
	if (!verifySiws(stored, body.address, signature, signedMessage)) return fail(400, 'invalid_signature', 'Invalid signature');

	let mints: string[];
	try {
		mints = await lookup(body.address);
	} catch {
		// An outage must not read as "you don't own a Seeker".
		return fail(503, 'seeker_check_unavailable', 'The Seeker check is not available right now');
	}
	const recordKey = `seeker:${body.address}`;
	if (mints.length === 0) {
		await env.CARDS.delete(recordKey);
		return { ok: true, value: { seeker: false, devices: 0, expires_at: null } };
	}
	const record: SeekerRecord = {
		mints,
		verified_at: new Date(now).toISOString(),
		expires_at: new Date(now + SEEKER_TTL_S * 1000).toISOString(),
	};
	await env.CARDS.put(recordKey, JSON.stringify(record), { expirationTtl: SEEKER_TTL_S });
	return { ok: true, value: { seeker: true, devices: mints.length, expires_at: record.expires_at } };
}

/** The device a verified wallet's Watch allowance is counted under (its first SGT mint), or null. */
export async function seekerDevice(env: SeekerEnv, wallet: string): Promise<string | null> {
	try {
		const r = await env.CARDS.get<SeekerRecord>(`seeker:${wallet}`, 'json');
		return r && Array.isArray(r.mints) && typeof r.mints[0] === 'string' ? r.mints[0] : null;
	} catch {
		return null;
	}
}
