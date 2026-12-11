#!/usr/bin/env bash
# Judge path (CP4 4.1): fresh install from a file → onboarding → restricted settings → first card → Watch.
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

snap() { $A shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; $A shell cat /sdcard/u.xml 2>/dev/null | tr '<' '\n' >"$SNAP"; }
has() { snap; grep -q -- "$1" "$SNAP"; }
tap() {
  snap
  local c
  c=$(grep -- "$1" "$SNAP" | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\].*/\1 \2 \3 \4/p')
  [ -z "$c" ] && return 1
  set -- $c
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
$A uninstall $PKG >/dev/null 2>&1
$A shell pm clear com.solana.mobilewalletadapter.fakewallet >/dev/null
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
  tap 'text="More details"'; sleep 1.5
  snap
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
ftap 'text="Allow notifications"'; waitfor 'text="Allow"' 10; tap 'text="Allow"'
waitfor 'Notifications allowed' 10; t "notifications allowed"
ftap 'text="Turn on notification access"'; waitfor 'text="Allow notification access"' 10
tap 'text="Allow notification access"'
# Either Android's restricted-setting dialog or the access prompt follows; it can take a few seconds.
for _ in $(seq 1 16); do if has 'App was denied access' || has 'Read your notifications'; then break; fi; sleep 0.5; done
if has 'App was denied access'; then
  t "Android: App was denied access"
  tap 'text="OK"'; sleep 1; $A shell input keyevent BACK
  waitfor 'Notification access is off' 10
  ftap 'Android says'; sleep 0.8; ftap 'text="Open app info"'; waitfor 'content-desc="More options"' 10
  tap 'content-desc="More options"'; waitfor 'text="Allow restricted settings"' 5; tap 'text="Allow restricted settings"'
  waitfor 'Verify it' 10; $A shell input text 1234; $A shell input keyevent 66; sleep 2
  t "restricted settings allowed (PIN)"
  # Back lands on the expanded guide; its own "Turn on notification access" button is on screen there.
  # It can sit just below the screen edge (the dump still lists it, clipped), so scroll before tapping.
  $A shell input keyevent BACK; waitfor 'open-access-after-guide' 10
  down; tap 'resource-id="open-access-after-guide"'; waitfor 'text="Allow notification access"' 10
  tap 'text="Allow notification access"'
fi
waitfor 'Read your notifications' 10; tap 'text="Allow"'; sleep 1; $A shell input keyevent BACK
waitfor 'Notification access on' 10; t "notification access on"
ftap 'text="Send test notification"'; t "test notification sent"
waitfor 'Card ready' 20; t "FIRST CARD READY"
ftap 'text="Open card"'; waitfor 'text="Watch"' 20; t "card screen"
ftap 'text="Watch"'; waitfor 'Connect wallet and sign' 10; tap 'text="Connect wallet and sign"'
waitfor 'text="AUTHORIZE"' 25; t "wallet: authorize app"; tap 'text="AUTHORIZE"'
waitfor 'SIGN TRANSACTION' 25; t "wallet: sign"; tap 'text="AUTHORIZE"'
waitfor 'Watching\. ' 60 && t "WATCH CONFIRMED"
snap; grep -oE 'text="(Watching\.[^"]*|headsup:watch:[^"]*)"' "$SNAP" | tee -a "$L"
rm -f "$SNAP"
