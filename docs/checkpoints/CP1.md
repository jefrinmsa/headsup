# CP1: Ears (listener + detector, no network)

| | |
|---|---|
| Date | 11 Dec 2026, 11:10 IST |
| Commit | see the `cp1` tag |
| Build | debug, x86_64 |
| Device | AVD `headsup_api35` (Android 15) |
| Module | `app/modules/headsup-listener` (local Expo module, Gradle project `:headsup-listener`) |

## Results

| # | Test | Result | Notes / evidence |
|---|---|---|---|
| 1.1 | Detector corpus (T1, T2) | ✓ | `:headsup-listener:testDebugUnitTest`: 40 cases, **20/20 mints found, 0 false positives** (`TEST-…DetectorCorpusTest.xml`). Base58Test 3/3. |
| 1.2 | Dedupe and flood (T3) | ✓ | DedupeTest 7/7: 1 emit per hour, cross-app dedupe, 3 emit + 3 queued, then drain after 60 s, queue drops the oldest past 20, test bypass, snapshot/restore prunes >2 h |
| 1.3 | Listener enabled | ✓ | `allow_listener` command; panel shows "Listening for tokens" ([screenshot](img/cp1_listener_panel.png)) |
| 1.4 | Mint detected | ✓ | adb post "new gem EKpQ… sending now" → row `EKpQGS..65zcjm · com.android.shell · pending`. Post → recorded in about 1.8 s, which includes adb round trips. |
| 1.5 | Ticker detected | ✓ | "$WIF to the moon" → `$WIF` |
| 1.6 | Noise ignored | ✓ | "gm, meet at 10:30, bring $20" → no row |
| 1.7 | Allowlist enforced (T5) | ✓ | Debug toggle "Stop reading adb test notifications" → post → mentions 4 → 4. Re-enabled → 5. |
| 1.8 | No text stored (T6, part 1) | ✓ | Pulled `headsup.db`: tables `mentions(id, token, source_package, detected_at, card_status, card_latency_ms)` and `network_log(...)`, with no text column. A grep of the DB and prefs for "gem", "sending", "moon", "Alpha Calls" and "ape" finds 0. |
| 1.9 | No text logged | ✓ | `HeadsUp` log lines carry only `token=… pkg=… status=…`. A full `logcat -b all` scan for every test message phrase finds **0 lines**. |
| 1.10 | Survives app close (T19, part 1) | ✓ | Swiped from Recents → post recorded. Stronger test: `kill -9` the app process → Android restarted it (new pid), "listener connected", the next post was recorded with no UI. The dedupe window persisted across the kill (a repeat mint logged `duplicate`). |
| ⟲ | CP0 quick | ✓ | `npm run e2e`: **11 passed, 0 failed** with the new Home layout ([log](cp1_regression_e2e.log)) |

## Invariants
- [x] No message text in logs, storage or network (1.8, 1.9; no network yet)
- [x] No CoinGecko key in the app (the app has no network code yet)
- [ ] Attribution: not applicable yet

## Issues found
1. **Metro served a stale bundle** after files changed (its Windows file watcher stopped noticing edits). Fix: restart Metro with `--clear`. Added to SETUP §8.
2. **No `sqlite3` binary** on the Google Play emulator image. Inspect with `adb exec-out run-as com.headsup.seeker cat databases/headsup.db > h.db` and Python's sqlite3 instead.
3. **Template test `scripts/reset-project.test.ts` fails on Windows** (22 tests) with `EPERM … symlink`: creating symlinks needs Windows Developer Mode. It's environmental and not caused by Heads Up code; the other 34 app tests pass. We never run `reset-project` (it would delete our features).
4. `clearData()` clears the DB and the persisted dedupe map, but not the running service's in-memory window. Fix in P4 when Clear data gets its UI.

## Sign-off
Checkpoint passed: **yes**. Next: P3 (Voice), which needs CP2 as well.
