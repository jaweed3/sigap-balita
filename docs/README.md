# Indeks Dokumentasi SigapBalita

Diperbarui 24 Desember 2026.

## Sumber kebenaran

| Topik | Dokumen |
| --- | --- |
| Konsep, pengguna, scope lock, yang sengaja tidak dibawa, batasan jujur | [`docs/konsep-dan-scope.md`](konsep-dan-scope.md) |
| Fondasi teknis, alur data, sembilan tool agent, guardrail, fallback deterministik | [`docs/arsitektur.md`](arsitektur.md) |
| Timeline per fase, aturan freeze, pelacakan Linear dan GitHub, pasca lomba | [`docs/roadmap.md`](roadmap.md) |
| Cara kerja kode, lane, review, dan perintah cek | [`docs/panduan-pengembangan.md`](panduan-pengembangan.md) |

## Dokumen hidup

| Dokumen | Penjelasan singkat dan status |
| --- | --- |
| [`README.md`](../README.md) | Pintu masuk repo: konsep satu paragraf, status jujur saat ini, cara menjalankan lokal, tautan ke dokumentasi |
| [`AGENTS.md`](../AGENTS.md) | Standar kerja umum di root yang ringkas dan menunjuk ke panduan pengembangan |
| [`CONTRIBUTING.md`](../CONTRIBUTING.md) | Penunjuk singkat untuk kontribusi dan lisensi |
| [`SECURITY.md`](../SECURITY.md) | Kebijakan pelaporan kerentanan, ruang lingkup, dan praktik operator |
| [`ADDITIONAL-TERMS.md`](ADDITIONAL-TERMS.md) | Syarat tambahan lisensi AGPL-3.0 berupa pengecualian untuk Anthropic |
| [`docs/README.md`](README.md) | Indeks dokumen hidup dan arsip beserta sumber kebenaran |
| [`docs/konsep-dan-scope.md`](konsep-dan-scope.md) | Sumber kebenaran konsep dan scope lock Tech League GDGoC IPB |
| [`docs/arsitektur.md`](arsitektur.md) | Sumber kebenaran arsitektur, tool agent, guardrail, dan privasi |
| [`docs/roadmap.md`](roadmap.md) | Sumber kebenaran timeline, milestone freeze dan submit, roadmap pasca lomba |
| [`docs/panduan-pengembangan.md`](panduan-pengembangan.md) | Aturan kode, anti-pattern, cara kerja lane, review, dan perintah cek |
| [`docs/adr/0001-struktur-feature-modul.md`](adr/0001-struktur-feature-modul.md) | Keputusan struktur feature-based client, vertical slice server, dan guardrails boundary |
| [`docs/mode-luring-lapangan.md`](mode-luring-lapangan.md) | Perilaku dan batas mode luring kader pada build produksi; belum ada uji lapangan |
| [`docs/enkripsi-snapshot-offline.md`](enkripsi-snapshot-offline.md) | Evaluasi dan desain enkripsi snapshot offline (UNIDA-513); belum diimplementasikan dan di luar scope sekarang |
| [`docs/ops-runbook.md`](ops-runbook.md) | Catatan operasional deploy, backup, dan monitoring dari kondisi 15 Desember 2026; verifikasi ulang pada host sebelum dipakai |
| [`sample-data/README.md`](../sample-data/README.md) | Penjelasan data demo sintetis (48 anak), pemetaan format resmi, dan kasus yang ditanam |
| [`api-collection/README.md`](../api-collection/README.md) | Cara memakai koleksi Bruno untuk endpoint API dengan akun demo tanpa kata sandi |

## Arsip (`docs/arsip/`)

**Catatan arsip:** seluruh dokumen di bawah ini historis, bisa stale, dan **bukan
sumber kebenaran** untuk scope, status fitur, angka, atau klaim saat ini. Isinya
dipertahankan apa adanya sebagai catatan riset dan keputusan masa lalu; bila ada
bagian yang masih menjadi fondasi konsep atau teknis, ringkasannya sudah masuk ke
`docs/konsep-dan-scope.md`, `docs/arsitektur.md`, atau
`docs/panduan-pengembangan.md` dengan sebutan sumber arsipnya.

| Dokumen | Penjelasan singkat |
| --- | --- |
| [`docs/arsip/fondasi-posyandu.md`](arsip/fondasi-posyandu.md) | Fondasi masalah Posyandu, bukti publik, dan cetak biru awal (11 Desember 2026); berisi rencana deployment lama yang tidak sesuai kondisi repo saat ini |
| [`docs/arsip/feature-map.md`](arsip/feature-map.md) | Peta fitur, endpoint, invariant, dan katalog journey untuk testing agent |
| [`docs/arsip/validasi-pengguna.md`](arsip/validasi-pengguna.md) | Umpan balik awal satu narasumber, hipotesis pengguna, dan keputusan target pengguna Posyandu |
| [`docs/arsip/verifikasi-regulasi-kompetitor.md`](arsip/verifikasi-regulasi-kompetitor.md) | Verifikasi regulasi dan kompetitor untuk ide apotek/APJ yang sudah ditinggalkan |
| [`docs/arsip/panduan-wawancara-klinik-kampus.md`](arsip/panduan-wawancara-klinik-kampus.md) | Panduan wawancara instalasi farmasi klinik kampus untuk ide apotek/APJ |
| [`docs/arsip/rencana-role-kader.md`](arsip/rencana-role-kader.md) | Rencana dan audit implementasi peran kader beserta keputusan yang sudah diambil |
| [`docs/arsip/design/README.md`](arsip/design/README.md) | Catatan remake UI FigCraft, perubahan komponen, dan hasil audit desain |
| [`docs/arsip/design/research-layout-pindaian-agen.md`](arsip/design/research-layout-pindaian-agen.md) | Riset layout halaman Pindaian Agen berbasis Apple HIG, NNGroup, Google PAIR, dan Microsoft HAX |
| [`docs/arsip/uji-pengguna/README.md`](arsip/uji-pengguna/README.md) | Ringkasan uji pengguna 12 Desember 2026, metode, dan indeks screenshot |
| [`docs/arsip/uji-pengguna/bidan.md`](arsip/uji-pengguna/bidan.md) | Catatan persona bidan dan 14 temuan alur pada uji 12 Desember 2026 |
| [`docs/arsip/uji-pengguna/kader.md`](arsip/uji-pengguna/kader.md) | Catatan persona kader, putaran 1 dan putaran 2, termasuk temuan offline saat itu |
| [`docs/arsip/uji-pengguna/perbaikan.md`](arsip/uji-pengguna/perbaikan.md) | Daftar issue UJI-01 sampai UJI-22 dengan bukti, akar masalah, dan usulan |
| [`docs/arsip/onboarding-voice-script.md`](arsip/onboarding-voice-script.md) | Naskah suara Melati untuk onboarding bidan dan kader beserta peta file audio |
| [`docs/arsip/celah-patch-pr-21.md`](arsip/celah-patch-pr-21.md) | Daftar celah review PR #21 yang sebagian terbuka dan merujuk dokumen submission yang tidak ada di worktree ini |
| [`docs/arsip/hardening-security-2026-12-15.md`](arsip/hardening-security-2026-12-15.md) | Laporan audit hardening 15 Desember 2026, temuan P0 sampai P2, dan keputusan pemilik |
