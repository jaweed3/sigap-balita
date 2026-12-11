# SigapBalita — Co-Pilot Kunjungan Rumah Posyandu

Aplikasi web untuk membantu bidan penanggung jawab Posyandu dan kader mengubah data pencatatan balita yang sudah ada menjadi **daftar kunjungan rumah yang terprioritas, disetujui bidan, dan tertutup loop-nya**.

> Dari angka SKDN menjadi daftar nama.

Proyek ini dibangun untuk cabang **Software Development — Tech League GDGoC IPB 2026** (Agentic Era: Human-AI Collaboration in the Digital Economy).

## Alur dalam satu siklus

1. Bidan mengimpor ekspor data balita (CSV mengikuti format register Posyandu/e-PPGBM/ASIK).
2. Agen memindai layanan yang terlewat per anak: absen penimbangan, berat tidak naik, imunisasi tertinggal — setiap tanda disertai alasannya.
3. Bidan menyetujui/menunda antrean kunjungan (gerbang human-in-the-loop); kandidat rujukan diputuskan terpisah.
4. Kader menerima tugas per RT, membuka brief rumah tangga (checklist SAJI), mencatat hasil kunjungan dalam tiga ketukan.
5. Bidan mengevaluasi hasil, menutup siklus, dan mengekspor hasilnya kembali.

Fitur yang sengaja **tidak** dibangun: aplikasi orang tua terpisah (orang tua cukup menerima pesan WhatsApp simulasi), integrasi API ASIK langsung (impor/ekspor CSV), dan klasifikasi gizi baru (status diambil dari sumber, diverifikasi bidan).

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

Akun demo (setara untuk semua peran): `bidan` · `kader1` · `kader2`, kata sandi **`demo1234`**.

Verifikasi:

```bash
bun test            # unit test aturan pindaian (domain)
bunx tsc --noEmit   # typecheck penuh client + server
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
    interfaces/
      http/          Plugin route Elysia per peran (auth, bidan, kader)
      adapters/      Adapter eksternal (simulasi WhatsApp); LLM menyusul di belakang interface yang sama
      agent.ts       Kontrak AgentOrchestrator (implementasi LLM & deterministik berbagi kontrak)
      notifier.ts    Kontrak pengiriman pesan keluar
    infrastructure/  Koneksi DB (SQLite via bun:sqlite untuk demo), sesi, helper HTTP
    app.ts           Komposisi aplikasi Elysia + serving SPA produksi
    index.ts         Entry point: seed bila DB kosong, lalu listen
  client/
    views/           Login gate ada di App; BidanView & KaderView per peran
    lib/             Helper format presentasi
    api.ts           Eden Treaty client (type-safe end-to-end)
db/schema.sql        DDL PostgreSQL (target produksi) — cermin dari schema.sqlite.sql
sample-data/         Data demo sintetis mengikuti format register/e-PPGBM/ASIK publik
scripts/             Generator data sintetis & seed sekali jalan
```

Keputusan kunci:

- **Inti deterministik, LLM sebagai orkestrator.** Aturan pindaian, skor prioritas, hitung SKDN, dan transisi status adalah kode biasa yang diuji unit. Orkestrator agen menjalankan pipeline yang sama; bila provider LLM tidak tersedia, mode fallback deterministik mengeksekusinya dan jejaknya ditandai di UI (`FALLBACK_COMPLETED`).
- **Tool-calling sesuai use case (bukan chatbot bebas).** Model memilih urutan tool domain read-only sendiri dalam loop tercatat (`src/server/domain/agentTools.ts`): `get_register_overview` → `compute_skdn` + `scan_missing_services` → `get_child_history` (telusuri anak prioritas) → `draft_household_brief` (brief kunjungan SAJI) → `get_coverage_by_rt` / `get_kader_workload` → ringkasan narasi untuk bidan. Guardrail di server: periode run dikunci (argumen periode model di-clamp), flags/SKDN yang disimpan selalu output tool kanonis penuh (bukan saringan/karangan model), model hanya menerima kode register `child_alias` — nama anak/NIK/nomor ibu tidak dikirim dan narasinya disanitasi dari kode alias — tool tak dikenal/anak tak ditemukan dikembalikan sebagai error untuk dicoba lagi, dan berhenti sebelum tool inti memicu pengingat. Tanpa `LLM_API_KEY`, orkestrator deterministik menjalankan tool inti yang sama.
- **Guardrail di server, bukan di prompt.** Dispatch menolak antrean yang belum disetujui bidan; setiap tool call divalidasi dan diaudit (`agent_runs`, `tool_calls`, `audit_logs` append-only).
- **Adapter untuk integrasi masa depan.** Sumber data sekarang CSV/XLSX (nanti API ASIK/SatuSehat); notifikasi sekarang simulasi WhatsApp (nanti WhatsApp Business API). Mengganti keduanya tidak menyentuh domain services.
- **Database demo SQLite embedded** agar clone-and-run tanpa layanan eksternal; skema PostgreSQL di `db/schema.sql` adalah target produksi dengan struktur tabel yang sama.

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
bun add @whiskeysockets/baileys   # sudah tercantum di package.json
cp .env.example .env             # lalu set WHATSAPP_PROVIDER=baileys
bun start                        # pertama kali: scan QR dengan nomor posyandu/kader
```

- Pairing QR dilakukan **sekali** dengan satu nomor khusus posyandu (jangan nomor pribadi bidan). Folder kredensialnya (`BAILEYS_AUTH_DIR`, default `data/baileys-auth/`) sudah di-`.gitignore` — anggap setara password.
- Nomor WA ibu dibaca dari kolom opsional `children.mother_phone` (format kanonik `62…`, diisi dari register/KMS saat impor via kolom `mother_phone`/`mother_phone_synthetic`). Bila nomor kosong atau Baileys/socket bermasalah, adapter **jatuh ke outbox simulasi** dan mencatat alasannya — alur tidak pernah macet diam-diam.
- Balasan masuk ditangkap dari event `messages.upsert` Baileys, diklasifikasikan deterministik (`1`/`2`/kata kunci jadwal/tanda bahaya/bebas — lihat `src/server/domain/parentReply.ts`), lalu dicatat ke `messages.reply_code` tugas terkait. Endpoint `POST /api/whatsapp/inbound` (khusus bidan) adalah jembatan setara untuk demo/uji loop yang sama tanpa socket sungguhan.
- **Risiko jujur:** Baileys adalah WA Web _unofficial_ yang secara teknis melanggar ToS WhatsApp untuk pemakaian massal — pakai nomor khusus terpisah, volume wajar, dan siapkan migrasi ke **WhatsApp Business API** resmi (adapter baru di interface `Notifier` yang sama, services tidak berubah).

## Data demo & privasi

- Seluruh data di `sample-data/` adalah **sintetis** (generator deterministik di `scripts/generate-sample-data.py`), dibuat mengikuti format publik Register Balita Posyandu (Format 2), Kohort Balita, e-PPGBM, ASIK, dan Buku KIA 2024. Tidak ada data pasien asli, tidak ada NIK.
- Aplikasi tidak menghitung ulang klasifikasi gizi: penanda status diambil dari sumber dan selalu diverifikasi bidan.

## Environment

| Variabel        | Default       | Keterangan                                                |
| --------------- | ------------- | --------------------------------------------------------- |
| `PORT`          | `3000`        | Port server                                               |
| `DATABASE_PATH` | `data/app.db` | Lokasi file SQLite demo                                   |
| `LLM_API_KEY`   | —             | Kunci provider LLM OpenAI-compatible; kosong = agen deterministik (fallback) |
| `LLM_BASE_URL`  | `https://api.openai.com/v1` | Base URL gateway LLM (proxy/router OpenAI-compatible boleh) |
| `LLM_MODEL`     | `gpt-4o-mini` | Model yang mendukung tool calling                             |
| `NODE_ENV`      | —             | `production` untuk cookie `Secure` + serving build statis |

## Lisensi

AGPL v3 or newer — lihat [LICENSE](LICENSE).
