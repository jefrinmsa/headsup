# Heads Up: Privacy Policy

*Last updated: 14 Dec 2026 · applies to version 1.1.0 and later*

Heads Up asks for **notification access**, which is a sensitive permission. This page explains exactly what it does with it. The same policy is in the app under **Settings → Privacy policy**.

## What Heads Up reads

- Only notifications from the supported chat apps **switched on** in Heads Up's list (Telegram, Telegram X, WhatsApp, WhatsApp Business, Discord, X, Signal, Slack, and Messages, which includes SMS). They start switched on once you give notification access; switch off any you don't want read, during setup or in Settings. Other apps are ignored. Banking and authenticator apps are never offered.
- From those notifications, Heads Up reads the visible text in memory to look for Solana token addresses and `$TICKER` symbols.

## What happens to the message text

- It is processed **on your phone**, for a few milliseconds, to find token strings.
- It is **never stored, never logged and never sent anywhere**: not to the Heads Up server, not to CoinGecko, not to anyone.
- The sender's name and the chat name are never stored or sent.

## What leaves your phone

| Data | Sent to | Why |
|---|---|---|
| The detected token string (an address or `$TICKER`) | Heads Up server (a Cloudflare Worker), which asks CoinGecko | To build the fact card |
| **Holdings opt-in:** your public wallet address on mint lookups | Heads Up server and CoinGecko | To show your mainnet balance for that mint |
| **Exit:** selected mint, amount, the token you receive (USDC or SKR), public wallet address and signed swap | Heads Up server and Jupiter | To quote and submit the swap on Solana Mainnet |
| **Watch:** the token address, your public wallet address and the note your wallet signed | Heads Up server (it adds the fee payer's signature); the app then sends the note to Solana **devnet** | To pay the devnet fee and record the note `headsup:watch:<token>` |
| **Watch alerts:** up to 25 watched addresses per check, rotating through longer lists. Android schedules checks about hourly. Manual checks use the same limit | Heads Up server, which asks CoinGecko | To tell you when its liquidity, issuer powers, top holders or price change a lot |
| **.skr name (when a wallet is connected):** your public wallet address | Heads Up server, which reads its `.skr` name on Solana Mainnet through an RPC provider (cached for 1 hour) | To show your name beside the address |
| **Seeker check (only when you tap Verify my Seeker):** your public wallet address and a signed sign-in message | Heads Up server, which reads your wallet's Seeker Genesis Token on Solana Mainnet through an RPC provider | To give Seeker owners a higher Watch allowance |

Like any website, the server's host (Cloudflare) handles your IP address to deliver requests. **Activity** in the app lists every request Heads Up made, so you can check this table yourself.

## What is stored

- **On your phone:** detected tokens (token, source app, time, whether a card was shown), the network log, your app choices, your watch list and the public facts of watched tokens (to compare later checks with). **Activity → Clear data** deletes the tokens, the log, the watch list and the watched facts, and stops sharing holdings. Your chat app choices stay, so an app you switched off is not read again. Uninstalling removes everything from the phone. If backup is on for your phone, Android may include this data in your own Google backup.
- **On the Heads Up server:** CoinGecko facts per token, cached for up to 1 hour. When holdings are enabled, wallet balance responses are cached for up to 10 minutes under the public address. For Watch, a counter per wallet address (or per Seeker Genesis Token) for up to 2 hours and a daily total, to limit abuse. If you verify a Seeker, your public wallet address and its Seeker Genesis Token addresses (both public on-chain) for 7 days. No accounts, no message content, no device identifiers.
- **On Solana devnet:** a Watch note is a public transaction, like everything on a blockchain.

## Keys and funds

Heads Up never sees your private keys. A Watch note is signed in your wallet app (Seed Vault on Seeker) through Mobile Wallet Adapter, and only after you approve it. The Heads Up server pays the devnet fee; the note moves no funds. Exit moves real tokens only after you approve the reviewed mainnet transaction in your wallet.

## Your controls

- Turn notification access off at any time: Android Settings → Notifications → Device & app notifications.
- Turn individual chat apps on or off in Heads Up → Settings.
- Disconnect your wallet in Heads Up → Settings.

- Turn **Show what I hold** off to stop sharing your public address in future card lookups. It is off by default.

## Not advice

Heads Up shows market facts from CoinGecko. It doesn't judge tokens and doesn't tell anyone to trade.

## Contact

Open an issue on the GitHub repository.
