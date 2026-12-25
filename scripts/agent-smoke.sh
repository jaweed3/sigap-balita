#!/usr/bin/env bash
# Smoke test browser seperti user asli, digemudikan agent-browser.
# Peta journey: docs/feature-map.md (J-01..J-05 di sini; J-06+ menyusul di peta).
#
# Aman secara konstruksi:
# - database disposable baru di /tmp (db demo user tidak disentuh)
# - WHATSAPP_PROVIDER=simulated dipaksa (tidak ada WA sungguhan terkirim)
# - browser memakai session agent-browser bernama sendiri
# - screenshot bukti disimpan di direktori artefak, bukan di repo
#
# Pakai: bash scripts/agent-smoke.sh
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

PORT="${AGENT_SMOKE_PORT:-4173}"
BASE="http://localhost:${PORT}"
DB="$(mktemp /tmp/sigap-agent-smoke.XXXXXX.db)"
ARTIFACTS="$(mktemp -d /tmp/sigap-agent-smoke.XXXXXX)"
PASS=0; FAIL=0

pass() { PASS=$((PASS+1)); echo "PASS $1"; }
fail() { FAIL=$((FAIL+1)); echo "FAIL $1"; }

export AGENT_BROWSER_SESSION="$(agent-browser session id --scope worktree --prefix sigap-smoke)"
export WHATSAPP_PROVIDER=simulated

cleanup() {
  agent-browser close >/dev/null 2>&1 || true
  [ -n "${SERVER_PID:-}" ] && kill "$SERVER_PID" >/dev/null 2>&1 || true
  rm -f "$DB"
}
trap cleanup EXIT

echo "== seed + start server (db disposable: $DB, artefak: $ARTIFACTS) =="
DATABASE_PATH="$DB" bun run seed >"$ARTIFACTS/seed.log" 2>&1 || { echo "seed gagal"; exit 1; }
DATABASE_PATH="$DB" PORT="$PORT" bun src/server/index.ts >"$ARTIFACTS/server.log" 2>&1 &
SERVER_PID=$!
for _ in $(seq 1 30); do
  curl -fsS "$BASE/health" >/dev/null 2>&1 && break
  sleep 0.5
done
curl -fsS "$BASE/health" >/dev/null 2>&1 || { echo "server tidak hidup"; cat "$ARTIFACTS/server.log"; exit 1; }

ab() { agent-browser "$@" >/dev/null 2>&1; }
expect_text() { # $1 label, $2 teks
  if agent-browser wait --text "$2" >/dev/null 2>&1; then pass "$1"; else fail "$1 (teks tidak ditemukan: $2)"; fi
}
expect_snapshot() { # $1 label, $2 pola grep pada snapshot penuh (polling s.d. ~10 dtk)
  local i snap=""
  for i in $(seq 1 20); do
    snap="$(agent-browser snapshot 2>/dev/null)"
    echo "$snap" | grep -q "$2" && { pass "$1"; return; }
    sleep 0.5
  done
  fail "$1 (pola snapshot tidak ditemukan: $2)"
}
click_text() { ab find text "$1" click; }
shot() { ab screenshot "$ARTIFACTS/$1"; }
dismiss_onboarding() { # $1 jumlah langkah ArrowRight (bidan 6, kader 7)
  # Polling: snapshot pertama bisa mendahului kemunculan onboarding (login async).
  local i snap=""
  for i in $(seq 1 20); do
    snap="$(agent-browser snapshot -i 2>/dev/null)"
    case "$snap" in *"aku Melati"*) break ;; esac
    sleep 0.3
  done
  case "$snap" in *"aku Melati"*)
    for _ in $(seq 1 "$1"); do ab press ArrowRight; done ;;
  esac
}
to_login() { # landing -> dialog early access -> form login
  click_text "Coba Dulu"
  click_text "Lanjut ke Demo"
}
to_demo_picker() { # form login production -> pemilih peran demo
  click_text "Demo"
}
demo_pick() { # $1 = awal nama tombol kartu peran (nama aksesibel = label + keterangan)
  local ref
  ref="$(agent-browser snapshot -i 2>/dev/null | sed -n "s/.*button \"$1[^\"]*\" \[ref=\(e[0-9]*\)\].*/\1/p" | head -1)"
  [ -n "$ref" ] && ab click "@$ref"
}
logout() { # tombol Keluar di rail sidebar hanya aria-label — klik by ref snapshot
  local ref="" i
  # Toast sukses sesudah dispatch/outcome menutupi layar beberapa detik —
  # klik Keluar akan tertelan overlay sampai toast hilang sendiri.
  for i in $(seq 1 24); do
    agent-browser snapshot 2>/dev/null | grep -qE "tugas terkirim ke|tersimpan\." || break
    sleep 0.5
  done
  ref="$(snap_ref button "Keluar")"
  if [ -n "$ref" ]; then ab click "@$ref"; else click_text "Keluar"; fi
}

echo "== J-01 login salah ditolak =="
ab open "$BASE"
to_login
SNAP="$(agent-browser snapshot -i)"
snap_ref() { # $1 = role snapshot (textbox|button), $2 = nama aksesibel persis; polling s.d. ~10 dtk
  local ref="" i
  for i in $(seq 1 20); do
    ref="$(agent-browser snapshot -i 2>/dev/null | sed -n "s/.*$1 \"$2\" \[ref=\(e[0-9]*\)\].*/\1/p" | head -1)"
    [ -n "$ref" ] && { echo "$ref"; return; }
    sleep 0.5
  done
}
USER_REF="$(snap_ref textbox "Email")"
PASS_REF="$(snap_ref textbox "Kata sandi")"
ab fill "@$USER_REF" bidan
ab fill "@$PASS_REF" salah123
M_REF="$(snap_ref button "Masuk")"; [ -n "$M_REF" ] && ab click "@$M_REF"
expect_snapshot "J-01 sandi salah ditolak" 'kata sandi salah'
shot "01-login-failed.png"

echo "== J-02 bidan approve + dispatch =="
to_demo_picker
demo_pick "Bidan Penanggung"
expect_text "login bidan (Demo)" "aku Melati"
dismiss_onboarding 6
expect_text "dashboard bidan" "Data Anak Perlu Kunjungan"
click_text "Setujui"
expect_text "modal setujui & kirim muncul" "Setujui & kirim ke kader?"
click_text "Setujui & Kirim"
expect_snapshot "dispatch terkonfirmasi" 'button "Terkirim (1)"'
shot "02-bidan-dispatched.png"
logout
expect_text "logout kembali ke landing" "Coba Dulu"

echo "== J-03 kader1 menerima tugas =="
to_login
to_demo_picker
demo_pick "Kader Sari"
dismiss_onboarding 7
expect_snapshot "kader1 melihat 1 tugas" 'button "1 perlu dikunjungi"'
shot "03-kader1-tugas.png"
logout

echo "== J-04 isolasi kader2 =="
to_login
to_demo_picker
demo_pick "Kader Rina"
dismiss_onboarding 7
expect_snapshot "kader2 tidak menerima tugas kader1" 'Belum ada tugas yang dikirim bidan'
shot "04-kader2-empty.png"
logout

echo "== J-03b kader1 mengerjakan tugas =="
to_login
to_demo_picker
demo_pick "Kader Sari"
dismiss_onboarding 7
expect_snapshot "kader1 kembali melihat tugas" 'button "1 perlu dikunjungi"'
click_text "Mulai Kunjungan"
expect_text "form hasil (SAJI/outcome)" "Ditemui"
click_text "Simpan Hasil"
expect_text "outcome tersimpan" "tersimpan"
expect_text "ringkasan 1 selesai" "1 selesai"
shot "05-kader-outcome.png"
logout
expect_text "J-05 logout ke landing" "Coba Dulu"

echo ""
echo "TOTAL pass=$PASS fail=$FAIL artifacts=$ARTIFACTS"
[ "$FAIL" -eq 0 ]
