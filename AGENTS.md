# Standar Kerja SigapBalita

Diperbarui 24 Desember 2026. Panduan lengkap cara kerja kode, lane, review,
dan perintah cek ada di [`docs/panduan-pengembangan.md`](docs/panduan-pengembangan.md).

## Sumber kebenaran dokumentasi

- Konsep dan scope: [`docs/konsep-dan-scope.md`](docs/konsep-dan-scope.md)
- Arsitektur: [`docs/arsitektur.md`](docs/arsitektur.md)
- Timeline dan pelacakan: [`docs/roadmap.md`](docs/roadmap.md)
- Indeks dokumen hidup dan arsip: [`docs/README.md`](docs/README.md)

## Prinsip umum

- Utamakan keterbacaan, pemeliharaan, dan kebenaran; ikuti KISS, DRY, YAGNI, dan SOLID seperlunya.
- Satu fungsi satu tanggung jawab, kecil dan fokus, dengan nama yang menjelaskan intent.
- Pisahkan logika bisnis, tampilan, dan akses data; ikuti struktur dan konvensi yang sudah ada.
- Tangani error yang diharapkan secara eksplisit, validasi input eksternal, dan beri pesan error yang bermakna; jangan menelan exception diam-diam.
- Jangan menulis ulang kode yang bekerja tanpa kebutuhan, jangan menambah abstraksi tanpa manfaat jelas, dan jangan klaim selesai tanpa verifikasi.

## Batas yang berlaku

- Keputusan klinis dan otorisasi antrean ada di bidan; guardrail ditegakkan di server.
- WhatsApp berupa outbox simulasi, belum terkirim nyata; data demo sintetis, belum ada validasi lapangan atau dampak terukur.
- Jalankan `bun run check` sebelum minta review, dan koordinasikan lebih dulu bila menyentuh file yang sedang dikerjakan orang lain.
