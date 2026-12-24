# Roadmap dan Timeline Lomba

Sumber kebenaran untuk timeline dan pelacakan kerja. Diperbarui 24 Desember 2026.

## Fase menuju deadline

| Tanggal / fase | Hasil yang ditargetkan | Pelacakan |
| --- | --- | --- |
| Kondisi saat ini (24 Desember 2026) | Fondasi berbasis PR #22 (audit Linear) dengan 309 tes lulus; tujuh tool agent read-only, HITL `PENDING_MIDWIFE_APPROVAL`, angka kanonis server, fallback deterministik. Scope lock P0 sedang dikerjakan, belum selesai. | Linear UNIDA-528 induk, UNIDA-529 sampai 535 rincian; GitHub issue #23 sampai 30 |
| Feature freeze, 29 Desember 2026 | Penutupan fitur P0: tool aksi `propose_home_visit_queue` dan `draft_reminder_message` dengan edit/tolak/setujui bidan; UI rencana agent, chip bukti, indikator mode LLM; inovasi A antrean sadar kapasitas kader per RT dengan daftar tunggu; inovasi B triage sadar ketidakpastian; inovasi D ringkasan efisiensi berlabel estimasi simulasi. | Milestone `freeze`; Linear UNIDA-528 sampai 535, GitHub issue #23 sampai 30 |
| Video demo, 2-3 Januari 2027 | Rekaman demo alur yang sudah membeku, dengan status jujur WhatsApp outbox simulasi dan data demo sintetis. | Milestone `freeze` |
| Target submit, 5 Januari 2027 | Pengumpulan karya lebih awal dari batas, setelah verifikasi dokumen dan tautan. | Milestone `submit` |
| Deadline karya, 6 Januari 2027 pukul 23.59 WIB | Batas akhir pengumpulan karya. | Milestone `submit` |
| App demo aktif sampai 19 Januari 2027 | Aplikasi demo tetap dapat diakses selama periode demo. | |
| Final online, 17 Januari 2027 (bila lolos) | Presentasi final online bila lolos seleksi. | |

## Progres scope lock

- UNIDA-529 `propose_home_visit_queue` selesai di branch `feat/tech-league-529-propose-queue` dan lulus 317 tes di branch itu, menunggu merge. Di branch dokumen ini tool itu belum ada, jadi status di atas tetap menyebut tujuh tool read-only.
- UNIDA-530 `draft_reminder_message` dengan edit, tolak, dan setujui bidan sedang dikerjakan di branch turunannya.
- UNIDA-531 sampai 535 belum dikerjakan.

## Aturan freeze

- Sejak 29 Desember 2026 tidak ada penambahan fitur baru. Yang diizinkan adalah perbaikan blocking, kejujuran teks dan dokumentasi, serta perbaikan keamanan yang diperlukan.
- Sebelum penjurian, workspace demo di-reset ke seed sintetis dan dicek menampilkan 48 anak; jangan mengimpor data uji ke workspace demo sesudahnya.
- Gerbang sebelum submit: `bun run check` lulus penuh dan cek tautan dokumentasi bersih. Perintahnya ada di `docs/panduan-pengembangan.md`.
- Semua klaim di dokumentasi dan demo harus sesuai kode: WhatsApp tetap outbox simulasi, data sintetis, belum ada validasi lapangan atau dampak terukur.

## Pasca lomba (roadmap, bukan scope sekarang)

- Integrasi API ASIK/SatuSehat menggantikan impor dan ekspor file, lewat adapter sumber data tanpa mengubah domain services.
- WhatsApp Business API resmi menggantikan outbox simulasi, lewat adapter notifier yang sama.

Keduanya tidak dikerjakan dalam scope lock sekarang dan tidak boleh ditulis sebagai fitur yang sudah ada. Konsep dan batas scope saat ini ada di `docs/konsep-dan-scope.md`, fondasi teknis di `docs/arsitektur.md`.
