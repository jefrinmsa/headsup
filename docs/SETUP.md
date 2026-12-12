# Heads Up: Development Setup

Windows 11 is the primary dev machine. The commands use Git Bash unless they're marked PowerShell.

**This machine (installed 11 Dec 2026, without Android Studio):** everything large lives on **D:** to save space on C:.

| Item | Location / version |
|---|---|
| JDK 17 (portable Temurin; the system Java 27 is too new for Gradle) | `D:\dev\jdk\jdk-17.0.21.1+2` → `JAVA_HOME` |
| Android SDK (cmdline-tools 17093898, platform-tools 37.0.3, emulator, platforms/android-36, build-tools 36.0.0, system image android-35 google_apis_playstore x86_64) | `D:\Android\Sdk` → `ANDROID_HOME`, `ANDROID_SDK_ROOT` |
| AVDs | `D:\Android\avd` → `ANDROID_AVD_HOME` |
| Gradle cache | `D:\gradle` → `GRADLE_USER_HOME` |
| Fake Wallet v2.2.1 (`fakewallet-v1-debug.apk`) | `D:\dev\wallets\` |
| Emulator acceleration | WHPX installed and usable (`emulator -accel-check`) |

User PATH includes the JDK `bin`, `platform-tools`, `emulator` and `cmdline-tools\latest\bin`. Open a **new** terminal (or restart VS Code) to pick these up.

**SDK manager notes:**
- `sdkmanager` now forwards to the new `android` CLI (`android sdk ...`).
- When calling it through `cmd`, write package names with `/` (`platforms/android-36`): `cmd` splits arguments on `;`.
- Large downloads can drop with "closed". If they do, fetch the zip with `curl -C -` and unzip it into place.

## 0. Official hackathon steps (from the Long Tail page)

1. **Claim complimentary Analyst access** with the [access form](https://tally.so/r/4arjxO) by **12 Dec, 23:59 UTC**. You get a CoinGecko API key with Analyst plan access, free until 31 Dec.
2. **Scaffold your app:** run `npx solana-mobile@latest create` and pick a template. Connect and sign with the Fake Wallet before writing any feature code.
3. **Set up AI tools:** the Solana Mobile agent skills, plus the CoinGecko MCP server, Docs MCP and Agent Skill ([§4](#4-ai-tools-for-claude-code)).
4. **Build in public:** share progress on X and tag `@solanamobile`, `@coingecko_api` and `@superteam`.
5. **Submit** on Superteam Earn before the deadline.

## 1. Android Studio, SDK and emulator

1. Install **Android Studio** (latest stable) from developer.android.com/studio.
2. In **SDK Manager**, install:
   - Android SDK Platform (latest, plus the one Expo SDK 58 targets; Gradle will tell you if one is missing)
   - Android SDK Build-Tools
   - Android SDK Platform-Tools
   - Android Emulator
   - Android SDK Command-line Tools
3. Set environment variables (PowerShell, then restart the terminal and VS Code):

   ```powershell
   [Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
   $p = [Environment]::GetEnvironmentVariable("Path", "User")
   [Environment]::SetEnvironmentVariable("Path", "$p;$env:LOCALAPPDATA\Android\Sdk\platform-tools;$env:LOCALAPPDATA\Android\Sdk\emulator", "User")
   ```

4. In **Device Manager**, create a Pixel device with a recent **Google Play** system image (Android 14 or 15), so restricted settings and POST_NOTIFICATIONS behave like a real phone.
5. Start it, then in the emulator go to **Settings → Security → Screen lock → PIN**. Mock MWA won't work without a secure lock screen.
6. Check:

   ```bash
   adb devices          # emulator-5554  device
   npx -y solana-mobile@latest doctor
   ```

## 2. Test wallets

**Fake Wallet** is used by the template's e2e tests and recommended by the hackathon:

```bash
# fakewallet-v1-debug.apk from https://github.com/solana-mobile/mobile-wallet-adapter/releases (v2.2.1 used here)
adb install -r D:/dev/wallets/fakewallet-v1-debug.apk
```

The template ships an end-to-end script that drives every MWA flow against Fake Wallet: `cd app && npm run e2e` (see `app/e2e/README.md`). Use it as CP0's wallet check.

**Mock MWA Wallet** is recommended by the Solana Mobile docs. It simulates Seed Vault with a bottom-sheet approval and needs a PIN lock screen. https://github.com/solana-mobile/mock-mwa-wallet has **no prebuilt APK**: build it from source (`./gradlew assembleDebug`) if you need it. Fake Wallet is enough for the judge path.

> Keep only **one** wallet enabled during automated tests. With two, Android shows a chooser and the MWA association can time out. To disable one temporarily: `adb shell pm disable-user --user 0 <package>`.

## 3. Scaffold the app (once)

```bash
cd heads-up
npx solana-mobile@latest create app --template expo-kit-minimal --skip-git
cd app
npm run android        # builds the dev client, installs it, starts Metro
```

Then edit `app/app.json`:

```jsonc
{
  "expo": {
    "name": "Heads Up",
    "slug": "heads-up",
    "scheme": "headsup",
    "android": { "package": "com.headsup.seeker", "blockedPermissions": ["android.permission.SYSTEM_ALERT_WINDOW"] }
  }
}
```

and `app/constants/app-config.ts`:

```ts
static identity: DappIdentity = { name: 'Heads Up', uri: 'https://github.com/<you>/heads-up' }
```

**Wallet first (gate G0):** use the template's account screen to **Connect**, then **Sign transaction** (a memo) with Fake Wallet. Only start feature work once that works.

**Create the native module:**

```bash
cd app
npx create-expo-module@latest --local headsup-listener
# choose Kotlin; package name com.headsup.listener; remove the ios/ and web stubs
```

## 4. AI tools for Claude Code

These come from the hackathon page. They install globally for your user:

```bash
npx skills add solana-mobile/solana-mobile-skills -g -y
npx skills add coingecko/skills -g -y
claude mcp add --transport http coingecko https://mcp.pro-api.coingecko.com/mcp
claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp
claude mcp list
```

Use the CoinGecko MCP to check endpoint fields before coding the Worker. Use the Solana Mobile skills for MWA and Seeker Connect.

## 5. Worker

```bash
cd heads-up
# worker/ already holds .dev.vars.example, so scaffold into a temp folder and move it in
npm create cloudflare@latest worker-tmp -- --type=hello-world --lang=ts --git=false --deploy=false
cp -rn worker-tmp/. worker/ && rm -rf worker-tmp
cd worker
npx wrangler login
npx wrangler kv namespace create CARDS          # paste the id into wrangler.toml
cp .dev.vars.example .dev.vars                  # put CG_PRO_API_KEY here (gitignored)
# Watch sponsor (ADR-008): a devnet-only keypair, base58 of the 64-byte secret, in .dev.vars as DEVNET_FEE_PAYER_KEY.
# Fund its address once at https://faucet.solana.com (devnet). Never reuse a mainnet key.
npx wrangler dev                                # http://localhost:8787
node scripts/watch-e2e.mjs                      # prepare → sign (throwaway wallet) → cosign → simulate on devnet
node scripts/watch-e2e.mjs --send               # also submits and prints the explorer link (needs a funded sponsor)
# production
npx wrangler secret put CG_PRO_API_KEY
npx wrangler secret put DEVNET_FEE_PAYER_KEY
npx wrangler deploy
```

`wrangler.toml` essentials:

```toml
name = "headsup-worker"
main = "src/index.ts"
compatibility_date = "2026-12-01"

[[kv_namespaces]]
binding = "CARDS"
id = "<from kv namespace create>"

[vars]
VERSION = "1.0.0"
```

**App → Worker:**
- `app/.env` holds `EXPO_PUBLIC_WORKER_URL=http://10.0.2.2:8787` for the emulator with a local Worker, or the deployed `https://…workers.dev`.
- Debug builds allow cleartext only to `10.0.2.2` (network security config). Release builds use HTTPS only.

## 6. Daily dev loop

```bash
# terminal 1
cd worker && npx wrangler dev
# terminal 2
cd app && npm run dev            # Metro (dev client already installed)
# terminal 3: device helpers
adb shell cmd notification allow_listener com.headsup.seeker/com.headsup.listener.HeadsUpListenerService   # dev shortcut for notification access
adb shell cmd notification post -t "Alpha Calls" t1 "gem EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"   # fake chat notification (sender: com.android.shell, allowed in debug)
adb logcat -s HeadsUp
```

Notes:
- Run `adb shell cmd notification help` to check the `post` flags on your emulator image.
- Rebuild native code (`npm run android`) after any change in `modules/headsup-listener/android/`. JS changes hot-reload.

## 7. Release APK

1. **Keystore** (once; keep it outside the repo and back it up):

   ```bash
   keytool -genkeypair -v -storetype PKCS12 -keystore headsup-release.keystore -alias headsup -keyalg RSA -keysize 2048 -validity 10000
   ```

2. **Prebuild and configure signing.** Set the following in `~/.gradle/gradle.properties` before running `npx expo prebuild -p android` from `app/`. The `with-release-signing` config plugin applies the signing configuration to the generated Android project.
   - `HEADSUP_STORE_FILE`
   - `HEADSUP_STORE_PASSWORD`
   - `HEADSUP_KEY_ALIAS`
   - `HEADSUP_KEY_PASSWORD`

   (The Solana Mobile guide "Build and Sign an APK" covers Expo specifics.)
3. **Build:**

   ```bash
   cd app/android && ./gradlew assembleRelease
   # output: app/android/app/build/outputs/apk/release/app-release.apk
   ```

4. **Checks (T11):**

   ```bash
   mkdir -p /tmp/apkcheck && unzip -o -q app-release.apk -d /tmp/apkcheck
   grep -r -a -c "CG-" /tmp/apkcheck | grep -v ":0" || echo "no CoinGecko key pattern"
   sha256sum app-release.apk
   ```

5. **Clean install test:** on a dedicated Android emulator with a PIN and Fake Wallet, download the release APK and install it from Downloads. Follow the [README judge path](../README.md#try-it-as-a-judge-emulator-about-3-minutes) through Watch and Activity. Installing from Downloads exercises Android's restricted-settings prompt.

Alternative if local Gradle signing fights you: `npx eas-cli build -p android --profile preview` (cloud build, APK output). This needs an Expo account.

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| "Restricted setting" when enabling notification access | Settings → Apps → Heads Up → ⋮ → **Allow restricted settings**, then enable access. In dev, use the `allow_listener` adb command. |
| `ninja: error: mkdir(CMakeFiles/...): No such file or directory` (Windows) | A C++ object path is longer than 260 characters. React Native codegen paths reach about 300 even from a short root, so **long paths must be enabled**:<br>1. Admin PowerShell: `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force` (done on this machine).<br>2. Replace `D:\Android\Sdk\cmake\3.22.1\bin\ninja.exe` with ninja 1.12 or newer. 1.13.2 is installed here; the old one is kept as `ninja-1.10.2.exe.bak`.<br>The repo also lives at the short path **`D:\hu`** (`subst` does not help, because Gradle resolves it back to the real path). After changing anything, delete `node_modules/*/android/.cxx` and `android/app/.cxx`. For emulator builds add `-PreactNativeArchitectures=x86_64`. |
| Gradle `Remote host terminated the handshake` / downloads stop with "closed" | Flaky network. `D:\gradle\gradle.properties` raises the retry limits; rerun the build (it resumes). |
| App shows old JS after edits (new code missing from the served bundle) | Metro's Windows file watcher can stall. Stop Metro and run `npx expo start --dev-client --clear`, then reopen the app. |
| JS change not visible in the dev client | Metro started with `CI=1` does not watch files. Start it without `CI=1` (`npx expo start --dev-client --port 8081`), or restart it after each JS change. Port 8081 still busy after stopping the task: the node process outlived its shell; stop the process listening on 8081. |
| `run-as … sqlite3: No such file or directory` | The Play emulator image has no sqlite3. Use `adb exec-out run-as com.headsup.seeker cat databases/headsup.db > h.db`, then inspect `h.db` on the PC. |
| `ninja: fatal: CreateProcess: Access is denied` or `Couldn't execute program '…ld.lld.exe': Access is denied` (Windows) | Intermittent: real-time antivirus (Reason Cybersecurity is on here) briefly locks the NDK's `clang++.exe` / `ld.lld.exe` while hundreds of compiles start (happens after `expo prebuild` invalidates the C++ caches). The binaries run fine on their own. Gradle retries restart configuration each time and may not converge; what worked on 11 Dec: run ninja directly in each native build dir until it finishes, then Gradle only packages:<br>`cd app && for d in node_modules/*/android/.cxx/Debug/*/x86_64 android/app/.cxx/Debug/*/x86_64; do (cd $d && until /d/Android/Sdk/cmake/3.22.1/bin/ninja.exe -j2; do :; done); done` (react-native-quick-crypto took 29 runs). For release builds use the `RelWithDebInfo/*/arm64-v8a` and `RelWithDebInfo/*/x86_64` folders instead. On 12 Dec react-native-quick-crypto was denied every time (160 runs); prefixing the two compile rules in its `.cxx/RelWithDebInfo/*/<abi>/CMakeFiles/rules.ninja` with `cmd.exe /C ` (as its link rule already is) made the denials intermittent, and the loop then finished. The edit lives in generated build files only and is lost when CMake reconfigures. The lasting fix is an antivirus exclusion for `D:\Android\Sdk` and `D:\hu`; that is a security setting, so it is the machine owner's call. |
dk` and `D:\hu` as exclusions in the antivirus (your decision; not changed by us). |
| Wallet doesn't open / association timeout | Only one wallet enabled; screen lock set (Mock MWA); emulator not sleeping |
| No cards appear | Check: listener enabled (Home status); POST_NOTIFICATIONS granted; the source package is in the allowlist; Worker reachable (`adb shell curl http://10.0.2.2:8787/health` or check `network_log`) |
| Telegram notifications have no text | Telegram → Settings → Notifications → turn on message previews |
| Gradle JDK errors | Android Studio → Settings → Build Tools → Gradle → Gradle JDK = embedded JDK 17 |
| Metro can't connect | `adb reverse tcp:8081 tcp:8081` |
| Watch says "Couldn't reach the network", Activity shows `api.devnet.solana.com … no response`, cards from `10.0.2.2` still work | The emulator's DNS forwarding stalled (logcat: `DnsResolver … ETIMEDOUT`; host DNS fine). Restart the emulator with `-dns-server 8.8.8.8,1.1.1.1`. Seen 11 Dec. |
| `am start` → "unable to resolve Intent" right after an emulator boot | The device is still locked (credential storage not unlocked): wake it, swipe up, enter the PIN (`adb shell input text 1234; adb shell input keyevent 66`). |
| e2e: "cannot reach a disconnected baseline" | Load the bundle first (`am start … headsup://expo-development-client/?url=…localhost%3A8081`): after a reinstall, the dev client opens its launcher instead. Since P4 the suite drives the debug-only Developer screen (`headsup://dev`). |
| "Allow notification access" shows "Controlled by Restricted Setting" / "App was denied access" | The APK was installed from a file (browser, Files). App info → ⋮ → Allow restricted settings → screen lock, then switch access on. The in-app guide shows the same steps. `adb install` doesn't trigger this. |
| Watch: "Watch isn't available right now" | The Worker has no `DEVNET_FEE_PAYER_KEY`, or the sponsor has no devnet SOL (devnet: "This account may not be used to pay transaction fees"). Fund the address at faucet.solana.com. |
