# Heads Up 1.2.2 (6) local release check

14 Dec 2026. Signed at local main 1d609bb with the existing release certificate. No publication. Android 15 AVD headsup_api35, Fake Wallet, sponsored devnet Watch. Includes Claude C7/C8 and Codex X16/X17. Store listing, app tests (130), Kotlin tests (41), Worker tests (69), TypeScript, formatting and lint passed. Both arm64-v8a and x86_64 present. Certificate matched the hosted Digital Asset Links record. Scanned the package against configured credentials. Both installed APKs matched the signed SHA-256.

    c155f045541e1b020d09b415b2f824441b2cce5cb71bbe441418545f4209c94e

The [first memo](https://explorer.solana.com/tx/5Dk6kRMGPEEt5vpHwauwCNGuzSFodVsMaexSe1exSqRLq4iPH3vUogXo4cuTF6r228hZVCg93uuoLW7ADHYF1qY6?cluster=devnet) finalized. A permission label timed out and editing the running script interrupted the first Activity assertion. Activity was checked separately. Changed the harness only to verify the Android grant and running service, then repeated from scratch.

## Second clean install

Uninterrupted exit 0. The [second memo](https://explorer.solana.com/tx/4ywdTRbC4WU1nrRNq9MgqoRzDXES8LG7YPd4HrwgAtAZFSduR8VbbvpYZyxv5g8E7aq7ww6wqhk6g2TxCkMKkHYo?cluster=devnet) finalized with both signatures, one WIF memo and no wallet balance change. Sponsor paid 10,000 devnet lamports. Times include automated taps and scrolling. The app measured 1.2 s for the sample card. Physical Telegram, Seeker ownership, .skr success and mainnet settlement are outside this result.

```text
Fresh install: Heads Up absent, Fake Wallet cleared
Play Protect: App scan recommended → Install without scanning
packageSource: packageSource=3
276ms launch
5109ms onboarding shown
19914ms notifications allowed
39251ms Android: App was denied access
76715ms restricted settings allowed (PIN)
100966ms notification access on (Android grant and listener binding)
105335ms test notification sent
109772ms FIRST CARD READY
121231ms card opened from notification
142516ms wallet: Verification successful (release identity, devnet)
142855ms wallet: authorize app
152938ms wallet: sign
164028ms WATCH CONFIRMED
text="Watching. Devnet confirmed the note."
text="headsup:watch:EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"
213555ms ACTIVITY VERIFIED
text="Tokens seen (1)"
text="Test message · 2 min ago · Card shown in 1.2 s"
text="Network requests (9)"
text="POST api.devnet.solana.com (getSignatureStatuses)"
text="POST api.devnet.solana.com (sendTransaction)"
text="POST /v1/watch/cosign?mint=EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"
text="POST /v1/watch/prepare?mint=EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm&amp;wallet=yBxbXR1HjSqiQJfr9DKGbsEDw9DbpcPomntbe4jt7NZ"
text="POST api.devnet.solana.com (getLatestBlockhash)"
```
