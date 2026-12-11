#!/usr/bin/env bash
# CP3 3.2 (T4): notification -> card latency, measured by the app itself (mentions.card_latency_ms).
# Posts one adb notification per mint, spaced so the per-app flood cap (3/min) never queues one.
# Usage: MSYS_NO_PATHCONV=1 ADB=/path/adb bash e2e/cp3_latency.sh mints.txt [warm|cold] > out.tsv
# warm = request every mint from the Worker first, so the phone measures cached cards.
set -euo pipefail
ADB=${ADB:-adb}
W=${W:-https://heads-up-worker.msajefrin1.workers.dev}
GAP=${GAP:-21}
MINTS_FILE=${1:?mints file}
MODE=${2:-warm}
mapfile -t MINTS < <(grep -v '^\s*$' "$MINTS_FILE" | tr -d '\r')

if [ "$MODE" = warm ]; then
  for m in "${MINTS[@]}"; do curl -s -o /dev/null "$W/v1/card?token=$m"; done
fi

# Emulator and PC clocks differ slightly; the mints are unique to the run, so a wide margin is safe.
start_ms=$(( ($(date +%s) - 120) * 1000 ))
i=0
for m in "${MINTS[@]}"; do
  i=$((i + 1))
  # Synthetic text only. The listener drops it after detection.
  "$ADB" shell cmd notification post -t "'Latency $i'" "lat$i" "'gem $m'" > /dev/null
  sleep "$GAP"
done
sleep 5

"$ADB" exec-out run-as com.headsup.seeker cat databases/headsup.db > "${TMPDIR:-/tmp}/cp3_lat.db"
python - "${TMPDIR:-/tmp}/cp3_lat.db" "$start_ms" "${MINTS[@]}" <<'PY'
import math, sqlite3, statistics, sys
db, since, mints = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
rows = sqlite3.connect(db).execute(
    "SELECT token, card_status, card_latency_ms FROM mentions WHERE detected_at >= ? ORDER BY id", (since,)).fetchall()
got = {t: (s, ms) for t, s, ms in rows if t in mints}
lat = sorted(ms for s, ms in got.values() if ms is not None)
for t in mints:
    s, ms = got.get(t, ("missing", None))
    print(f"{t}\t{s}\t{ms}")
if lat:
    p95 = lat[math.ceil(0.95 * len(lat)) - 1]  # nearest-rank
    print(f"# n={len(lat)}/{len(mints)} p50={statistics.median(lat):.0f}ms p95={p95}ms max={lat[-1]}ms")
PY
