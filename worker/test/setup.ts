// The vitest pool resolves @solana/kit's *browser* build, which refuses WebCrypto unless
// globalThis.isSecureContext is true. workerd has WebCrypto Ed25519 but no isSecureContext.
// The deployed bundle (wrangler, "workerd" export condition) uses the node build, which has no
// such check (verified: `wrangler deploy --dry-run` output contains no isSecureContext).
(globalThis as { isSecureContext?: boolean }).isSecureContext = true;
