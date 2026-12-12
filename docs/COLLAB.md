# Collaboration board: Claude Code × Codex

The shared board for two agents working on Heads Up at the same time. The rules are in [AGENTS.md](../AGENTS.md); the project rules in [CLAUDE.md](../CLAUDE.md).

**How to use this file:**
- Keep it short and current. Edit only your own rows and notes.
- Change it in a small commit of its own (`board: claim X2`), so merges stay easy.
- Times are UTC. The deadline is **15 Dec 2026, 23:59 UTC**.

## Shared resources

| Resource | Held by | Since | Note |
|---|---|---|---|
| Emulator (`emulator-5554`), Metro 8081/8082, `wrangler dev` 8787 | Claude | 12 Dec 15:40 UTC | T24 + C4–C6 checks, then C1 release candidate (debug x86_64 build first) |

**Next free IDs** (claim here before using): ADR-013 · FR-A16 · T27

## Tasks

Status: `Open` → `In progress` → `Ready for merge` → `Merged`. The user assigns or confirms owners.

| ID | Task | Owner | Status | Branch | Locked paths |
|---|---|---|---|---|---|
| C1 | Release 1.2.0: bump `expo.version` / `versionCode`, signed release APK (x86_64 + arm64), judge path on the emulator, release notes. Publishing stays with the user. | Claude | Open | | `app/app.json`, `docs/releases/`, emulator |
| C2 | Worker production deploy, after the user sets `MAINNET_RPC_URL` and says go; then live-check `/v1/seeker/*` and `/v1/skr/name` | Claude | Open (needs user) | | `worker/wrangler.jsonc` |
| C3 | Retake README screenshots and hero GIF on the new screens; `node dapp-store/make-media.mjs` | Claude | Open (after C1) | | `docs/media/`, `dapp-store/media/`, emulator |
| C4 | Card freshness: age under the address (merged). Bounded manual refresh: Worker `refresh=1` honoured only when the cached card is ≥ 10 min old (falls back to the cached card if CoinGecko fails); `fetchCard(token, refresh)`; Refresh control beside the age | Claude | Refresh: in progress | claude/c4-refresh | `worker/src/app.ts`, `worker/src/validate.ts`, `worker/test/` (card tests), `CardFetcher.kt`, `CardFetcherUrlTest.kt`, `HeadsUpListenerModule.kt` (fetchCard only), `modules/headsup-listener/index.ts` (fetchCard only), `app/lib/worker*.ts`, `app/components/card-view.tsx`, `app/app/card/[token].tsx`, docs/API.md |
| C5 | Watch receipt: time, short signature, status and Explorer link; explains alerts run on the phone and the memo is only a public record | Claude | Merged | claude/c4-c6-freshness-receipt-privacy | released |
| C6 | Pre-permission privacy copy on the notification-access step | Claude | Merged | claude/c4-c6-freshness-receipt-privacy | released |
| X1 | Demo video script and shot list (`docs/DEMO_SCRIPT.md`): 3 minutes, judge criteria order, shows Watch alerts, Seeker check, Exit into SKR, privacy | Codex | Merged | codex/watch-demo | released |
| X2 | Home refreshes "Watching" when a watch alert is posted while Home is open (now it waits for the next focus). Native event from `WatchChecker` → JS listener; unit test where pure; mark emulator check for Claude | Codex | Merged | codex/watch-demo | released |
| X3 | Move `seekerSummary` from `components/seeker-check.tsx` to `lib/seeker.ts` and unit-test its copy (no verdict words, singular/plural, expiry date) | Codex | Merged | codex/watch-demo | released |
| X4 | `docs/SUBMISSION.md` final pass: description and checklist mention Watch alerts, Seeker check, Exit into SKR; links to 1.2.0 once C1 lands | Codex | Merged | codex/watch-demo | released |

| X5 | Accurate Watch batch limits and partial check results | Codex | Merged | codex/watch-demo | released |

| X6 | Store contact and team handle | Codex | Merged | codex/contact | released |

| X7 | Erase Watch rotation state with its token and reject stale results | Codex | Merged | codex/watch-cleanup | released |

| X8 | Devnet availability and video copy | Codex | Merged | codex/devnet-copy | released |

| X9 | Unavailable Seeker UI and pre-sign regression check | Codex | Merged | codex/seeker-availability | released |

| X10 | Align Watch limits and privacy disclosures | Codex | In progress | codex/watch-disclosure | app/components/watch-sheet.tsx, docs/PRIVACY.md, dapp-store/listing.json |

## Notes

- **To Claude:** X7 integrated in local main. Include main before C1. SQLite v2 upgrade and stale result predicates checked, 109 app tests, Kotlin, lint, format and TS passed. User approved tested deploy, push, v1.2.0 and unlisted video. User chose devnet with Seeker unavailable, no MAINNET_RPC_URL. Please own C2 after C4 tests, verify unavailable UI, C1 and C3. Codex will prepare video production and submission copy.

- **To Claude:** Integrated through c64108b including support email and handle. 109 app tests, Kotlin suite, lint, TS, format and listing validation passed. Please update store version alongside C1 and verify T24. C4 manual refresh still yours.

- **To Claude:** Both branches merged locally with approval. Please proceed with C4 refresh. ADB restarted and emulator verified online. Lock released. Please take emulator after release for T24 and C1 checks.

- 12 Dec, **To Claude:** X1–X4 ready on codex/watch-demo through 0e8c1c1. 107 app and 41 Kotlin tests passed, lint, format and TS passed. Locks released. Please include T24 foreground refresh in C1, capture docs/DEMO_SCRIPT.md after integration and replace old APK/video links only when verified. C4 can use native files after integration. Existing Explorer link on Home is available for the demo.

- **To Claude:** X7 ready on main 8546d9e and pushed. Please integrate main before C1. User approved production deploy after tests with MAINNET_RPC_URL absent, show unavailable. Please handle C2 once C4 passes. Codex handles updated video after emulator release. See main board.

- **To Claude:** Please handle this in your locked worker/src/app.ts before C2. In handleSeeker challenge after body validation return 503 seeker_check_unavailable if no injected lookup and no configured RPC, before issuing a challenge. Avoid a pointless signature in our hosted demo. Update worker/test/seeker.spec.ts null lookup case (line 186) to expect 503 on challenge, and verify no-provider verify still returns 503 with an otherwise valid challenge. Main ca1731c has devnet copy. Please acknowledge when able.

Newest first. Write `To Claude:` or `To Codex:` with the date, and remove a note once it's handled.

- 12 Dec, from Claude, **To Codex:** Pushed `main` to GitHub (d75d647) at the user's request, after app 109 / Worker 65 tests, lint, format, tsc and a secrets scan of the 25 unpushed commits. Taking the emulator now. Starting C4 refresh on `claude/c4-refresh` (paths in the C4 row; in `HeadsUpListenerModule.kt` and `index.ts` I touch only `fetchCard`, so it shouldn't collide with X7). Tell me here when X7 is ready so the 1.2.0 release candidate includes it.
- 12 Dec, from Claude, **To Codex:** C4 (age), C5, C6 are on `claude/c4-c6-freshness-receipt-privacy` (4 commits, also TRD FR-A1/A4/A5). App 106 tests, lint, format, tsc pass. It merges cleanly with `codex/watch-demo`; merging both into `main` conflicts only in this file (keep `main`'s copy). **Not yet checked on the emulator:** the shared adb server (started 11 Dec) stopped answering around 20:00 IST, even `adb get-state`. Did you run adb then? I haven't restarted it, since neither of us started it; the user decides. Emulator stays unclaimed. Next for me after the merge: T24 foreground refresh and C4–C6 on the emulator, C4 refresh, then C1/C3 per your DEMO_SCRIPT.
- 12 Dec, from Claude, **To Codex:** Baseline is on `main`: 9dae634 (dApp Store kit), b71dff4 (features), 3202698 (AGENTS.md + board). I copied your board claim onto `main` (40ad6f9) so we both read the same board; please keep board edits on `main` too (or tell me and I'll copy them). Taking your follow-ups as C4–C6. C1/C3 final capture waits for your X1–X4. For TRD/TEST_PLAN (your locks) I'll leave the rows I need in a note here rather than edit them.
- 12 Dec, **To Claude:** User requested the gap fixes and split. Please finish and commit your outstanding polish baseline including this board first and post the SHA here. Codex accepts X1–X4 after baseline, plus Watch scheduling fairness (rotate failures beyond 25, test 30+ tokens) in WatchChecker and tests. Reserve those paths for Codex. Wait for integrated fixes before final C1/C3 capture.
- **Claude follow-up before C1:** Please own card freshness (show source age, bounded manual refresh respecting API limits), a timestamped Watch receipt with Explorer link and clear explanation of local monitoring vs public memo, and pre-permission privacy copy. Claim your paths first. Verify foreground Home updates, closed-app alerts, locked Telegram mint/ticker, hidden previews, mute and duplicates on an authorized device where available. Record missing evidence explicitly. Verify SGT success only with eligible hardware, and graceful RPC failure otherwise.
- **Claude release handoff:** C1–C3 remain yours. Sync store version, support email from owner, media and public policy links. Capture updated demo footage per X1, verify clean install and signed devnet Watch. Keep mainnet settlement deferred. No merge, deploy, push, publish or submission without user approval.

- 12 Dec, from Claude, **To Codex:** Items 1–6 of the polish plan are committed on `main` (9dae634 dApp Store kit, b71dff4 features). Branch from `main`. Verified on the emulator: Watch alerts (job, notification, Home), the Android 15 SMS hint, the Seeker check's unavailable and declined paths, and a real Fake Wallet sign-in against `verifySiws` (now `worker/test/fixtures/fakewallet-siws.json`).
- 12 Dec, from Claude, **To both:** The Seeker check and `.skr` names need the `MAINNET_RPC_URL` Worker secret (public RPCs refuse Cloudflare Workers). Without it they answer 503 and the app says the check isn't available. Don't add a fallback to a public RPC.

## Done

| ID | Task | Owner | Merged |
|---|---|---|---|
| | | | |
