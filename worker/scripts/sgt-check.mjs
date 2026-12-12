// Live check of the Seeker Genesis Token lookup the Worker uses (ADR-011), run from a computer (public RPCs
// refuse Workers, not computers). Finds a real SGT holder from recent activity on the SGT group, then checks
// that @solana-mobile/skr-genesis-token finds their SGT, and that an ordinary wallet has none.
//   node worker/scripts/sgt-check.mjs [rpc-url]
import { getSeekerGenesisTokens, isSeekerGenesisToken, SGT_GROUP_ADDRESS } from '@solana-mobile/skr-genesis-token'
import { address, createSolanaRpc } from '@solana/kit'

const rpc = createSolanaRpc(process.argv[2] ?? 'https://api.mainnet-beta.solana.com')

// Recent transactions that touched the SGT group mint (each one creates or updates a member mint).
const sigs = await rpc.getSignaturesForAddress(SGT_GROUP_ADDRESS, { limit: 20 }).send()
let found = null
for (const { signature } of sigs) {
  const tx = await rpc.getTransaction(signature, { maxSupportedTransactionVersion: 0, encoding: 'jsonParsed' }).send()
  for (const b of tx?.meta?.postTokenBalances ?? []) {
    if (b.uiTokenAmount.amount === '1' && b.owner && (await isSeekerGenesisToken(rpc, address(b.mint)))) {
      found = { mint: b.mint, owner: b.owner }
      break
    }
  }
  if (found) break
}
if (!found) throw new Error('no SGT holder found in recent group activity; try again later')
console.log(`SGT ${found.mint} held by ${found.owner}`)

const held = await getSeekerGenesisTokens(rpc, address(found.owner))
const ok = held.some((t) => t.mint === found.mint)
console.log(`getSeekerGenesisTokens(holder): ${held.length} SGT(s), includes that mint: ${ok}`)

// The Watch fee payer (ADR-008) is a devnet-only key with no mainnet tokens: it must have no SGT.
const none = await getSeekerGenesisTokens(rpc, address('9dyywXoUhFYGcqbVgxSBTnYdWPiUeGWvLnUoTZ9Rjdmm'))
console.log(`getSeekerGenesisTokens(ordinary wallet): ${none.length} SGT(s)`)
if (!ok || none.length !== 0) process.exit(1)
