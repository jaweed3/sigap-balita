#!/usr/bin/env bash
# Auto-deploy SigapBalita di PC Putih (pull-based, dipicu systemd timer).
#
# Mekanisme: poll origin/main; bila SHA baru DAN run workflow `check`
# untuk SHA itu sudah conclusion=success, fast-forward lalu
# scripts/deploy.sh up (yang menag :rollback sebelum ganti). Gagal di
# tengah -> rollback otomatis ke image :rollback. Bila CI merah/belum
# selesai, atau working tree kotor (perubahan operator lokal), deploy
# dilewati dan ditulis ke log — tidak pernah menimpa perubahan lokal.
#
# Env: AUTODEPLOY_LOG (default ~/sigapbalita-autodeploy.log),
# AUTODEPLOY_STATE (default ~/.sigap-autodeploy-state), DRY_RUN=1 untuk
# hanya melaporkan apa yang akan terjadi. Unit: ops/systemd/.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

LOG="${AUTODEPLOY_LOG:-$HOME/sigapbalita-autodeploy.log}"
STATE="${AUTODEPLOY_STATE:-$HOME/.sigap-autodeploy-state}"
REPO_SLUG="jaweed3/sigap-balita"
BRANCH="main"

log() { printf '%s %s\n' "$(date '+%F %T %Z')" "$*" >>"$LOG"; }

exec 9>/tmp/sigap-autodeploy.lock
flock -n 9 || { log "instance lain sedang berjalan — lewati"; exit 0; }

remote_sha="$(git ls-remote origin "refs/heads/$BRANCH" 2>/dev/null | awk '{print $1}')"
[ -n "$remote_sha" ] || { log "gagal membaca origin/$BRANCH (jaringan?)"; exit 1; }
local_sha="$(git rev-parse HEAD)"

if [ "$remote_sha" = "$local_sha" ]; then
  exit 0
fi

# SHA ini sudah pernah ditangani siklus sebelumnya (CI gagal / tree kotor):
# jangan query API CI berulang tiap menit untuk SHA yang sama.
if [ "$(cat "$STATE" 2>/dev/null || true)" = "$remote_sha" ]; then
  exit 0
fi

# Tree kotor = operator sedang bekerja manual di PC ini; jangan timpa.
if [ -n "$(git status --porcelain)" ]; then
  seen="$(cat "$STATE" 2>/dev/null || true)"
  [ "$seen" != "$remote_sha" ] && log "SKIP $remote_sha: working tree kotor di PC — deploy manual operator didahulukan"
  echo "$remote_sha" >"$STATE"
  exit 0
fi

# Gate CI: run `check` untuk SHA remote harus sudah success.
ci_verdict="$(curl -fsS -m 20 -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/$REPO_SLUG/actions/runs?head_sha=$remote_sha&per_page=20" 2>/dev/null |
  python3 -c '
import json, sys
try:
    runs = json.load(sys.stdin).get("workflow_runs", [])
except Exception:
    print("unknown"); raise SystemExit
for r in runs:
    if r.get("name") == "check" and r.get("event") == "push":
        if r.get("status") != "completed":
            print("pending"); raise SystemExit
        print("success" if r.get("conclusion") == "success" else "failure")
        raise SystemExit
print("pending")
')" || echo "unknown"

case "$ci_verdict" in
  success) ;;
  pending)
    log "tunggu CI untuk ${remote_sha:0:12} (belum selesai/tidak ada run)"
    exit 0
    ;;
  failure)
    seen="$(cat "$STATE" 2>/dev/null || true)"
    [ "$seen" != "$remote_sha" ] && log "CI GAGAL untuk ${remote_sha:0:12} — deploy dilewati"
    echo "$remote_sha" >"$STATE"
    exit 0
    ;;
  *)
    log "status CI ${remote_sha:0:12} tidak terbaca ($ci_verdict) — lewati siklus ini"
    exit 0
    ;;
esac

if [ "${DRY_RUN:-}" = "1" ]; then
  log "DRY_RUN: akan deploy ${remote_sha:0:12} (CI hijau) dari ${local_sha:0:12}"
  echo "DRY_RUN akan deploy ${remote_sha:0:12}"
  exit 0
fi

log "deploy ${local_sha:0:12} -> ${remote_sha:0:12} (CI hijau)"
if ! git pull --ff-only >>"$LOG" 2>&1; then
  log "ERROR: git pull ff-only gagal ke ${remote_sha:0:12}"
  exit 1
fi

# Unit systemd ikut terpelihara dari repo: salin bila berubah lalu reload.
_unit_dir="$HOME/.config/systemd/user"
if ! cmp -s ops/systemd/sigap-autodeploy.service "$_unit_dir/sigap-autodeploy.service" 2>/dev/null ||
  ! cmp -s ops/systemd/sigap-autodeploy.timer "$_unit_dir/sigap-autodeploy.timer" 2>/dev/null; then
  if cp ops/systemd/sigap-autodeploy.service ops/systemd/sigap-autodeploy.timer "$_unit_dir/" 2>/dev/null; then
    systemctl --user daemon-reload 2>/dev/null || true
    systemctl --user restart sigap-autodeploy.timer 2>/dev/null || true
    log "unit sigap-autodeploy diperbarui dari repo + daemon-reload"
  fi
fi

# 9>&- : jangan wariskan fd lock ke podman/conmon/pasta yang berumur panjang.
# Tanpa ini lock tetap dipegang container sesudah unit selesai (KillMode=process)
# dan semua siklus auto-deploy berikutnya terlewati "instance lain berjalan".
if ./scripts/deploy.sh up 9>&- >>"$LOG" 2>&1; then
  log "DEPLOY OK ${remote_sha:0:12}"
  echo "$remote_sha" >"$STATE"
else
  log "ERROR: deploy.sh up gagal untuk ${remote_sha:0:12} — rollback otomatis"
  if ./scripts/deploy.sh rollback 9>&- >>"$LOG" 2>&1; then
    log "ROLLBACK OK (image :rollback jalan lagi pada commit sebelumnya)"
  else
    log "ERROR FATAL: rollback juga gagal — intervensi manual diperlukan"
  fi
  exit 1
fi
