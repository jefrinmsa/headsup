# Heads Up: Privacy Policy

*Last updated: 11 Dec 2026 · applies to version 1.0.0*

Heads Up asks for **notification access**, which is a sensitive permission. This page explains exactly what it does with it. The same policy is in the app under **Settings → Privacy policy**.

## What Heads Up reads

- Only notifications from the chat apps **you switch on** in Heads Up (Telegram, Telegram X, WhatsApp, WhatsApp Business, Discord, X, Signal, Slack, Messages). Other apps are ignored. Banking and authenticator apps are never offered.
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
| **Exit:** selected mint, amount, public wallet address and signed swap | Heads Up server and Jupiter | To quote and submit the swap on Solana Mainnet |
| **Watch:** the token address, your public wallet address and the note your wallet signed | Heads Up server, then Solana **devnet** | To pay the devnet fee and record the note `headsup:watch:<token>` |

Like any website, the server's host (Cloudflare) handles your IP address to deliver requests. **Activity** in the app lists every request Heads Up made, so you can check this table yourself.

## What is stored

- **On your phone:** detected tokens (token, source app, time, whether a card was shown), the network log, your app choices and your watch list. Delete it any time with **Activity → Clear data**, or by uninstalling.
- **On the Heads Up server:** CoinGecko facts per token, cached for up to 1 hour. When holdings are enabled, wallet balance responses are cached for up to 10 minutes under the public address. For Watch, a counter per wallet address for up to 2 hours and a daily total, to limit abuse. No accounts, no message content, no device identifiers.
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
