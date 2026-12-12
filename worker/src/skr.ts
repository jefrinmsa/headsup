// .skr names (AllDomains, Solana Mainnet) for display next to a wallet address. Read-only public data.
// Reverse lookup only: the app never pays or trusts a name, so there is no forward route.
// The primary name (chosen by the wallet) wins; otherwise the first owned name, marked primary: false, because
// anyone can send a name to any wallet. The app always shows the address beside it.
// Needs the MAINNET_RPC_URL secret (public RPCs refuse Workers); answers 503 without it or when mainnet fails.
import { getPrimarySkrDomain, getSkrDomains } from '@solana-mobile/skr-domain';
import { address, createSolanaRpc } from '@solana/kit';

export const SKR_TTL_S = 3600;
export type SkrName = { domain: string | null; primary: boolean };
export type SkrLookup = (wallet: string) => Promise<SkrName>;

export function rpcSkrLookup(rpcUrl: string | undefined): SkrLookup | null {
	if (!rpcUrl || !/^https:\/\//.test(rpcUrl)) return null;
	return async (wallet) => {
		const rpc = createSolanaRpc(rpcUrl);
		const abortSignal = AbortSignal.timeout(5000);
		const primary = await getPrimarySkrDomain(rpc, address(wallet), { abortSignal });
		if (primary) return { domain: primary, primary: true };
		const owned = await getSkrDomains(rpc, address(wallet), { abortSignal });
		return { domain: owned[0] ?? null, primary: false };
	};
}

/** Cached (negatives too) for an hour: names change rarely and every lookup costs RPC calls. */
export async function skrName(cards: KVNamespace, wallet: string, lookup: SkrLookup | null): Promise<SkrName | null> {
	const key = `skr:${wallet}`;
	try {
		const hit = await cards.get<SkrName>(key, 'json');
		if (hit && (hit.domain === null || typeof hit.domain === 'string')) return hit;
	} catch {
		// cache is best-effort
	}
	if (!lookup) return null;
	let name: SkrName;
	try {
		name = await lookup(wallet);
	} catch {
		return null; // an outage must not read as "no name"
	}
	if (name.domain !== null && !/^[a-z0-9-]{1,63}\.skr$/.test(name.domain)) name = { domain: null, primary: false };
	try {
		await cards.put(key, JSON.stringify(name), { expirationTtl: SKR_TTL_S });
	} catch {
		// best-effort
	}
	return name;
}
