# Physical notification checks

14 Dec 2026. OnePlus CPH2467, Android 14, published v1.2.1. Package and Telegram present, both notification permissions granted and listener service bound. No incoming Telegram result observed before the phone left. This does not verify the new Watch changes.

## OnePlus follow-up, signed v1.2.2 (6)

In-place update from 1.2.1. Telegram 13.4.6, notifications granted and Android listener bound. No message contents collected.

- Locked BONK trial. The tester saw Telegram only and later confirmed BONK under Recent Tokens. Android registered the matching high-importance token card and later recorded cancellation reason 3 (clear all). Detection passed. Lock-screen presentation was unconfirmed on this attempt.
- Unlocked JUP trial with both apps in the background. The tester saw both notifications. Android listed the expected active token card ID -1616439801. Unlocked presentation passed. No latency measured.

- Locked USDC retest. The tester saw both Telegram and Heads Up on the lock screen. Android logged a card enqueue at 21:42:02 and a visibility event at 21:42:03 for the matching active ID 1735110519. Locked presentation passed on this retest. These times do not measure Telegram-to-card latency.

- Duplicate USDC retest. The tester saw only Telegram after resending the address. Android recorded Telegram notification activity at 21:43:16, with the USDC card enqueue count unchanged at one (21:42:02). Listener bound at recheck. No repeat alert observed within the cooldown. Expiry of the full hour was not tested.

- Ticker trials. No new Heads Up post followed the $WIF trial at 21:45:30. In the $BONK retest, Telegram activity at 21:47:34.204 was followed by the matching ticker notification ID 35291374 at 21:47:36.835, distinct from the BONK mint card ID 546878531. The hosted Worker returned two candidates. The tester confirmed both choices in Recent Tokens. Ambiguous ticker selection passed for $BONK. The earlier $WIF miss remains unexplained because both the ticker and chat state differed.

- $WIF retry after the requested Recents removal. The tester saw only Telegram. USB debugging was unauthorized and the phone then disconnected. After reconnection, Android showed the $WIF retry posted at 21:52:17.225 (1158416). The first trial remains unexplained.
- Background $POPCAT trial. Telegram activity at 21:55:19.694, matching post at 21:55:21.158 (-43865847). At recheck, Heads Up was absent from Recents, its listener was bound and both ticker IDs were active on the high-importance cards channel. Android grouped the alerts under ranker_group. The tester saw the cards after expanding the group. Android logged visible events for both $WIF and $POPCAT at 21:58:02. Grouped notification access passed. A separate arrival banner was not observed.

- Hidden-preview trial, $JTO. Telegram posted at 22:00:11 IST. At 22:06:07 Android showed no matching Heads Up enqueue or active card (1146273), and the listener was bound. Consistent with suppression. Tester reported sending with previews off. Exact notification content was not verified. No message contents inspected.

- Preview-on control, $JTO. Tester restored previews, resent the message and initially saw only Telegram, then confirmed $JTO in the expanded group and Recent Tokens. After reconnection, Android recorded Telegram activity at 22:08:13 and the matching $JTO post at 22:08:15.518. The observed off/on comparison matches expectations. No separate banner confirmed.

## Test procedure

Use a dedicated conversation with previews enabled and a second account. Keep Telegram in the background. No USB is needed to see the two notifications. Record only pass/fail, approximate delay and whether a picker or card appeared. Avoid personal chat content and screenshots.

1. Lock the screen and send the WIF mint EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm. Record Telegram delivery separately from Heads Up. Unlock to inspect if the lock screen hides details.
2. Repeat the same mint immediately. Check duplicate suppression. After the cooldown send $WIF and verify ambiguous matches require selection.
3. Swipe Heads Up out of Recents and repeat with a different mint. Do not force stop. Repeat with previews disabled, then with the chat muted. If Android supplies no text, expect no inferred token.
4. On a build containing X16, check a watched token online, retry offline and reconnect. Verify the older check time remains visible after failure, the warning clears after success and temporary feedback expires.
5. Restore the tester's original settings. Disable notification access and USB debugging when finished.

For independent trials record device, Android version, time to first card, setup step requiring help and whether the tester understood Watch. No trials have been counted yet.

## Recovery decision

Defer automatic restoration. A public Watch memo survives local removal. Replaying it could silently re-enable stopped alerts. A future import should be opt-in, verify the connected signer and memo format, deduplicate mints and require selection before starting new monitoring with fresh baselines.
