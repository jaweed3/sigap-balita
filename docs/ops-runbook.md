# Runbook Operasional: Deploy, Backup, Monitoring

Diperbarui 24 Desember 2026. Status jujur: catatan ini berbasis kondisi host
yang diperiksa pada 15 Desember 2026, jadi verifikasi ulang keadaan host,
versi image, dan status monitoring sebelum dipakai. Untuk scope lomba, WhatsApp
tetap outbox simulasi dan belum ada pengiriman nyata yang terverifikasi.

Satu aplikasi = **satu container Bun** (Elysia API + SolidJS statis, port 3000)
+ **satu volume** (`sigap-data` → `/data/app.db` SQLite, opsional
`/data/baileys-auth`). Tidak ada database server; SQLite tetap dipakai selama
skala masih kecil (beban nyata produksi terukur: RAM ±25 MB, CPU <1%, DB
<1 MB). PostgreSQL (DDL cermin di `db/schema/`) baru dipertimbangkan bila
metrik menuntut, lihat bagian "Scale" di bawah.

Jalur deploy kanonik: **`scripts/deploy.sh`** (atau `make <target>`).
`compose.yaml` adalah cermin persis argumen `podman run` di script itu,
ubah keduanya bersamaan bila mengubah cara container dijalankan.

## Perintah sehari-hari

| Perintah | Fungsi |
|---|---|
| `./scripts/deploy.sh up` | Build image (bert-tag commit + `latest`), simpan image lama sebagai `:rollback`, ganti container, tunggu `/health`, prune image dangling |
| `./scripts/deploy.sh status` | Satu layar: container + commit ter-deploy + restart count, health lokal & publik, tunnel, ukuran volume, image, backup terakhir |
| `./scripts/deploy.sh logs` | Log aplikasi (pino JSON ke stdout) |
| `./scripts/deploy.sh restart` | Restart container tanpa rebuild |
| `./scripts/deploy.sh backup` | Backup online DB ke `~/sigapbalita-backups/<timestamp>/` (+ `baileys-auth.tgz` bila ada, + `meta.txt` berisi sha256 DB) |
| `./scripts/deploy.sh rollback [TAG]` | Backup dulu, lalu jalankan image TAG lama (default `localhost/sigapbalita:rollback`) |
| `./scripts/deploy.sh down` | Container berhenti & dihapus; **volume/data utuh** |
| `./scripts/deploy.sh destroy` | Container + volume dihapus (**data hilang**; wajib `CONFIRM=destroy` non-interaktif) |
| `make` | Alias Makefile untuk semua perintah di atas |

### Auto-deploy PC Putih (pull-based)

Di PC produksi terpasang **auto-deploy**: systemd user timer
`sigap-autodeploy.timer` menjalankan `scripts/autodeploy.sh` tiap 1 menit
(unit ikut terpelihara dari repo, script menyalin ulang unit bila berubah
lalu `daemon-reload`).
Script hanya deploy bila (a) `origin/main` punya SHA baru, (b) working tree
PC bersih (tidak menimpa kerja manual operator), dan (c) run workflow
`check` GitHub Actions untuk SHA itu sudah `success`. Deploy memakai
`deploy.sh up` yang sama (rollback tag dibuat sebelum ganti); bila gagal
di tengah, script menjalankan `rollback` otomatis. Log: `~/sigapbalita-autodeploy.log`.
CI (GitHub Actions `check.yml`) berjalan pada setiap push/PR termasuk
container-smoke, tidak ada jalur deploy yang melewati CI.

Pasang/ulangi di host baru:

```bash
mkdir -p ~/.config/systemd/user
cp ops/systemd/sigap-autodeploy.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now sigap-autodeploy.timer
systemctl --user list-timers sigap-autodeploy.timer   # verifikasi terjadwal
```

Uji tanpa deploy: `DRY_RUN=1 ./scripts/autodeploy.sh`. Matikan sementara:
`systemctl --user disable --now sigap-autodeploy.timer` (deploy manual
`deploy.sh up` selalu bisa). Unit memakai `%h`, jadi path home tidak
di-hardcode; script mengasumsikan repo di `~/sigapbalita`.

Tidak pernah disentuh deploy adalah isi volume `/data`: update aplikasi =
build ulang + ganti container.

## Konfigurasi (.env)

`deploy.sh` dan compose memuat `.env` di root repo ke container bila file ada
(`--env-file` / `env_file`). **Nilai di `.env` berlaku apa adanya di
produksi**, termasuk kredensial LLM/STT. Prioritas provider WhatsApp:
env shell eksplisit > `.env` > default aman image (`simulated`). Tanpa
`.env`, container jalan dengan `WHATSAPP_PROVIDER=simulated` (pesan hanya ke
outbox DB, tanpa HTTP keluar).

`.env` tidak pernah di-commit (sudah di `.gitignore`); di repo hanya
`.env.example`. Di server produksi, simpan `.env` dengan `chmod 600`.

Env lain yang di-override script (bukan dari `.env`): `NODE_ENV=production`,
`PORT=3000` (internal), `DATABASE_PATH=/data/app.db`,
`BAILEYS_AUTH_DIR=/data/baileys-auth`, limit `--memory=1g --cpus=2`
(override: `MEMORY=`, `CPUS=`), bind host `PORT` (default 3000, selalu
127.0.0.1, satu-satunya pintu publik Cloudflare Tunnel ke localhost).

## Backup & restore

- `./scripts/deploy.sh backup`: online (API backup SQLite via bun:sqlite)
  bila container jalan; salin file bila tidak. Retensi 14 backup terakhir di
  `~/sigapbalita-backups/` (override `BACKUP_KEEP`, `BACKUP_DIR`).
- `rollback` otomatis backup dulu.
- **Restore drill** (sebelum dipercaya): jalankan container kosong dengan
  volume baru, salin `app.db` backup ke `/data/app.db`, nyalakan, cek
  `/health` + login. Contoh:

  ```bash
  podman volume create sigap-restore-test
  podman run -d --name sigap-restore-test -p 3001:3000 \
    -v sigap-restore-test:/data:U \
    -e NODE_ENV=production \
    localhost/sigapbalita:latest
  podman cp ~/sigapbalita-backups/<timestamp>/app.db sigap-restore-test:/data/app.db
  podman restart sigap-restore-test   # atau down/up bila perlu
  curl http://127.0.0.1:3001/health
  podman rm -f sigap-restore-test && podman volume rm sigap-restore-test
  ```

## Monitoring

Satu container ops terpisah: **Uptime Kuma** (`ops/monitoring/compose.yaml`,
bind hanya `127.0.0.1:3001`). Sengaja bukan Grafana/Prometheus stack, untuk
satu container aplikasi, yang dibutuhkan adalah "situs bisa dibuka dari luar
atau tidak" + alert, bukan metrik deret waktu. Resource host (RAM/disk PC)
dipantau lewat `deploy.sh status` + healthcheck bawaan container.

Setup sekali (PC produksi):

1. Jalankan: `podman run -d --name sigap-monitor --restart always
   -p 127.0.0.1:3001:3001 -v sigap-monitor-data:/app/data
   louislam/uptime-kuma:1` (atau `podman-compose -f ops/monitoring/compose.yaml up -d`).
2. Publikasikan lewat tunnel yang sudah ada (tanpa Worker):
   `cloudflared tunnel route dns wedjaw monitor.<domain-apex>`. Di PC Putih
   perintah ini gagal karena `~/.cloudflared/cert.pem` tidak ada, aman
   dijalankan dari mesin lain yang punya cert login Cloudflare untuk akun
   yang sama (15 Des 2026 record `monitor.wedjaw.my.id` dibuat dari Mac:
   CNAME → `<tunnel-id>.cfargotunnel.com`, proxied). Alternatif manual:
   dashboard Cloudflare dengan record yang sama, atau `cloudflared tunnel
   login` sekali di PC lalu ulangi perintah route dns. Lanjut tambahkan
   ingress `monitor.<domain-apex> -> http://localhost:3001` **sebelum**
   catch-all `http_status:404` di `~/.cloudflared/config.yml`, restart unit
   `cloudflared` (`systemctl --user restart cloudflared`).
3. Buat akun admin di `https://monitor.<domain-apex>` (password kuat;
   password tidak disimpan di repo). Status 15 Des 2026: sudah dibuatkan
   via socket API Kuma, kredensialnya disimpan hanya di PC produksi,
   `~/sigapbalita/.monitor-admin.txt` (chmod 600), bukan di repo.
4. Tambah monitor: (status 15 Des 2026: keduanya sudah dibuat dan UP)
   - Nama `Sigap publik (health)`, tipe keyword, URL
     `https://sigap.<domain-apex>/health`, interval 60 dtk, kata kunci
     `"ok":true`.
   - Nama `Sigap publik (halaman)`, tipe HTTP, URL
     `https://sigap.<domain-apex>/`, interval 300 dtk, expect status 200.
5. Hubungkan notifikasi (Telegram/email) di halaman Notifications Kuma.

Catatan: monitor dari dalam container Kuma memakai URL **publik**, bukan
`localhost:3000` (localhost di dalam container Kuma adalah dirinya sendiri).
URL publik sekaligus menguji tunnel + DNS + TLS, jadi satu kegagalan di jalur
itu langsung terlihat.

Membedakan penyebab mati: `deploy.sh status` di host membandingkan health
lokal vs publik: lokal OK + publik gagal = tunnel/jaringan; keduanya gagal =
container/proses.

## Host produksi saat ini: PC Putih (WSL2)

- Source di `~/sigapbalita` adalah **clone GitHub** (`main`), jadi provenance
  selalu bisa ditelusur: `./scripts/deploy.sh status` menampilkan commit
  ter-deploy dari label image.
- Restart policy container wajib `always`: `podman-restart.service` hanya
  menjalankan container ber-policy `always` saat boot (policy
  `unless-stopped` terbukti tidak auto-start setelah WSL mati, insiden
  11 Des 2026). Linger user systemd aktif (`loginctl` → `Linger=yes`), dan
  `.wslconfig` berisi `vmIdleTimeout=-1` agar WSL tidak mati idle.
- **Syarat situs publik hidup: PC Windows terjaga (tidak sleep/mati) dan
  WSL2 berjalan.** Sesi SSH/terminal WSL mana pun membangunkan WSL;
  cloudflared (enabled) dan container (policy `always`) lalu start otomatis.
  Cek setting sleep Windows dari PowerShell admin di PC:
  `powercfg /query SCHEME_CURRENT SUB_SLEEP STANDBYIDLE`, target AC:
  `0x0` (never) bila PC ini memang host produksi.
- SSH Windows semula default shell-nya `wsl.exe` yang menolak `-c`, sehingga
  perintah non-interaktif dari luar gagal dan scp ikut gagal. Sudah
  diperbaiki per 15 Des 2026: `DefaultShell` di `HKLM\SOFTWARE\OpenSSH`
  disetel ke `powershell.exe` (via `Set-ItemProperty` dari sesi WSL), dan
  SSH non-interaktif kini bekerja, mis.
  `ssh pc-putih 'wsl.exe curl -fsS http://127.0.0.1:3000/health'`.
  Restart layanan sshd masih opsional.
- Kebersihan image: `deploy.sh up` mem-prune hanya image dangling. Image
  dasar (`docker.io/oven/bun:1-slim`) dan tag `:rollback`/`:<commit>`
  tidak tersentuh. Cek tumpukan dengan `podman system df`.

## Pindah host (bila produksi tidak lagi di PC Putih)

Container dan volume tidak berubah. Yang dipindah:

1. Clone repo di host baru, taruh `.env` produksi (`chmod 600`).
2. `podman` rootless + `podman-restart.service` + linger seperti di atas.
3. Restore DB: jalankan container sekali dengan volume baru
   (`deploy.sh up` akan seed DB demo), berhenti, salin `app.db` backup
   (dan `baileys-auth/` bila ada) ke volume, `up` lagi.
4. Arahkan tunnel/DNS host baru ke `http://localhost:3000`; verifikasi
   `curl https://<domain>/health`.

## Scale: kenapa sekarang tidak, dan pemicunya nanti

SQLite = satu proses penulis pada satu file volume. **Jangan menjalankan
lebih dari 1 replica** terhadap volume yang sama (risiko korup). Scale yang
tersedia sekarang: vertikal (limit `MEMORY`/`CPUS`, atau RAM host), profil
produksi saat ini (±25 MB RAM) memberi ruang sangat besar. Job terjadwal
(pre-reminder tiap 6 jam) berjalan di dalam proses aplikasi, dan sesi WA
Baileys tunggal per proses; keduanya juga mengikat aplikasi ke satu instance.

Pemicu pindah ke PostgreSQL + banyak replica (kerjakan sebagai proyek
terpisah, bukan lewat compose): ukuran DB/baris tumbuh jauh, atau CPU/RAM
container menyentuh limit terus-menerus, atau perlu >1 instance karena
availability. Jalurnya sudah disiapkan kode: DDL PostgreSQL cermin di
`db/schema/`, akses data lewat `repositories/`, sesi login sudah di DB,
yang perlu diganti adalah koneksi DB, throttle login in-memory → DB/Redis,
job pre-reminder → satu worker/leader, dan Baileys → satu worker khusus.
Sampai pemicu itu terjadi, menambahnya hanya menambah permukaan gagal.

## Verifikasi cepat sesudah deploy

```bash
./scripts/deploy.sh status
curl -fsS http://127.0.0.1:3000/health        # {"ok":true,...}
curl -fsS https://sigap.<domain-apex>/health # dari luar host
```

Indikator gagal yang paling kuat lebih dulu: status di halaman monitoring
(Uptime Kuma) + `deploy.sh status` membandingkan lokal vs publik (lihat
bagian Monitoring).
