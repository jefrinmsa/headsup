# CP0: Walking skeleton

| | |
|---|---|
| Date | 11 Dec 2026, 10:20 IST |
| Commit | see the `cp0` tag |
| Build | debug, x86_64 (`assembleDebug -PreactNativeArchitectures=x86_64`) |
| Device | AVD `headsup_api35` (Pixel 7, Android 15, Google Play image), PIN lock set |
| Wallet | Fake Wallet v2.2.1 (`com.solana.mobilewalletadapter.fakewallet`) |
| Worker | `wrangler dev` (hello world), local `:8787` |

## Results

| # | Test | Result | Notes / evidence |
|---|---|---|---|
| 0.1 | Toolchain | ✓ | JDK 17.0.21.1, adb 37.0.3, emulator 37.3.10, WHPX "installed and usable". `solana-mobile doctor`: "Ready for Solana Mobile development". (It lists "no emulators installed" only because that shell lacked `ANDROID_AVD_HOME`.) |
| 0.2 | Emulator ready | ✓ | `adb devices` shows emulator-5554; `locksettings get-disabled` = false |
| 0.3 | Template runs | ✓ | Bundle 1,999 modules; shows identity "Heads Up" and "Connected to Devnet" ([screenshot](img/cp0_template_app.png)) |
| 0.4 | Wallet connect | ✓ | "Connected to fakewallet account 0" (`B4HaJkemT69qxn3GqSjBUjFar9jU6GenFy3nZWKMp5b4`) |
| 0.5 | Wallet sign | ✓ | Sign message: "Signed a message with …". Send transaction: Fake Wallet signed (authorize), submit simulated, and the app received signature `2ACFyg8f…Bs1MiXL` ([screenshot](img/cp0_send_tx_result.png)). It isn't on the explorer: the account has 0 SOL (see finding 1). |
| 0.5b | Wallet e2e | ✓ | `npm run e2e`: **11 passed, 0 failed**: connect, balance, sign message, sign in, cluster switch ×2, disconnect, decline, internal error, unsupported cluster, invalid payload ([log](cp0_e2e.log)) |
| 0.6 | CoinGecko key | ✓ | `tokens/{WIF}/info`: HTTP 200 in 1.17 s, with authorities, holders and gt_score |
| 0.7 | Worker runs | ✓ | `curl localhost:8787` returns "Hello World!"; Vitest 2/2 |
| 0.8 | Emulator → host | ✓ | From inside the emulator, `toybox nc 10.0.2.2 8787` returns HTTP/1.0 200 "Hello World!" |
| 0.9 | Secrets hygiene | ✓ | `.dev.vars` ignored by git (`git check-ignore`); not in `git ls-files` |

## Invariants
- [x] No message text in logs, storage or network (no feature code yet)
- [x] No CoinGecko key in the app or repo
- [ ] Attribution: not applicable yet (no data screens)

## Findings
1. **The public devnet RPC faucet is closed** (`requestAirdrop` returns 410: "The RPC faucet is closed on this cluster"). Fake Wallet's account has 0 SOL, so a judge can't land a devnet transaction without a funded fee payer. **Decision for P4:** the Worker pays the fee (fee-payer co-sign). See PROTOTYPES P4 and record ADR-008 when it's built.
2. CoinGecko `tokens/{mint}/info` returns authorities and honeypot as the strings `"yes"`, `"no"` or `"unknown"`, symbols with a leading `$`, and top-10 holder share as a string. API.md is updated.
3. Windows build blockers, all fixed and recorded in SETUP.md §8:
   - React Native C++ paths are about 300 characters. Fixed by enabling `LongPathsEnabled`, installing ninja 1.13.2 in the SDK CMake, and moving the repo to `D:\hu`.
   - Flaky downloads. Fixed with Gradle retry properties and a `curl -C -` resume for the system image.
4. Git Bash rewrites `/sdcard/...` paths. Run the e2e script with `MSYS_NO_PATHCONV=1`.
5. After an emulator reboot with a PIN, the device must be unlocked before apps can start (credential-encrypted storage).

## How to rerun CP0 quickly
```bash
# emulator (from a neutral folder), unlock with PIN 1234, then:
adb reverse tcp:8081 tcp:8081
cd D:/hu/app && npx expo start --dev-client      # terminal 1
adb shell am start -a android.intent.action.VIEW -d "'headsup://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081'" com.headsup.seeker
MSYS_NO_PATHCONV=1 ADB=$ANDROID_HOME/platform-tools/adb.exe bash e2e/fakewallet.sh
```

## Sign-off
Checkpoint passed: **yes**. Next prototype may start: **yes** (P1 Ears, and P2 Brain in parallel).
