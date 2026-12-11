// End-to-end check of the sponsored Watch memo (ADR-008) against a running Worker and real devnet.
// Usage: node scripts/watch-e2e.mjs [workerUrl] [--send]
//   without --send: simulates with signature verification (works even if the fee payer is unfunded)
//   with --send:    submits, waits for confirmation and prints the explorer link
// A throwaway wallet key is generated in memory each run; nothing is written to disk.
import {
	createKeyPairSignerFromPrivateKeyBytes,
	getBase64Encoder,
	getBase64EncodedWireTransaction,
	getTransactionDecoder,
	partiallySignTransaction,
} from '@solana/kit';

const args = process.argv.slice(2);
const worker = (args.find((a) => a.startsWith('http')) ?? 'http://localhost:8787').replace(/\/$/, '');
const send = args.includes('--send');
const RPC = 'https://api.devnet.solana.com';
const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';

async function rpc(method, params) {
	const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
	const j = await r.json();
	if (j.error) throw new Error(`${method}: ${j.error.message}`);
	return j.result;
}
async function post(path, body) {
	const t = Date.now();
	const r = await fetch(worker + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
	const j = await r.json();
	console.log(`${path} -> ${r.status} in ${Date.now() - t} ms`);
	if (!r.ok) throw new Error(`${path}: ${JSON.stringify(j)}`);
	return j;
}

const wallet = await createKeyPairSignerFromPrivateKeyBytes(crypto.getRandomValues(new Uint8Array(32)));
console.log('wallet (throwaway, 0 SOL):', wallet.address);
const { value: bh } = await rpc('getLatestBlockhash', [{ commitment: 'confirmed' }]);
const prep = await post('/v1/watch/prepare', { mint: WIF, wallet: wallet.address, blockhash: bh.blockhash });
console.log('fee payer:', prep.fee_payer, '| memo:', prep.memo);
const decode = (b) => getTransactionDecoder().decode(new Uint8Array(getBase64Encoder().encode(b)));
const signed = await partiallySignTransaction([wallet.keyPair], decode(prep.transaction));
const co = await post('/v1/watch/cosign', { transaction: getBase64EncodedWireTransaction(signed) });
const bal = await rpc('getBalance', [prep.fee_payer]);
console.log('fee payer balance:', bal.value / 1e9, 'SOL');

const sim = await rpc('simulateTransaction', [co.transaction, { encoding: 'base64', sigVerify: true, commitment: 'confirmed' }]);
console.log('simulate (sigVerify):', JSON.stringify(sim.value.err), '| logs:', (sim.value.logs ?? []).join(' / ').slice(0, 300));
if (!send) process.exit(0);

const sig = await rpc('sendTransaction', [co.transaction, { encoding: 'base64', preflightCommitment: 'confirmed' }]);
console.log('signature:', sig);
for (let i = 0; i < 30; i++) {
	await new Promise((r) => setTimeout(r, 1000));
	const st = (await rpc('getSignatureStatuses', [[sig]])).value[0];
	if (st?.err) throw new Error('failed on chain: ' + JSON.stringify(st.err));
	if (st && ['confirmed', 'finalized'].includes(st.confirmationStatus)) {
		console.log(`confirmed after ~${i + 1}s: https://explorer.solana.com/tx/${sig}?cluster=devnet`);
		process.exit(0);
	}
}
console.log('not confirmed within 30 s');
process.exit(1);
