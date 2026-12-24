# SigapBalita

SigapBalita adalah agent tindak lanjut Posyandu: data register diubah menjadi rencana kunjungan rumah terprioritas, bidan menyetujui, menolak, atau mengedit sebelum kader bergerak, lalu hasil kunjungan kembali menjadi data. Bukan dashboard umum, bukan chatbot ibu, bukan alat diagnosis atau prediksi stunting, dan bukan aplikasi mobile baru.

Diperbarui 24 Desember 2026. Sumber kebenaran konsep, arsitektur, dan timeline ada di [`docs/README.md`](docs/README.md).

## Status saat ini

- Agen memakai 7 tool read-only (`get_register_overview`, `compute_skdn`, `scan_missing_services`, `get_child_history`, `get_coverage_by_rt`, `get_kader_workload`, `draft_household_brief`), human-in-the-loop di server dengan status `PENDING_MIDWIFE_APPROVAL`, guardrail `child_alias` tanpa nama, NIK, atau nomor ibu ke model, angka kanonis dari server, serta fallback deterministik tanpa LLM.
- Scope lock Tech League GDGoC IPB sedang dikerjakan, belum selesai: tool aksi `propose_home_visit_queue` dan `draft_reminder_message` dengan edit/tolak/setujui bidan, UI rencana agent, chip bukti, indikator mode LLM, inovasi A (antrean sadar kapasitas kader per RT dengan daftar tunggu), B (triage sadar ketidakpastian), dan D (ringkasan efisiensi berlabel estimasi simulasi). Rincian di [`docs/konsep-dan-scope.md`](docs/konsep-dan-scope.md).
- WhatsApp masih outbox simulasi, belum ada pesan yang terkirim nyata.
- Data demo seluruhnya sintetis (48 anak di `sample-data/`). Belum ada validasi lapangan atau dampak terukur yang diklaim.
- Branch ini berbasis PR #22 perbaikan audit Linear dengan 309 tes lulus. Timeline, freeze, dan pelacakan Linear/GitHub ada di [`docs/roadmap.md`](docs/roadmap.md).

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
bun test            # unit test
bunx tsc --noEmit   # typecheck penuh client + server
bun run check       # lint + format + typecheck + casing + build web + test
```

## Dokumentasi

| Dokumen | Isi |
| --- | --- |
| [`docs/README.md`](docs/README.md) | Indeks dokumen hidup dan arsip, serta penunjuk sumber kebenaran |
| [`docs/konsep-dan-scope.md`](docs/konsep-dan-scope.md) | Masalah, pengguna, konsep agent, scope lock, yang sengaja tidak dibawa, batasan jujur |
| [`docs/arsitektur.md`](docs/arsitektur.md) | Fondasi teknis, alur data, tool agent, guardrail dan privasi, fallback deterministik, keamanan |
| [`docs/roadmap.md`](docs/roadmap.md) | Timeline per fase, aturan freeze, pelacakan Linear dan GitHub, roadmap pasca lomba |
| [`docs/panduan-pengembangan.md`](docs/panduan-pengembangan.md) | Aturan kode, cara kerja lane dan review, perintah cek |
| [`SECURITY.md`](SECURITY.md) | Pelaporan kerentanan dan praktik operator |
| [`ADDITIONAL-TERMS.md`](ADDITIONAL-TERMS.md) | Syarat tambahan lisensi AGPL-3.0 |

Lisensi: AGPL-3.0 (`LICENSE`) dengan syarat tambahan di [`ADDITIONAL-TERMS.md`](ADDITIONAL-TERMS.md).
