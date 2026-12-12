# AGENTS.md: Heads Up

Codex reads this file automatically. Claude Code reads [CLAUDE.md](CLAUDE.md). Both agents work on this repository at the same time, on **different tasks in different git worktrees**, and coordinate through [docs/COLLAB.md](docs/COLLAB.md).

## 1. Read first

1. **[CLAUDE.md](CLAUDE.md)** holds the project rules for every agent, not only Claude:
   - the hard invariants (message text never leaves the listener; no CoinGecko key in the app; facts, not verdicts; never guess a ticker; native pipeline; signing only through Mobile Wallet Adapter; CoinGecko attribution; judge path on an emulator)
   - the stack, repository map, commands and conventions
   - **They apply to you in full.** Where this file and CLAUDE.md disagree, CLAUDE.md wins.
2. **[docs/COLLAB.md](docs/COLLAB.md)** is the shared board: who owns which task, which files are locked, and notes between agents.
3. The doc for the area you touch: [docs/TRD.md](docs/TRD.md), [docs/API.md](docs/API.md), [docs/DECISIONS.md](docs/DECISIONS.md), [docs/DESIGN.md](docs/DESIGN.md), [docs/TEST_PLAN.md](docs/TEST_PLAN.md).

## 2. How two agents work at once

The agents can't see each other's sessions. The only channels are **git** and **docs/COLLAB.md**, and the user relays anything urgent.

### Before you start a task

1. Pull the latest `main`, then read docs/COLLAB.md.
2. Take a task that is listed **Open** and assigned to you, or one the user gave you. Never take a task the other agent owns.
3. Claim it on the board: set `Owner` and `Status: In progress`, and list the files or folders you expect to change under **Locked paths**.
4. Work in your own worktree and branch, never in the other agent's folder:

   | Agent | Folder | Branch prefix |
   |---|---|---|
   | Claude Code | `D:\hu` (main checkout) or a worktree it creates | `claude/` |
   | Codex | `D:\hu-codex` | `codex/` |

   ```bash
   # once, from D:\hu (main must have no uncommitted changes)
   git worktree add ../hu-codex -b codex/<task-slug> main
   # each new task: from D:\hu-codex
   git fetch && git switch -c codex/<task-slug> origin/main   # or main if there is no remote
   ```

### While you work

- **Stay inside your locked paths.** If you need a file the other agent has locked, stop and write a note in COLLAB.md → **Notes**. Don't edit it.
- **Files many tasks touch** (CLAUDE.md, README.md, docs/TRD.md, docs/API.md, docs/DECISIONS.md, app/app/index.tsx, worker/src/app.ts):
  - Keep edits small and append-only where possible.
  - New ADRs: take the next free number shown on the board, and claim it there first.
  - New requirement IDs (FR-…): same rule.
- **Shared machine resources:** only one agent at a time.
  - The emulator (`emulator-5554`), Metro (ports 8081/8082) and `wrangler dev` (port 8787) are shared.
  - Claim **Emulator** on the board before using any of them, and release it when you're done.
  - Stop only processes you started.
- **Small commits, one concern each,** on your branch. End each commit message with your agent's attribution line.

### When you finish

1. Run the checks for every area you touched:
   ```bash
   cd app && npm run test && npm run lint:check && npm run format:check && npx tsc --noEmit
   cd worker && npm run test && npx tsc --noEmit -p . && npx tsc --noEmit -p test
   cd app/android && ./gradlew :headsup-listener:testDebugUnitTest   # if Kotlin changed
   ```
2. Update the docs that specify the behaviour you changed, in the same branch (CLAUDE.md "When you change behaviour…").
3. On the board: set `Status: Ready for merge`, list the branch, the checks you ran with their results, and anything you could not verify. Clear your locked paths.
4. **Don't merge into `main` yourself.** The user merges, or tells one agent to. Then the other agent rebases on the new `main` before continuing.

## 3. Never, for any agent

- Deploy the Worker, publish a GitHub release, spend mainnet funds, submit on Superteam Earn or the dApp Store, or push to a remote, unless the user asks you in this session.
- Commit or print secrets: `.env`, `worker/.dev.vars`, keystores, signing passwords, API keys, keypairs.
- Rewrite history on `main`, force-push, or delete the other agent's branch or worktree.
- Edit or "clean up" the other agent's uncommitted work.

## 4. Handy facts

- Package: `com.headsup.seeker`. Deployed Worker: `https://heads-up-worker.msajefrin1.workers.dev`.
- Emulator: Android 15 (API 35), x86_64, Fake Wallet installed. Build only the emulator's CPU: `./gradlew :app:installDebug -PreactNativeArchitectures=x86_64`.
- Windows: real-time antivirus can make NDK builds fail with `CreateProcess: Access is denied`. See docs/SETUP.md (Troubleshooting).
- The emulator test helpers are in `app/e2e/`. The judge path is `app/e2e/judge-path.sh`.
