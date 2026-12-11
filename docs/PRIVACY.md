# Heads Up: Privacy Policy

*Last updated: 11 Dec 2026*

Heads Up asks for **notification access**, which is a sensitive permission. This page explains exactly what we do with it.

## What Heads Up reads

- Only notifications from the chat apps **you turn on** in Heads Up (for example Telegram, WhatsApp, Discord, X, Signal). Banking and authenticator apps are never offered.
- From those notifications, Heads Up reads the visible text in memory to look for Solana token addresses and `$TICKER` symbols.

## What happens to the message text

- It is processed **on your phone**, for a few milliseconds, to find token strings.
- It is **never stored, never logged and never sent anywhere**: not to our server, not to CoinGecko, not to anyone.
- The sender's name and the chat name are never stored or sent.

## What leaves your phone

| Data | Sent to | Why |
|---|---|---|
| The detected token string (an address or `$TICKER`) | Heads Up server (Cloudflare Worker), which queries CoinGecko | To build the fact card |
| Your public wallet address, **only if you turn on "Personalise cards"** | Heads Up server → CoinGecko | To show "You hold $X of this" |
| Transactions you approve in your wallet | Solana network, Jupiter (for swaps) | To perform the action you chose |

**Activity → Network log** in the app shows every request Heads Up made, so you can check this list yourself.

## What we store

- **On your phone:** detected tokens (token, source app, time), the network log, your app choices and your watchlist. Clear it any time in Settings → Clear data, or by uninstalling.
- **On our server:** cached CoinGecko facts per token (1 hour) and wallet balances (10 minutes, keyed by public address). No accounts, no message content and no device identifiers. Push registration is an optional, future feature that would store a push token only after you opt in.

## Keys and funds

Heads Up never sees your private keys. Every transaction is signed in your wallet app (Seed Vault on Seeker) through Mobile Wallet Adapter, and only after you approve it.

## Your controls

- Turn notification access off at any time: Android Settings → Notifications → Device & app notifications.
- Turn individual chat apps off in Heads Up → Settings.
- Turn off "Personalise cards" to stop sending your wallet address.

## Not advice

Heads Up shows market facts from CoinGecko. It does not say whether a token is safe and does not recommend buying or selling.

## Contact

Open an issue on the GitHub repository.
