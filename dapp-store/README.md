# Solana dApp Store: ready to submit

Everything the [dApp Store](https://docs.solanamobile.com/dapp-store/intro) asks for is in this folder or in the repo. What is left needs the publisher's own accounts, wallet and SOL, so it is done by hand, not by a script.

The current dApp Store has no `config.yaml`. The listing and the App NFT are created once in the [publisher portal](https://publish.solanamobile.com), and the `dapp-store` CLI then publishes each APK version to that listing.

## Status

| Requirement | Where | Status |
|---|---|---|
| Release APK (not AAB), arm64-v8a, release-signed, not debuggable | GitHub release `heads-up-<version>.apk`, built with `assembleRelease` | ✓ checked by `check.mjs --apk` |
| Package name, fixed forever | `com.headsup.seeker` (`app/app.json`) | ✓ |
| `versionCode` and `versionName` in the file that owns them | `app/app.json` (`expo.android.versionCode`, `expo.version`) | ✓ bump both for every update |
| App name ≤ 25 characters, short description ≤ 50 | [`listing.json`](listing.json) | ✓ |
| Long description, What's new | [`listing.json`](listing.json) | ✓ facts only, credits "Data by CoinGecko API" |
| Icon 512×512 with a background | [`media/icon-512.png`](media/icon-512.png) | ✓ RGB, no transparency |
| Banner 1200×600 | [`media/banner-1200x600.png`](media/banner-1200x600.png) | ✓ |
| 4–8 previews, same size, 9:16 or 16:9, ≤ 3 MB each | [`media/preview-1…7.png`](media) (1080×1920) | ✓ |
| Website (public HTTPS) | <https://github.com/jefrinmsa/headsup> | ✓ |
| Privacy policy (public HTTPS) | [docs/PRIVACY.md](../docs/PRIVACY.md), also in the app | ✓ |
| Terms of use (public HTTPS) | [docs/TERMS.md](../docs/TERMS.md) | ✓ |
| Way to delete your data | Activity → **Clear data** (Heads Up has no accounts) | ✓ |
| Support email | `support_email` in `listing.json` | ☐ the publisher's choice |
| Publisher account with KYC, wallet with SOL, App NFT minted | Publisher portal | ☐ needs the publisher |

Check it all before submitting (from the repo root):

```bash
node dapp-store/check.mjs --online --apk app/dist/heads-up-<version>.apk
```

`--online` checks that the three links answer; `--apk` checks the package name, both version numbers against `app.json`, arm64-v8a, that it is not a debug build and not signed with the debug key, and prints the signing certificate's SHA-256.

## Media

`node dapp-store/make-media.mjs` rebuilds the icon, banner and previews from `app/assets/images` and `docs/screenshots` (needs `ffmpeg`). Rerun it after retaking screenshots, then run `check.mjs`.

## Submitting (publisher, by hand)

These steps are permanent: the publisher wallet holds the App NFT and the release keystore signs every future update. Losing either means relisting from scratch. Keep both out of the repo.

1. **Publisher keypair.** Generate it yourself and keep the file outside the repo: `solana-keygen new --silent --outfile ~/.config/solana/publisher.json`. Back it up.
2. **Portal.** Import that keypair into a wallet, sign in at <https://publish.solanamobile.com>, complete KYC, create the publisher, then add the dApp with the fields from `listing.json` and the files in `media/`. Saving it mints the App NFT (about 0.2 SOL; read the figure the portal shows). Confirm the listing shows both an App NFT and a wallet authority.
3. **API key.** Dashboard → Settings → API keys. Keep it in a secrets manager and pass it on stdin rather than typing it into the shell.
4. **Publish the APK:**

   ```bash
   printf '%s' "$DAPP_STORE_API_KEY" | npx @solana-mobile/dapp-store-cli@latest --api-key-stdin \
     --apk-file app/dist/heads-up-<version>.apk \
     --keypair ~/.config/solana/publisher.json \
     --whats-new "$(node -p "require('./dapp-store/listing.json').whats_new")" \
     --idempotency-key heads-up-<version> \
     --verbose
   ```

   Reuse the same `--idempotency-key` if you retry the same release. The signer needs at least 0.016 SOL.
5. **Review** takes about 3–4 business days; the result comes by email.

## For reviewers

- **Notification access** is the core feature: Heads Up reads notifications only from the chat apps the user switches on, finds token strings on the device and drops the text. The privacy policy and the in-app Privacy screen say this, and Activity lists every network request.
- **Exit** swaps run through Jupiter on Solana Mainnet only after the user reviews the quote and approves it in their wallet. Heads Up never holds keys or funds.
- **No verdicts.** The app shows facts and never recommends buying or selling.
