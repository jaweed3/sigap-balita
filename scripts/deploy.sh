#!/usr/bin/env bash
# Deploy SigapBalita dengan Podman polos (tanpa podman-compose).
# Ini jalur deploy KANONIK — compose.yaml adalah cermin persis dari
# argumen `podman run` di sini, jadi kedua jalur berperilaku sama.
# Detail operasional lengkap: docs/ops-runbook.md
#
#   ./scripts/deploy.sh up        build + jalankan (data di volume, aman diulang)
#   ./scripts/deploy.sh down      berhenti + hapus container (data TETAP di volume)
#   ./scripts/deploy.sh restart   restart container tanpa rebuild
#   ./scripts/deploy.sh rollback [TAG]  jalankan image TAG lama (default :rollback)
#   ./scripts/deploy.sh backup    backup DB (+ baileys-auth bila ada) ke BACKUP_DIR
#   ./scripts/deploy.sh destroy   hapus container + volume (DATA HILANG, konfirmasi)
#   ./scripts/deploy.sh status    status container + health lokal & publik + tunnel
#   ./scripts/deploy.sh logs      log container (follow)
#
# Aman diulang: `up` menandai image lama sebagai :rollback, membangun image
# bertag commit, mengganti container tanpa menyentuh volume, menunggu sehat,
# lalu mem-prune image dangling (hanya yang tak bertag — image dasar build aman).
#
# Env lewat file .env di root repo (dibuat dari .env.example): bila ada,
# isinya dimuat ke container (kredensial LLM/STT & WHATSAPP_PROVIDER berlaku
# apa adanya). Tanpa .env, default aman image berlaku (simulated).
# Override perilaku lewat env shell: PORT, IMAGE, CONTAINER, VOLUME,
# ENV_FILE, MEMORY (default 1g), CPUS (default 2),
# WHATSAPP_PROVIDER (menang atas .env bila diset eksplisit),
# BACKUP_DIR (default ~/sigapbalita-backups), BACKUP_KEEP (default 14),
# PUBLIC_HEALTH_URL (default https://sigap.wedjaw.my.id/health).

set -euo pipefail
cd "$(dirname "$0")/.." || exit 1

IMAGE="${IMAGE:-localhost/sigapbalita:latest}"
ROLLBACK_IMAGE="localhost/sigapbalita:rollback"
CONTAINER="${CONTAINER:-sigapbalita}"
VOLUME="${VOLUME:-sigap-data}"
PORT="${PORT:-3000}"
ENV_FILE="${ENV_FILE:-.env}"
MEMORY="${MEMORY:-1g}"
CPUS="${CPUS:-2}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/sigapbalita-backups}"
BACKUP_KEEP="${BACKUP_KEEP:-14}"
PUBLIC_HEALTH_URL="${PUBLIC_HEALTH_URL:-https://sigap.wedjaw.my.id/health}"

COMMIT="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"

need_podman() {
  command -v podman >/dev/null 2>&1 || {
    echo "podman belum terpasang. Di Ubuntu/WSL: sudo apt-get install -y podman" >&2
    exit 1
  }
}

wait_healthy() {
  # 127.0.0.1 (bukan localhost): di sebagian mesin localhost resolve IPv6
  # sedangkan pasta/internal proxy hanya mendengar IPv4.
  for _ in $(seq 1 40); do
    curl -fsS "http://127.0.0.1:${PORT}/health" >/dev/null 2>&1 && return 0
    sleep 1
  done
  echo "Container tidak sehat setelah 40 detik. Log terakhir:" >&2
  podman logs --tail 30 "$CONTAINER" >&2 || true
  return 1
}

# Satu-satunya definisi cara container dijalankan — dipakai up & rollback.
run_container() {
  local img="$1"
  local deployed_commit="${DEPLOYED_COMMIT:-$COMMIT}"
  local args=(
    run -d
    --name "$CONTAINER"
    # --restart always (bukan unless-stopped): podman-restart.service systemd
    # hanya menjalankan "podman start --all --filter restart-policy=always"
    # saat boot, jadi unless-stopped tidak akan auto-start setelah WSL mati.
    --restart always
    # Bind loopback saja: pintu publik adalah tunnel ke localhost:3000.
    -p "127.0.0.1:${PORT}:3000"
    -v "${VOLUME}:/data:U"
    --read-only
    --tmpfs /tmp
    --cap-drop ALL
    --security-opt no-new-privileges
    --memory="$MEMORY"
    --cpus="$CPUS"
    --label "org.sigapbalita.deployed_commit=${deployed_commit}"
    --label "org.sigapbalita.deployed_at=$(date -u +%FT%TZ)"
  )
  if [ -f "$ENV_FILE" ]; then
    args+=(--env-file "$ENV_FILE")
    echo "env: $ENV_FILE dimuat ke container"
  else
    echo "env: $ENV_FILE tidak ada — default aman (WHATSAPP_PROVIDER=simulated)"
  fi
  args+=(
    -e NODE_ENV=production
    -e PORT=3000
    -e DATABASE_PATH=/data/app.db
    -e BAILEYS_AUTH_DIR=/data/baileys-auth
  )
  # Urutan prioritas provider WA: shell eksplisit > .env > simulated.
  # -e selalu menang atas --env-file, jadi jangan paksa simulated bila
  # .env sudah menyetel provider.
  if [ -n "${WHATSAPP_PROVIDER:-}" ]; then
    args+=(-e "WHATSAPP_PROVIDER=$WHATSAPP_PROVIDER")
  elif [ -f "$ENV_FILE" ] && grep -q '^WHATSAPP_PROVIDER=' "$ENV_FILE"; then
    :
  else
    args+=(-e WHATSAPP_PROVIDER=simulated)
  fi
  podman "${args[@]}" "$img" >/dev/null
}

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print $1}';
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | awk '{print $1}';
  else echo "-"; fi
}

# Backup DB (+ baileys-auth.tgz bila ada) ke BACKUP_DIR/<timestamp>/.
# Online bila container jalan (API backup SQLite via bun), selain itu salin
# file dari volume. Panggil dari `backup` dan sebelum `rollback`.
backup_now() {
  need_podman
  local ts dest
  ts="$(date +%Y%m%d-%H%M%S)"
  dest="$BACKUP_DIR/$ts"
  mkdir -p "$dest"

  copy_db_from() {
    # $1 = nama container sumber (yang sudah terpasang volume-nya di /data)
    podman cp "$1:/data/app.db" "$dest/app.db"
  }
  archive_baileys_from() {
    if podman exec "$1" test -d /data/baileys-auth 2>/dev/null; then
      podman exec "$1" tar -czf - -C /data baileys-auth >"$dest/baileys-auth.tgz" 2>/dev/null \
        && echo "baileys-auth terarsip -> $dest/baileys-auth.tgz" \
        || echo "PERINGATAN: arsip baileys-auth gagal (tar tidak tersedia?)" >&2
    fi
  }

  if podman container exists "$CONTAINER" 2>/dev/null; then
    if [ "$(podman inspect -f '{{.State.Running}}' "$CONTAINER")" = "true" ]; then
      # Online, urut dicoba: API backup bun:sqlite bila ada, lalu
      # VACUUM INTO (selalu ada di SQLite), terakhir salin file
      # (konsisten selama aplikasi idle — jalur ini hanya darurat).
      online_ok=""
      if podman exec "$CONTAINER" bun -e 'const {Database} = await import("bun:sqlite"); const db = new Database("/data/app.db"); if (typeof db.backup !== "function") process.exit(3); await db.backup("/tmp/sigap-backup.db");' >/dev/null 2>&1; then
        online_ok="sqlite backup API"
      elif podman exec "$CONTAINER" rm -f /tmp/sigap-backup.db >/dev/null 2>&1 &&
        podman exec "$CONTAINER" bun -e 'const {Database} = await import("bun:sqlite"); const db = new Database("/data/app.db"); db.exec("VACUUM INTO \"/tmp/sigap-backup.db\"");' >/dev/null 2>&1; then
        online_ok="VACUUM INTO"
      fi
      if [ -n "$online_ok" ]; then
        podman cp "$CONTAINER:/tmp/sigap-backup.db" "$dest/app.db"
        podman exec "$CONTAINER" rm -f /tmp/sigap-backup.db >/dev/null 2>&1 || true
        echo "backup online ($online_ok) -> $dest/app.db"
      else
        echo "backup online tidak tersedia — salin file (konsisten bila aplikasi idle)" >&2
        copy_db_from "$CONTAINER"
      fi
    else
      copy_db_from "$CONTAINER"
    fi
    archive_baileys_from "$CONTAINER"
  else
    echo "container $CONTAINER tidak ada — backup lewat container tmp bermount volume" >&2
    local tmpc="${CONTAINER}-backup-tmp"
    podman rm -f "$tmpc" >/dev/null 2>&1 || true
    podman run -d --name "$tmpc" -v "${VOLUME}:/data:ro" "$IMAGE" sleep 300 >/dev/null
    copy_db_from "$tmpc"
    archive_baileys_from "$tmpc"
    podman rm -f "$tmpc" >/dev/null 2>&1 || true
  fi

  [ -s "$dest/app.db" ] || { echo "backup gagal: $dest/app.db kosong/hilang" >&2; exit 1; }
  {
    echo "timestamp=$ts"
    echo "commit=$COMMIT"
    echo "image=$IMAGE"
    echo "app_db_sha256=$(sha256_file "$dest/app.db")"
    echo "app_db_bytes=$(wc -c <"$dest/app.db" | tr -d ' ')"
  } >"$dest/meta.txt"

  # Retensi: simpan BACKUP_KEEP backup terbaru (nama direktori = timestamp).
  if [ -n "$BACKUP_DIR" ] && [ "$BACKUP_KEEP" -ge 1 ] 2>/dev/null; then
    find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d | sort -r | tail -n +"$((BACKUP_KEEP + 1))" |
      while read -r old; do rm -rf "$old"; done
  fi
  echo "BACKUP OK $dest (lihat meta.txt)"
}

case "${1:-up}" in
  up)
    need_podman
    # Jalan pulang: image yang sedang jalan disimpan sebagai :rollback
    if podman image exists "$IMAGE" 2>/dev/null; then
      podman tag "$IMAGE" "$ROLLBACK_IMAGE" >/dev/null 2>&1 || true
      echo "image lama ditandai $ROLLBACK_IMAGE (untuk rollback)"
    fi
    echo "== build $IMAGE (commit $COMMIT) =="
    if [ "$COMMIT" != "unknown" ]; then
      podman build --format docker -t "localhost/sigapbalita:${COMMIT}" -t "$IMAGE" .
    else
      podman build --format docker -t "$IMAGE" .
    fi
    echo "== jalankan $CONTAINER (port $PORT, volume $VOLUME) =="
    podman rm -f "$CONTAINER" >/dev/null 2>&1 || true
    run_container "$IMAGE"
    wait_healthy
    # Bersih-bersih aman: hanya image dangling (tanpa tag) yang dibuang;
    # image dasar build (oven/bun) dan :rollback bertag tidak tersentuh.
    podman image prune -f >/dev/null 2>&1 \
      && echo "prune image dangling selesai" \
      || echo "prune dilewati (gagal prune, tidak fatal)" >&2
    echo "OK  http://127.0.0.1:${PORT}  commit $COMMIT (data persisten di volume $VOLUME)"
    ;;
  down)
    need_podman
    podman stop "$CONTAINER" >/dev/null 2>&1 || true
    # rm memakai -f agar tidak macet di container yang sudah berhenti setengah jalan.
    podman rm -f "$CONTAINER" >/dev/null 2>&1 || true
    echo "DOWN $CONTAINER berhenti. Data utuh di volume $VOLUME (up lagi untuk lanjut)."
    ;;
  restart)
    need_podman
    podman restart "$CONTAINER" >/dev/null
    wait_healthy
    echo "RESTARTED $CONTAINER sehat di port $PORT"
    ;;
  rollback)
    need_podman
    target="${2:-$ROLLBACK_IMAGE}"
    podman image exists "$target" 2>/dev/null || {
      echo "image rollback tidak ditemukan: $target" >&2
      echo "yang tersedia:" >&2
      podman images 'localhost/sigapbalita' >&2 || true
      exit 1
    }
    echo "== rollback ke $target =="
    backup_now
    podman rm -f "$CONTAINER" >/dev/null 2>&1 || true
    DEPLOYED_COMMIT="rollback:${target}" run_container "$target"
    wait_healthy
    echo "ROLLBACK OK ke $target (backup pra-rollback tersimpan di $BACKUP_DIR)"
    ;;
  backup)
    backup_now
    ;;
  destroy)
    need_podman
    if [ "${CONFIRM:-}" != "destroy" ]; then
      if [ -t 0 ]; then
        read -r -p "HAPUS container DAN volume $VOLUME (data hilang permanen)? [y/N] " ans
        case "$ans" in y|Y|yes|YES) ;;
          *) echo "Dibatalkan."; exit 1 ;;
        esac
      else
        echo "Refusing: jalankan dengan CONFIRM=destroy (data di volume akan hilang)." >&2
        exit 1
      fi
    fi
    podman stop "$CONTAINER" >/dev/null 2>&1 || true
    podman rm -f "$CONTAINER" >/dev/null 2>&1 || true
    podman volume rm "$VOLUME" >/dev/null 2>&1 || true
    if [ "${PURGE_IMAGE:-}" = "1" ]; then
      podman rmi "$IMAGE" >/dev/null 2>&1 || true
      echo "DESTROY container+volume+image selesai."
    else
      echo "DESTROY container+volume selesai. Image $IMAGE dipertahankan (PURGE_IMAGE=1 untuk ikut menghapus)."
    fi
    ;;
  status)
    need_podman
    echo "== container =="
    podman ps -a --filter "name=$CONTAINER" --format '{{.Names}}\t{{.Status}}\t{{.Ports}}' || true
    podman inspect "$CONTAINER" \
      --format 'commit={{index .Config.Labels "org.sigapbalita.deployed_commit"}} restarts={{.RestartCount}} health={{if .State.Health}}{{.State.Health.Status}}{{end}}' \
      2>/dev/null || echo "(container tidak ada)"
    echo "== health lokal =="
    curl -fsS "http://127.0.0.1:${PORT}/health" 2>/dev/null \
      && echo " <- OK (127.0.0.1:${PORT}/health)" \
      || echo "health: TIDAK TERJAWAB di port $PORT"
    echo "== health publik =="
    if [ -n "$PUBLIC_HEALTH_URL" ]; then
      curl -fsS -m 8 "$PUBLIC_HEALTH_URL" >/dev/null 2>&1 \
        && echo "OK $PUBLIC_HEALTH_URL" \
        || echo "TIDAK TERJAWAB $PUBLIC_HEALTH_URL (tunnel/PC mati?)"
    fi
    echo "== tunnel (cloudflared) =="
    systemctl --user is-active cloudflared 2>/dev/null \
      && echo "cloudflared: active" \
      || echo "cloudflared: tidak aktif / bukan unit user systemd di mesin ini"
    echo "== volume data =="
    mp="$(podman volume inspect -f '{{.Mountpoint}}' "$VOLUME" 2>/dev/null || true)"
    if [ -n "$mp" ]; then
      du -sh "$mp" 2>/dev/null || echo "$VOLUME di $mp"
    else
      echo "volume $VOLUME tidak ditemukan"
    fi
    echo "== image =="
    podman images 'localhost/sigapbalita' --format '{{.Repository}}:{{.Tag}} {{.Size}}' 2>/dev/null || true
    echo "== backup terakhir =="
    latest="$(find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -r | head -1 || true)"
    [ -n "$latest" ] && echo "$latest" || echo "belum ada backup di $BACKUP_DIR (jalankan: $0 backup)"
    ;;
  logs)
    need_podman
    podman logs -f --tail 100 "$CONTAINER"
    ;;
  *)
    echo "Pakai: up | down | restart | rollback [TAG] | backup | destroy | status | logs" >&2
    exit 2
    ;;
esac
