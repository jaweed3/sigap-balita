# SigapBalita

SigapBalita adalah agent tindak lanjut Posyandu: data register diubah menjadi rencana kunjungan rumah terprioritas, bidan menyetujui, menolak, atau mengedit sebelum kader bergerak, lalu hasil kunjungan kembali menjadi data. Bukan dashboard umum, bukan chatbot ibu, bukan alat diagnosis atau prediksi stunting, dan bukan aplikasi mobile baru.

Diperbarui 24 Desember 2026. Sumber kebenaran konsep, arsitektur, dan timeline ada di [`docs/README.md`](docs/README.md).

## Status saat ini

- Agen memakai 9 tool: 7 tool read-only (`get_register_overview`, `compute_skdn`, `scan_missing_services`, `get_child_history`, `get_coverage_by_rt`, `get_kader_workload`, `draft_household_brief`) dan 2 tool aksi (`propose_home_visit_queue`, `draft_reminder_message`). Angka kanonis dihitung server, model hanya menerima `child_alias` tanpa nama, NIK, atau nomor ibu, dan fallback deterministik memakai pipeline yang sama dengan LLM.
- Gerbang persetujuan bidan tetap di server (`PENDING_MIDWIFE_APPROVAL`): antrean tidak bergerak sebelum bidan menyetujui. Draf pengingat bisa dilihat, diedit, ditolak, dan disetujui bidan lewat endpoint `/api/tasks/:id/reminder-draft`.
- Triage verifikasi data (UNIDA-533) memisahkan jalur kunjungan dan jalur verifikasi data. Ringkasan dua jalur tersedia di `/api/summary.scan_triage` dan daftar verifikasi tampil di halaman Pindaian Agen tanpa tombol kunjungan.
- Antrean sadar kapasitas kader (UNIDA-532) membatasi antrean aktif terurut risiko kapasitas per kader dan menempatkan sisanya di daftar tunggu `WAITLISTED_NO_TASK` tanpa tugas aktif, dengan alasan urutan bahasa bidan dan kapasitas yang sama antara fallback dan LLM. Kontrak `CapacityQueue` tersedia di `/api/summary.capacity_queue` dan alias jalur verifikasi tetap ditolak. UI menampilkan antrean aktif dan daftar tunggu terpisah, pengelompokan RT, kapasitas dan asumsinya, serta tombol persetujuan hanya untuk antrean aktif. Batas: persistensi `visit_tasks` tetap membuat flag `PENDING_MIDWIFE_APPROVAL` untuk seluruh flag kanonis, dan pembukaan kapasitas dari UI belum tersedia.
- Ringkasan efisiensi transparan (UNIDA-534) membandingkan antrean aktif sadar kapasitas dengan skenario kunjungan menyeluruh ke semua balita aktif terdaftar pada periode, lengkap dengan asumsi 30 menit per kunjungan dan label estimasi simulasi dari data sintetis. Kontrak `EfficiencySummary` tersedia di `/api/summary.efficiency_summary`, dihitung server identik pada fallback dan LLM, tampil di UI bidan berlabel simulasi, dan belum punya dampak lapangan terukur.
- UI bidan satu alur agen (UNIDA-531): rencana template jujur terhubung ke jejak tool tersaring, indikator mode LLM atau aturan tetap, chip bukti per anak, review draf pengingat (lihat, edit, tolak, setujui), antrean dan daftar tunggu, verifikasi data, serta ringkasan efisiensi berlabel simulasi.
- Integrasi ini menggabungkan PR #22 (audit Linear UNIDA-495 sampai 524), UNIDA-529 sampai UNIDA-534, UNIDA-531 (UI alur agen bidan), dan restrukturisasi ADR 0001. Hasil `bun run check`: 363 tes lulus di 73 file, termasuk `check:boundaries` dan `check:dead-code`. Rincian progres dan sisa scope ada di [`docs/roadmap.md`](docs/roadmap.md).
- WhatsApp masih outbox simulasi, belum ada pesan yang terkirim nyata. Data demo seluruhnya sintetis (48 anak di `sample-data/`). Belum ada validasi lapangan atau dampak terukur yang diklaim.

## Menjalankan lokal

Prasyarat: [Bun](https://bun.sh) >= 1.1.

```bash
bun install
bun run seed        # database demo sintetis dari sample-data/
bun run build       # build frontend SolidJS ke dist/client
bun start           # API + frontend di http://localhost:3000
```

Mode pengembangan: `bun run dev` (server :3000) dan `bun run dev:web` (Vite :5173) di terminal terpisah. Masuk lewat tombol **Demo** lalu pilih peran Bidan, Kader Sari, atau Kader Rina tanpa kata sandi. Akun production dibuat sekali lewat `INITIAL_ADMIN_*` atau `bun run create-admin`.

Verifikasi sebelum review:

```bash
bun run check       # lint + format:check + typecheck + casing + boundaries + dead-code + build web + test
```

## Struktur kode

Aturan penempatan file dan import mengikuti [`docs/adr/0001-struktur-feature-modul.md`](docs/adr/0001-struktur-feature-modul.md), [`src/client/README.md`](src/client/README.md), dan [`src/server/README.md`](src/server/README.md).

- `src/client/features/` : SPA SolidJS, satu folder per fitur dengan komponen, hook, dan CSS colocated. `src/client/components/` untuk komponen lintas fitur, `src/client/lib/` untuk utilitas, `src/client/assets/` untuk aset maskot.
- `src/server/modules/` : API Elysia berupa vertical slice per fitur (`routes`/`domain`/`repository`/`service`). `src/server/infrastructure/`, `src/server/adapters/`, dan `src/server/ports/` melayani lintas modul; `app.ts` adalah composition root dan `index.ts` entry point.
- `src/shared/` : tipe dan logika murni lintas client/server.
- `tests/` : unit dan scenario test terpusat, dengan `tests/helpers/` untuk scenario builder.
- `db/schema/` : DDL PostgreSQL target produksi; `src/server/infrastructure/schema/` adalah DDL SQLite aktif untuk demo. Keduanya dialek berbeda, bukan duplikat.

Import antar-area memakai alias `@client/*`, `@server/*`, `@shared/*`. Boundary dan kode mati dijaga otomatis oleh `bun run check` (Biome, dependency-cruiser, knip) dan dijalankan di CI lewat `.github/workflows/check.yml`.

## Dokumentasi

| Dokumen | Isi |
| --- | --- |
| [`docs/README.md`](docs/README.md) | Indeks dokumen hidup dan arsip, serta penunjuk sumber kebenaran |
| [`docs/konsep-dan-scope.md`](docs/konsep-dan-scope.md) | Masalah, pengguna, konsep agent, scope lock, yang sengaja tidak dibawa, batasan jujur |
| [`docs/arsitektur.md`](docs/arsitektur.md) | Fondasi teknis, alur data, tool agent, guardrail dan privasi, fallback deterministik, keamanan |
| [`docs/roadmap.md`](docs/roadmap.md) | Timeline per fase, aturan freeze, pelacakan Linear dan GitHub, roadmap pasca lomba |
| [`docs/panduan-pengembangan.md`](docs/panduan-pengembangan.md) | Aturan kode, cara kerja lane dan review, perintah cek |
| [`docs/adr/0001-struktur-feature-modul.md`](docs/adr/0001-struktur-feature-modul.md) | Keputusan struktur feature-based client dan vertical slice server |
| [`SECURITY.md`](SECURITY.md) | Pelaporan kerentanan dan praktik operator |
| [`ADDITIONAL-TERMS.md`](docs/ADDITIONAL-TERMS.md) | Syarat tambahan lisensi AGPL-3.0 |

Lisensi: AGPL-3.0 (`LICENSE`) dengan syarat tambahan di [`ADDITIONAL-TERMS.md`](docs/ADDITIONAL-TERMS.md).
