#!/usr/bin/env bash
# Deploy SigapBalita dengan Podman polos (tanpa podman-compose).
#
#   ./scripts/deploy.sh up        build + jalankan (data di volume, aman diulang)
#   ./scripts/deploy.sh down      berhenti + hapus container (data TETAP di volume)
#   ./scripts/deploy.sh destroy   hapus container + volume (DATA HILANG, konfirmasi)
#   ./scripts/deploy.sh status    status container + health
#   ./scripts/deploy.sh logs      log container (follow)
#
# Aman diulang: `up` mengganti container lama dengan image terbaru tanpa
# menyentuh volume data. Konfigurasi lewat env: PORT (default 3000),
# IMAGE, CONTAINER, VOLUME, WHATSAPP_PROVIDER (default simulated).

set -euo pipefail
cd "$(dirname "$0")/.." || exit 1

IMAGE="${IMAGE:-localhost/sigapbalita:latest}"
CONTAINER="${CONTAINER:-sigapbalita}"
VOLUME="${VOLUME:-sigap-data}"
PORT="${PORT:-3000}"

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

case "${1:-up}" in
  up)
    need_podman
    echo "== build $IMAGE =="
    podman build --format docker -t "$IMAGE" .
    echo "== jalankan $CONTAINER (port $PORT, volume $VOLUME) =="
    podman rm -f "$CONTAINER" >/dev/null 2>&1 || true
    # --restart always (bukan unless-stopped): podman-restart.service systemd
    # hanya menjalankan "podman start --all --filter restart-policy=always"
    # saat boot, jadi unless-stopped tidak akan auto-start setelah WSL mati.
    podman run -d \
      --name "$CONTAINER" \
      --restart always \
      -p "${PORT}:3000" \
      -v "${VOLUME}:/data:U" \
      -e NODE_ENV=production \
      -e PORT=3000 \
      -e DATABASE_PATH=/data/app.db \
      -e BAILEYS_AUTH_DIR=/data/baileys-auth \
      -e WHATSAPP_PROVIDER="${WHATSAPP_PROVIDER:-simulated}" \
      "$IMAGE" >/dev/null
    wait_healthy
    echo "OK  http://127.0.0.1:${PORT}  (data persisten di volume $VOLUME)"
    ;;
  down)
    need_podman
    podman stop "$CONTAINER" >/dev/null 2>&1 || true
    # rm memakai -f agar tidak macet di container yang sudah berhenti setengah jalan.
    podman rm -f "$CONTAINER" >/dev/null 2>&1 || true
    echo "DOWN $CONTAINER berhenti. Data utuh di volume $VOLUME (up lagi untuk lanjut)."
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
    podman ps -a --filter "name=$CONTAINER" --format '{{.Names}}\t{{.Status}}\t{{.Ports}}'
    curl -fsS "http://127.0.0.1:${PORT}/health" >/dev/null 2>&1 \
      && echo "health: OK (http://127.0.0.1:${PORT}/health)" \
      || echo "health: TIDAK TERJAWAB di port $PORT"
    ;;
  logs)
    need_podman
    podman logs -f --tail 100 "$CONTAINER"
    ;;
  *)
    echo "Pakai: up | down | destroy | status | logs" >&2
    exit 2
    ;;
esac
