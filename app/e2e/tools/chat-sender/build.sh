#!/usr/bin/env bash
# Build and install the test sender on the emulator: e2e/tools/chat-sender/build.sh <out-dir>
# Remove it afterwards: adb uninstall com.discord
set -eu
cd "$(dirname "$0")"
[[ "$(adb emu avd name 2>/dev/null | tr -d '\r' | head -1)" == headsup_api35 ]] || { echo "Emulator headsup_api35 only"; exit 1; }
SDK=${ANDROID_HOME:?}; BT=$(ls -d "$SDK"/build-tools/*/ | sort -V | tail -1); JAR=$(ls "$SDK"/platforms/*/android.jar | sort -V | tail -1); O=$1
mkdir -p "$O/classes"
javac -nowarn -source 11 -target 11 -classpath "$JAR" -d "$O/classes" headsup/test/*.java
java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --min-api 28 --lib "$JAR" --output "$O" "$O"/classes/headsup/test/*.class
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -o "$O/sender.apk"
jar uf "$O/sender.apk" -C "$O" classes.dex
java -jar "$BT/lib/apksigner.jar" sign --ks ../../../android/app/debug.keystore --ks-pass pass:android "$O/sender.apk"
adb install -r -g "$O/sender.apk"
