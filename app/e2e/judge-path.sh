#!/usr/bin/env bash
# Judge path: fresh install from a file → onboarding → restricted settings → first card → Watch → Activity.
#
# Taps are injected with adb so the timeline can be repeated; the APK itself is installed the way a judge
# would, by opening it in the Downloads app (packageSource=3), never with `adb install`.
#
# Usage: e2e/judge-path.sh <apk> <timeline.txt> [--dev-client]
#   --dev-client  load the JS bundle from Metro on localhost:8081 (debug build); omit for a release APK.
# Needs: emulator with PIN 1234 and Fake Wallet, unlocked, Metro running if --dev-client.
set -u
export MSYS_NO_PATHCONV=1
A=${ADB:-adb}
APK=$1
L=$2
DEV=${3:-}
PKG=com.headsup.seeker
SNAP=$(mktemp)
trap 'rm -f "$SNAP"' EXIT

snap() {
  : >"$SNAP"
  local result
  result=$($A shell uiautomator dump /sdcard/u.xml 2>&1)
  [[ "$result" == *"UI hierchary dumped to:"* ]] || return 1
  $A shell cat /sdcard/u.xml 2>/dev/null | tr '<' '\n' >"$SNAP"
}
has() { snap && grep -q -- "$1" "$SNAP"; }
tap() {
  snap || return 1
  local c sel=$1
  c=$(grep -- "$1" "$SNAP" | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\].*/\1 \2 \3 \4/p')
  [ -z "$c" ] && return 1
  set -- $c
  # Onboarding has a sticky footer; a target under it is listed in the dump but hidden, so treat it as off screen.
  local ft
  ft=$(grep -- 'resource-id="onboarding-done"' "$SNAP" | head -1 | sed -n 's/.*bounds="\[[0-9]*,\([0-9]*\)\].*/\1/p')
  if [ -n "$ft" ] && [[ "$sel" != *onboarding-done* ]] && [ $((($2 + $4) / 2)) -ge $((ft - 30)) ]; then return 1; fi
  $A shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2))
}
T0=$(date +%s%3N)
: >"$L"
t() { echo "$(($(date +%s%3N) - T0))ms $1" | tee -a "$L"; }
waitfor() {
  local end=$((SECONDS + ${2:-30}))
  while [ $SECONDS -lt $end ]; do has "$1" && return 0; sleep 0.3; done
  t "TIMEOUT waiting for $1"
  return 1
}
up() { $A shell input swipe 540 700 540 1700 250; sleep 0.6; }
down() { $A shell input swipe 540 1700 540 700 250; sleep 0.6; }
# Tap a target that may be scrolled away: try in place, then up, then down.
ftap() {
  for d in 0 u u u d d d d d d; do
    [ $d = u ] && up
    [ $d = d ] && down
    tap "$1" && return 0
  done
  t "NOTFOUND $1"
  return 1
}

# --- Fresh install from a file -------------------------------------------------------------------
# Refuse to clear wallet data on a physical device or a different AVD.
[[ "$($A emu avd name 2>/dev/null | tr -d '\r' | head -1)" == headsup_api35 ]] || exit 1
if $A shell pm path "$PKG" | grep -q '^package:'; then
  $A uninstall "$PKG" || exit 1
fi
if $A shell pm path "$PKG" | grep -q '^package:'; then exit 1; fi
$A shell pm clear com.solana.mobilewalletadapter.fakewallet | grep -q Success || exit 1
echo "Fresh install: Heads Up absent, Fake Wallet cleared" | tee -a "$L"
$A shell rm -f /sdcard/Download/heads-up.apk
$A push "$APK" /sdcard/Download/heads-up.apk >/dev/null
$A shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/heads-up.apk >/dev/null
$A shell am start -a android.intent.action.VIEW -d content://com.android.providers.downloads.documents/root/downloads -t vnd.android.document/root >/dev/null
waitfor 'heads-up.apk' 20 || exit 1
tap 'text="heads-up.apk"'
sleep 3
if has 'install unknown apps'; then # first time only: allow this source
  tap 'text="Settings"'; waitfor 'checkable="true"' 10; tap 'checkable="true"'; sleep 1; $A shell input keyevent BACK
fi
waitfor 'text="Install"' 20 && tap 'text="Install"'
# A newly signed APK gets Play Protect's "App scan recommended". Don't upload it: More details →
# "Install without scanning" (a link at the bottom of a text block) → confirm with the screen-lock PIN.
for _ in $(seq 1 20); do has 'text="Open"' && break; if has 'App scan recommended'; then break; fi; sleep 1; done
if has 'App scan recommended'; then
  echo "Play Protect: App scan recommended → Install without scanning" | tee -a "$L"
  tap 'text="More details"'
  waitfor 'Install without scanning' 15 || exit 1
  b=$(grep -- 'Install without scanning' "$SNAP" | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\].*/\1 \2 \3 \4/p')
  set -- $b
  $A shell input tap $((($1 + $3) / 2)) $(($4 - 28))
  sleep 2; $A shell input text 1234; $A shell input keyevent 66
fi
waitfor 'text="Open"' 120 || exit 1
echo "packageSource: $($A shell dumpsys package $PKG | grep -oE 'packageSource=[0-9]+' | head -1)" | tee -a "$L"
$A shell input keyevent HOME

# --- Judge path ----------------------------------------------------------------------------------
T0=$(date +%s%3N)
t "launch"
if [ "$DEV" = --dev-client ]; then
  $A shell am start -a android.intent.action.VIEW -d "'headsup://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081'" $PKG >/dev/null 2>&1
else
  $A shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
fi
waitfor 'text="Allow notifications"' 90 || exit 1
t "onboarding shown"
ftap 'text="Allow notifications"' || exit 1
waitfor 'text="Allow"' 20 && tap 'text="Allow"' || exit 1
waitfor 'Notifications allowed' 20 || exit 1
t "notifications allowed"
# Onboarding scrolls the next step into view by itself; let that finish so the tap uses current bounds.
sleep 1
ftap 'text="Turn on notification access"'; waitfor 'text="Allow notification access"' 10
tap 'text="Allow notification access"'
# Either Android's restricted-setting dialog or the access prompt follows; it can take a few seconds.
for _ in $(seq 1 16); do if has 'text="App was denied access"' || has 'Read your notifications'; then break; fi; sleep 0.5; done
if has 'text="App was denied access"'; then
  t "Android: App was denied access"
  tap 'text="OK"'; sleep 1; $A shell input keyevent BACK
  waitfor 'Notification access is off' 10
  # Current onboarding expands the guide automatically on return. Older versions need a tap.
  if ! has 'resource-id="restricted-guide"'; then
    ftap 'Android says' || exit 1
  fi
  sleep 0.8
  ftap 'content-desc="Open app info"' || exit 1
  waitfor 'content-desc="More options"' 20 && tap 'content-desc="More options"' || exit 1
  waitfor 'text="Allow restricted settings"' 10 && tap 'text="Allow restricted settings"' || exit 1
  waitfor 'Verify it' 20 || exit 1
  $A shell input text 1234; $A shell input keyevent 66; sleep 2
  t "restricted settings allowed (PIN)"
  # Back lands on the expanded guide; its own "Turn on notification access" button is on screen there.
  # It can sit just below the screen edge (the dump still lists it, clipped), so scroll before tapping.
  $A shell input keyevent BACK; waitfor 'open-access-after-guide' 10
  ftap 'resource-id="open-access-after-guide"'; waitfor 'text="Allow notification access"' 10
  tap 'text="Allow notification access"'
fi
waitfor 'Read your notifications' 15 && tap 'text="Allow"' || exit 1
sleep 1; $A shell input keyevent BACK
# The granted row can scroll off screen. Assert the Android grant and live binding.
listener_ready() {
  $A shell settings get secure enabled_notification_listeners | grep -Fq "$PKG/com.headsup.listener.HeadsUpListenerService" &&
    $A shell dumpsys activity services "$PKG" | grep -q 'ServiceRecord.*com.headsup.listener.HeadsUpListenerService'
}
for _ in $(seq 1 15); do listener_ready && break; sleep 1; done
listener_ready || { t "Notification listener not enabled and bound"; exit 1; }
t "notification access on (Android grant and listener binding)"
ftap 'text="Send test notification"' || exit 1; t "test notification sent"
waitfor 'Card ready' 20 || exit 1
t "FIRST CARD READY"
$A shell cmd statusbar expand-notifications
waitfor 'text="\$WIF · Liquidity' 15 || exit 1
tap 'text="\$WIF · Liquidity' || exit 1
waitfor 'text="Watch"' 20 || exit 1
t "card opened from notification"
ftap 'text="Watch"'; waitfor 'Connect wallet and sign' 10; tap 'text="Connect wallet and sign"'
waitfor 'text="AUTHORIZE DAPP"' 25 || exit 1
if [ "$DEV" != --dev-client ]; then
  # Only the release certificate is associated with our public identity.
  waitfor 'text="Verification successful"' 20 || exit 1
  grep -Fq 'text="https://heads-up-worker.msajefrin1.workers.dev"' "$SNAP" || exit 1
  grep -Fq 'text="devnet"' "$SNAP" || exit 1
  t "wallet: Verification successful (release identity, devnet)"
fi
t "wallet: authorize app"
tap 'text="AUTHORIZE"' || exit 1
waitfor 'SIGN TRANSACTION' 25 || exit 1
t "wallet: sign"
tap 'text="AUTHORIZE"' || exit 1
waitfor 'Watching\. Devnet confirmed the note\.' 60 || exit 1
t "WATCH CONFIRMED"
snap; grep -oE 'text="(Watching\.[^"]*|headsup:watch:[^"]*)"' "$SNAP" | tee -a "$L"
ftap 'resource-id="watch-close"' || exit 1
$A shell input keyevent BACK
for _ in $(seq 1 3); do
  if has 'resource-id="nav-activity"'; then break; fi
  if has 'resource-id="onboarding"'; then
    ftap 'resource-id="onboarding-done"' || exit 1
    break
  fi
  $A shell input keyevent BACK
  sleep 1
done
ftap 'resource-id="nav-activity"' || exit 1
waitfor 'Network requests ([1-9]' 20 || exit 1
if ! has 'text="POST api.devnet.solana.com (sendTransaction)"'; then down; fi
waitfor 'text="POST api.devnet.solana.com (sendTransaction)"' 20 || exit 1
t "ACTIVITY VERIFIED"
snap; grep -oE 'text="(Tokens seen|Network requests|Test message|POST api\.devnet|POST /v1/watch)[^"]*"' "$SNAP" | tee -a "$L"
