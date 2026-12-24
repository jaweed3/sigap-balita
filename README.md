# SigapBalita — Co-Pilot Kunjungan Rumah Posyandu

Aplikasi web untuk membantu bidan penanggung jawab Posyandu dan kader mengubah data pencatatan balita yang sudah ada menjadi **daftar kunjungan rumah yang terprioritas, disetujui bidan, dan tertutup loop-nya**.

> Dari angka SKDN menjadi daftar nama.

Proyek ini dibangun untuk cabang **Software Development — Tech League GDGoC IPB 2026** (Agentic Era: Human-AI Collaboration in the Digital Economy).

## Submission & demo

- Demo publik: <https://sigap.wedjaw.my.id> (lokal: `http://localhost:3000`)
- Proposal teknis: [`docs/proposal-teknis.md`](docs/proposal-teknis.md)
- Catatan uji demo sebagai juri (lokal + tautan publik): [`docs/uji-demo-juri.md`](docs/uji-demo-juri.md)
- Peta fitur & protokol pengujian: [`feature-map.md`](docs/feature-map.md)

## Alur dalam satu siklus

1. Bidan mengimpor ekspor data balita (CSV mengikuti format register Posyandu/e-PPGBM/ASIK).
2. Agen memindai layanan yang terlewat per anak: absen penimbangan, berat tidak naik, imunisasi tertinggal — setiap tanda disertai alasannya.
3. Bidan menyetujui/menunda antrean kunjungan (gerbang human-in-the-loop); kandidat rujukan diputuskan terpisah.
4. Kader menerima tugas per RT di dashboard Hari Ini (ringkasan, cari/filter RT & status, badge balasan WA ibu), membuka brief rumah tangga (riwayat berat/imunisasi, checklist SAJI interaktif), dan mencatat hasil kunjungan dalam tiga ketukan — termasuk kunjungan ulang untuk tugas Jadwal Ulang dan antrian offline yang tersinkron otomatis. Halaman Wilayah Saya (read-only) dan Riwayat melengkapi perannya; detail implementasi di [`rencana-role-kader.md`](docs/rencana-role-kader.md).
5. Bidan mengevaluasi hasil, menutup siklus, dan mengekspor hasilnya kembali.

Fitur yang sengaja **tidak** dibangun: aplikasi orang tua terpisah (orang tua cukup menerima pesan WhatsApp simulasi), integrasi API ASIK langsung (impor/ekspor CSV), dan klasifikasi gizi baru (status diambil dari sumber, diverifikasi bidan).

## Struktur kode

- `src/client/features/` — SPA SolidJS, satu folder per fitur (komponen + hook + CSS colocated). Lihat [`src/client/README.md`](src/client/README.md).
- `src/server/modules/` — API Elysia, vertical slice per fitur (`routes`/`domain`/`repository`/`service`). Lihat [`src/server/README.md`](src/server/README.md).
- `src/shared/` — tipe & logika murni lintas client/server.
- `tests/` — unit & scenario test terpusat; `tests/helpers/` berisi scenario builder.
- `docs/adr/` — keputusan arsitektur, mulai dari [`ADR 0001`](docs/adr/0001-struktur-feature-modul.md).

Boundary dijaga otomatis oleh `bun run check` (Biome + dependency-cruiser + knip) dan dijalankan di CI. Import antar-area memakai alias `@client/*`, `@server/*`, `@shared/*`.

## Menjalankan secara lokal

Prasyarat: [Bun](https://bun.sh) ≥ 1.1.

```bash
bun install
bun run seed        # membuat database demo dari sample-data/ (sintetis)
bun run build       # build frontend SolidJS ke dist/client
bun start           # server + frontend di http://localhost:3000
```

Mode pengembangan (server + Vite terpisah, API diproksi):

```bash
bun run seed
bun run dev         # terminal 1: Elysia di :3000
bun run dev:web     # terminal 2: Vite di :5173
```

Ada **dua pintu login** yang terpisah:

1. **Login production** — email/username + kata sandi akun asli. Akun asli pertama (1 bidan per install) dibuat sekali via env `INITIAL_ADMIN_*` atau `bun run create-admin`; bidan lalu menambah kader dari Pengaturan → Penugasan Kader (kader wajib mengganti kata sandi sementara saat login pertama). Bidan kedua tidak dibuat dari UI — install baru berarti posyandu baru.
2. **Login Demo** — tombol kecil **Demo** di bawah form login (tampil bila mode demo hidup), lalu pilih peran Bidan/Kader Sari/Kader Rina tanpa kata sandi. Sesi demo hanya menyentuh workspace demo (`kind='demo'`, data sintetis dari `sample-data/`) dan tidak pernah bisa masuk dengan login production, begitu pula sebaliknya. Mode demo **default hidup termasuk production** untuk lomba (`DEMO_ENABLED=false` untuk mematikannya); reset data demo tetap mati di production kecuali `ENABLE_DEMO_RESET=1`, dan hanya menghapus workspace demo.

Login yang gagal 5 kali dalam 10 menit dikunci sementara (HTTP 429 + header `Retry-After`).

Verifikasi:

```bash
bun test            # unit test aturan pindaian (domain)
bunx tsc --noEmit   # typecheck penuh client + server
bun run check       # lint (Biome) + format + typecheck + casing guard + build web + test — aturan & anti-pattern: aturan-kode.md
```

## Arsitektur

Satu modular monolith di runtime Bun — satu proses menyajikan API dan frontend dari origin yang sama.

```
src/
  shared/            Tipe domain bersama client & server (tanpa dependensi runtime)
  server/
    domain/          Logic murni yang bisa diuji: scanner layanan terlewat, hitung SKDN
    services/        Auth, impor bundle, orkestrator agen, workflow, ringkasan, seed
    repositories/    Akses data per agregat (users, children, imports, cycles, messages, audit)
    http/            Plugin route Elysia per peran (auth, bidan, kader)
    ports/           Kontrak murni: AgentOrchestrator, Notifier, Transcriber, RegisterExtractor
    adapters/        Implementasi port: Baileys & simulasi WhatsApp, LLM parse, STT
    infrastructure/  Koneksi DB (SQLite via bun:sqlite untuk demo), sesi, helper HTTP
    app.ts           Komposisi aplikasi Elysia + serving SPA produksi
    index.ts         Entry point: seed bila DB kosong, lalu listen
  client/
    views/           Login gate ada di App; BidanView & KaderView per peran
    lib/             Helper format presentasi
    api.ts           Eden Treaty client (type-safe end-to-end)
db/schema/           DDL PostgreSQL (target produksi) — cermin dari src/server/infrastructure/schema/
sample-data/         Data demo sintetis mengikuti format register/e-PPGBM/ASIK publik
scripts/             Generator data sintetis & seed sekali jalan
```

Keputusan kunci:

- **Inti deterministik, LLM sebagai orkestrator.** Aturan pindaian, skor prioritas, hitung SKDN, dan transisi status adalah kode biasa yang diuji unit. Orkestrator agen menjalankan pipeline yang sama; bila provider LLM tidak tersedia, mode fallback deterministik mengeksekusinya dan jejaknya ditandai di UI (`FALLBACK_COMPLETED`).
- **Tool-calling sesuai use case (bukan chatbot bebas).** Model memilih urutan tool domain read-only sendiri dalam loop tercatat (`src/server/domain/agentTools.ts`): `get_register_overview` → `compute_skdn` + `scan_missing_services` → `get_child_history` (telusuri anak prioritas) → `draft_household_brief` (brief kunjungan SAJI) → `get_coverage_by_rt` / `get_kader_workload` → ringkasan narasi untuk bidan. Guardrail di server: periode run dikunci (argumen periode model di-clamp), flags/SKDN yang disimpan selalu output tool kanonis penuh (bukan saringan/karangan model), model hanya menerima kode register `child_alias` — nama anak/NIK/nomor ibu tidak dikirim dan narasinya disanitasi dari kode alias — tool tak dikenal/anak tak ditemukan dikembalikan sebagai error untuk dicoba lagi, dan berhenti sebelum tool inti memicu pengingat. Tanpa `LLM_API_KEY`, orkestrator deterministik menjalankan tool inti yang sama.
- **Guardrail di server, bukan di prompt.** Dispatch menolak antrean yang belum disetujui bidan; setiap tool call divalidasi dan diaudit (`agent_runs`, `tool_calls`, `audit_logs` append-only).
- **Adapter untuk integrasi masa depan.** Sumber data sekarang CSV/XLSX (nanti API ASIK/SatuSehat); notifikasi sekarang simulasi WhatsApp (nanti WhatsApp Business API). Mengganti keduanya tidak menyentuh domain services.
- **Database demo SQLite embedded** agar clone-and-run tanpa layanan eksternal; skema PostgreSQL di `db/schema/` (8 file SQL per domain) adalah target produksi dengan struktur tabel yang sama.
- **Read path ringan tanpa ganti protokol:** Eden tetap dipakai; GET read dikompresi (brotli/gzip, `src/server/infrastructure/compression.ts`) dan conditional-GET via ETag (`httpCache.ts`, selalu `private, max-age=0`). DTO list dipisah dari detail (`/api/children` ramping vs `/api/children/:id/detail` penuh), dan `/api/summary` hanya membawa inti dashboard — jejak agen, audit, log WA dimuat halaman masing-masing (`/api/agent-trace`, `/api/audit-trail`, `/api/messages`). Angka sebelum/sesudah dan pemicu Fase 2C (pushdown agregat SQL bila skala membesar) tercatat sebagai komentar di service terkait; ukur ulang kapan pun dengan `bun scripts/bench-api.ts`.

## Komunikasi WhatsApp — ibu tidak perlu web/aplikasi

Agen dan kader berkomunikasi dengan ibu lewat **WhatsApp biasa** (Baileys = library WhatsApp Web). Ibu hanya membalas pesan dari nomor kader/posyandu yang sudah dikenal — tidak ada undangan aplikasi, tidak ada login.

```
Bidan setujui kunjungan (web dashboard)
  → server kirim WA ke kader (tugas) + WA ke ibu (template pengingat yang disetujui bidan)
  → ibu balas: "1" (mau dikunjungi) / "2" (datang ke posyandu) / teks bebas
  → balasan tercatat di dashboard bidan (menu Evaluasi & WA → Komunikasi WhatsApp)
  → kata kunci tanda bahaya → tugas dieskalasi + kandidat rujukan dibuat, bidan yang memutuskan
  → ibu minta jadwal ulang → tugas RESCHEDULED, terpantau bidan sampai benar-benar datang
```

Guardrail-nya tetap sama: **tidak ada pesan keluar sebelum bidan menyetujui dispatch** (server menolak), agen tidak memberi nasihat klinis di jalur balasan, dan tanda bahaya diteruskan ke bidan hari itu juga sebagai kandidat rujukan — bukan dinilai agen.

### Menyalakan Baileys (produksi/lab)

Default demo memakai adapter simulasi (outbox di DB, tanpa HTTP keluar). Untuk WA sungguhan:

```bash
bun install                      # Baileys sudah tercantum di package.json, jangan bun add (mengubah lockfile)
cp .env.example .env             # file env LENGKAP (bukan hanya Baileys): tinjau semua variabel, lalu set WHATSAPP_PROVIDER=baileys
bun start                        # pertama kali: scan QR dengan nomor posyandu/kader
```

- Pairing QR dilakukan **sekali** dengan satu nomor khusus posyandu (jangan nomor pribadi bidan). Folder kredensialnya (`BAILEYS_AUTH_DIR`, default `data/baileys-auth/`) sudah di-`.gitignore` — anggap setara password.
- Nomor WA ibu dibaca dari kolom opsional `children.mother_phone` (format kanonik `62…`, diisi dari register/KMS saat impor via kolom `mother_phone`/`mother_phone_synthetic`). Bila nomor kosong atau Baileys/socket bermasalah, adapter **jatuh ke outbox simulasi** dan mencatat alasannya — alur tidak pernah macet diam-diam.
- Balasan masuk ditangkap dari event `messages.upsert` Baileys, diklasifikasikan deterministik (`1`/`2`/kata kunci jadwal/tanda bahaya/bebas — lihat `src/server/domain/parentReply.ts`), lalu dicatat ke `messages.reply_code` tugas terkait. Endpoint `POST /api/whatsapp/inbound` (khusus bidan) adalah jembatan setara untuk demo/uji loop yang sama tanpa socket sungguhan.
- **Risiko jujur:** Baileys adalah WA Web _unofficial_ yang secara teknis melanggar ToS WhatsApp untuk pemakaian massal — pakai nomor khusus terpisah, volume wajar, dan siapkan migrasi ke **WhatsApp Business API** resmi (adapter baru di interface `Notifier` yang sama, services tidak berubah).

## Deployment (Podman)

Stack produksi disengaja seringan mungkin: **satu proses Bun** (Elysia API + SolidJS statis dari `dist/`) dan **SQLite di volume** — tidak ada database server terpisah. `Containerfile` multi-stage: stage build menjalankan Vite, stage runtime hanya berisi `node_modules` produksi + `src/server` + `src/shared` + `dist/client` + `sample-data` (untuk seed awal), jalan sebagai user non-root `bun`, root filesystem bisa read-only.

```bash
podman build --format docker -t localhost/sigapbalita:latest .
podman run -d --name sigapbalita -p 3000:3000 -v sigap-data:/data:U localhost/sigapbalita:latest
# atau dengan compose (healthcheck + restart policy sudah disetel):
podman-compose up -d --build
```

Jalur termudah (tanpa plugin compose): `./scripts/deploy.sh up|down|restart|rollback|backup|destroy|status|logs` (atau `make up`, `make down`, `make backup`, `make rollback`, `make status`) — `up` membangun image bertag commit, menyimpan image lama sebagai `:rollback`, mengganti container tanpa menyentuh volume, menunggu sehat, lalu mem-prune image dangling; `down` hanya berhenti (data utuh); `backup` menyalin DB (+ `baileys-auth` bila ada) ke `~/sigapbalita-backups/`; `rollback` backup dulu lalu menjalankan image lama; `destroy` butuh konfirmasi eksplisit karena menghapus volume. `compose.yaml` adalah cermin persis dari argumen `podman run` di `deploy.sh` (file inilah jalur kanoniknya). Bila `.env` ada di root repo, isinya dimuat ke container (kredensial & `WHATSAPP_PROVIDER` dari `.env` berlaku apa adanya; tanpa `.env` default aman `simulated`). Runbook operasional lengkap (backup/restore, monitoring Uptime Kuma, auto-deploy, pindah host, batas scale SQLite): [`docs/ops-runbook.md`](docs/ops-runbook.md). Auto-deploy pull-based tersedia (`scripts/autodeploy.sh` via systemd timer: pull + deploy hanya bila CI `check.yml` untuk commit itu hijau, gagal → rollback otomatis); deploy manual tetap bisa kapan pun lewat `deploy.sh up`.

Contoh topologi yang didukung: satu host (VM/PC/server kecil) menjalankan container di atas, diakses publik lewat reverse proxy atau tunnel HTTPS yang meneruskan ke `localhost:3000` (satu origin, jadi cookie sesi dan `/api/*` tidak berubah). Detail operasional instance tertentu (host, tunnel, jadwal auto-deploy) adalah runbook privat operator dan sengaja tidak ditulis di README publik ini; pola generiknya ada di [`docs/ops-runbook.md`](docs/ops-runbook.md).

- **State hanya di volume `/data`** (`app.db` SQLite + `baileys-auth/` bila WA sungguhan). Update aplikasi = build ulang + ganti container; volume tidak disentuh. Backup: `./scripts/deploy.sh backup` (online via API backup SQLite, retensi 14 terakhir di `~/sigapbalita-backups/`), karena SQLite = **satu proses penulis** — jangan menjalankan lebih dari satu replica di volume yang sama.
- **TLS wajib di produksi**: `NODE_ENV=production` membuat cookie sesi berflag `Secure`, jadi aplikasi harus diakses lewat HTTPS (terminasi TLS di reverse proxy, atau jaringan terpercaya/VPN). Di `http://` biasa browser menolak cookie setelah login. Di mesin lokal tanpa proxy, akses memakai `http://127.0.0.1:3000` masih bisa untuk uji API (curl), tapi login UI penuh butuh HTTPS atau `NODE_ENV` non-production.
- **Default aman**: image menyetel `WHATSAPP_PROVIDER=simulated` (pesan hanya tercatat di outbox), dan nilai itu berlaku bila `.env` produksi tidak menyetel provider. Bila `.env` memuat `WHATSAPP_PROVIDER=baileys`, nilai itulah yang jalan di container (pairing QR sekali dari halaman Evaluasi & WA; jalur kirim tidak pernah menunggu pairing — sebelum terhubung pesan tetap jatuh ke outbox).
- **Kredensial pertama di production**: buat posyandu asli + bidan pertama sekali via env `INITIAL_ADMIN_USERNAME`/`INITIAL_ADMIN_PASSWORD`/`INITIAL_POSYANDU_NAME` (dan `INITIAL_ADMIN_EMAIL`) saat boot pertama, atau CLI `bun run create-admin --posyandu-name "Posyandu …" --username bidan --email bidan@…` dengan sandi lewat env `INITIAL_ADMIN_PASSWORD`. Kredensial tidak pernah di-commit dan tidak ditulis script ke log. Bidan lalu menambah kader dari Pengaturan → Penugasan Kader → Kader & Akun (kata sandi sementara wajib diganti kader saat login pertama). Untuk lomba, mode demo default hidup (`DEMO_ENABLED=true`) — matikan (`false`) dan set `ENABLE_DEMO_RESET` kosong begitu production asli dipakai pengguna nyata. Login gagal 5×/10 menit per identifier dikunci sementara (429).
- Verifikasi cepat sesudah deploy: `curl http://127.0.0.1:3000/health` harus `{"ok":true}`; healthcheck container mencapai `healthy` dalam ~1 menit pertama. Ukuran image terukur saat dokumen ini ditulis: ±324 MB (didominasi runtime Bun + dependensi produksi termasuk Baileys) — optimasi lanjutan (mis. memangkas aset maskot `dist/`, memisahkan dependensi Baileys) adalah pekerjaan terpisah bila target footprint diperketat.

### Akses publik via reverse proxy / tunnel

Terminasi TLS di reverse proxy atau tunnel (mis. Cloudflare Tunnel) yang meneruskan hostname publik ke `http://localhost:3000`. Satu origin persis seperti akses lokal, jadi tidak perlu Worker/proxy tambahan: kode server (Elysia + bun:sqlite + Baileys) berjalan di origin container. Verifikasi sesudah pasang: `curl https://<hostname>/health` harus `{"ok":true}`. Mencabut akses publik = matikan proxy/tunnel, lalu `./scripts/deploy.sh down`.

## Data demo & privasi

- Seluruh data di `sample-data/` adalah **sintetis** (generator deterministik di `scripts/generate-sample-data.py`), dibuat mengikuti format publik Register Balita Posyandu (Format 2), Kohort Balita, e-PPGBM, ASIK, dan Buku KIA 2024. Tidak ada data pasien asli, tidak ada NIK.
- Aplikasi tidak menghitung ulang klasifikasi gizi: penanda status diambil dari sumber dan selalu diverifikasi bidan.
- Angka kanonis data demo: **48 anak** (`sample-data/children.csv`). Reset/seed workspace demo deterministik dan idempoten (selalu kembali 48, drift hasil impor/uji hilang; teruji di `tests/seedReset.test.ts`). Sebelum penjurian, operator wajib me-reset workspace demo di instance demo (tombol Reset Demo bila `ENABLE_DEMO_RESET=1`, atau `bun run seed` di server) lalu memastikan dashboard menampilkan 48; jangan mengimpor data uji ke workspace demo sesudahnya.

## Environment

Sumber kebenaran daftar variabel adalah [`.env.example`](.env.example) (berkomentar per variabel); tabel ini ringkasannya dan harus berubah bersamaan.

| Variabel        | Default       | Keterangan                                                |
| --------------- | ------------- | --------------------------------------------------------- |
| `PORT`          | `3000`        | Port server                                               |
| `DATABASE_PATH` | `data/app.db` | Lokasi file SQLite                                        |
| `NODE_ENV`      | —             | `production` untuk cookie `Secure` + serving build statis |
| `LOG_LEVEL`     | `info`        | Level log pino                                            |
| `WHATSAPP_PROVIDER` | `simulated` | `simulated` = outbox DB saja (demo); `baileys` = WA sungguhan via pairing QR |
| `BAILEYS_AUTH_DIR` | `data/baileys-auth` | Folder kredensial pairing Baileys (rahasia, jangan commit) |
| `DEMO_ENABLED`  | `true`        | Mode demo (tombol Demo + `POST /api/auth/demo-login`). Set `false` untuk production asli |
| `ENABLE_DEMO_RESET` | —         | `1` mengizinkan reset workspace demo di production (default mati → 404). Hanya instance demo/lomba |
| `INITIAL_POSYANDU_NAME`, `INITIAL_POSYANDU_VILLAGE`, `INITIAL_PUSKESMAS_NAME` | — | Bootstrap posyandu asli saat boot pertama |
| `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`, `INITIAL_ADMIN_DISPLAY_NAME` | — | Bootstrap bidan pertama, atau pakai `bun run create-admin` |
| `LLM_API_KEY`   | —             | Kunci provider LLM OpenAI-compatible; kosong = agen deterministik. `OPENAI_API_KEY` environment sengaja **tidak** dibaca |
| `LLM_BASE_URL`  | `https://api.openai.com/v1` | Base URL gateway LLM                          |
| `LLM_MODEL`     | `gpt-4o-mini` | Model yang mendukung tool calling                         |
| `STT_PROVIDER`  | —             | `groq` / `openai-compatible` / `none` untuk transkripsi voice note |
| `STT_API_KEY`, `STT_BASE_URL`, `STT_MODEL` | — / per provider / `whisper-large-v3` (Groq) | Konfigurasi STT; kunci fallback ke `LLM_API_KEY` (generik) |
| `GROQ_API_KEY`  | —             | Alternatif `STT_API_KEY` khusus Groq (dipakai STT + parser) |
| `LLM_PARSE_API_KEY`, `LLM_PARSE_BASE_URL`, `LLM_PARSE_MODEL` | — / Groq / `openai/gpt-oss-20b` | LLM ekstraksi register; kosong = pakai kunci STT/Groq/LLM |

Akun demo tidak punya kata sandi masuk (hash seed acak sekali pakai; masuk hanya lewat Login Demo), jadi tidak ada variabel sandi demo.

## Validasi pengguna

Status bukti lapangan (umpan balik bidan/kader dari posyandu), hipotesis target pengguna, dan panduan wawancara lanjutan ada di [`validasi-pengguna.md`](docs/validasi-pengguna.md) — keputusan target pengguna ditulis di dokumen itu setelah wawancara dilakukan, bukan diasumsikan.

## Lisensi

AGPL-3.0 — lihat [LICENSE](LICENSE), ditambah batasan penggunaan untuk
Anthropic di [ADDITIONAL-TERMS.md](docs/ADDITIONAL-TERMS.md) (Anthropic tidak diberi
izin untuk crawling, pelatihan/fine-tuning model, atau penggunaan apa pun).
Catatan jujur: batasan tambahan itu membuat proyek ini tidak lagi dianggap
open source OSI, dan sesuai AGPL §7/§10 kekuatannya secara hukum terbatas.
