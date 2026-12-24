# Roadmap dan Timeline Lomba

Sumber kebenaran untuk timeline dan pelacakan kerja. Diperbarui 24 Desember 2026.

## Fase menuju deadline

| Tanggal / fase | Hasil yang ditargetkan | Pelacakan |
| --- | --- | --- |
| Kondisi saat ini (24 Desember 2026) | Integrasi PR #22 (audit Linear), UNIDA-529, UNIDA-530, UNIDA-532, UNIDA-533, UNIDA-534, dan ADR 0001 dengan 353 tes lulus; sembilan tool agent, HITL `PENDING_MIDWIFE_APPROVAL`, review draf bidan di server, triage dua jalur di server, antrean sadar kapasitas kader di server, kontrak ringkasan efisiensi simulasi di server, angka kanonis, fallback deterministik. Sisa scope lock masih terbuka. | Linear UNIDA-528 induk, UNIDA-529 sampai 535 rincian; GitHub issue #23 sampai 30 |
| Feature freeze, 29 Desember 2026 | Penutupan fitur P0: tool aksi `propose_home_visit_queue` dan `draft_reminder_message` dengan edit/tolak/setujui bidan; UI rencana agent, chip bukti, indikator mode LLM; inovasi A antrean sadar kapasitas kader per RT dengan daftar tunggu; inovasi B triage sadar ketidakpastian; inovasi D ringkasan efisiensi berlabel estimasi simulasi. | Milestone `freeze`; Linear UNIDA-528 sampai 535, GitHub issue #23 sampai 30 |
| Video demo, 2-3 Januari 2027 | Rekaman demo alur yang sudah membeku, dengan status jujur WhatsApp outbox simulasi dan data demo sintetis. | Milestone `freeze` |
| Target submit, 5 Januari 2027 | Pengumpulan karya lebih awal dari batas, setelah verifikasi dokumen dan tautan. | Milestone `submit` |
| Deadline karya, 6 Januari 2027 pukul 23.59 WIB | Batas akhir pengumpulan karya. | Milestone `submit` |
| App demo aktif sampai 19 Januari 2027 | Aplikasi demo tetap dapat diakses selama periode demo. | |
| Final online, 17 Januari 2027 (bila lolos) | Presentasi final online bila lolos seleksi. | |

## Progres scope lock

- UNIDA-529 `propose_home_visit_queue` sudah terintegrasi di `feat/refactor-integrasi-stack` lewat merge sungguhan, dengan tes validasi dan scenario DB temp.
- UNIDA-530 `draft_reminder_message` beserta endpoint lihat, edit, tolak, dan setujui bidan sudah terintegrasi; UI bidan untuk review draf belum dibuat.
- UNIDA-532 antrean sadar kapasitas kader sudah terintegrasi di server dengan `active_queue`, daftar tunggu `WAITLISTED_NO_TASK`, alasan urutan bahasa bidan, fallback yang sama dengan LLM, penolakan alias verifikasi, dan kontrak `CapacityQueue` di `/api/summary.capacity_queue`. Batas: persistensi `visit_tasks` masih seluruh flag `PENDING_MIDWIFE_APPROVAL`, persetujuan bidan dibatasi `active_queue`, dan UI daftar tunggu belum dibuat.
- UNIDA-533 triage verifikasi data terpisah dari antrean kunjungan sudah terintegrasi di server dan `/api/summary.scan_triage`; UI daftar verifikasi belum dibuat.
- UNIDA-534 ringkasan efisiensi transparan sudah terintegrasi di server lewat `/api/summary.efficiency_summary`, dihitung dari `capacity_queue` dan register dengan asumsi 30 menit per kunjungan, definisi kunjungan menyeluruh, dan label estimasi simulasi. Identik antara fallback dan LLM, tanpa tampilan UI atau dampak terukur di lapangan.
- UNIDA-531 dan UNIDA-535 belum dikerjakan.

## Aturan freeze

- Sejak 29 Desember 2026 tidak ada penambahan fitur baru. Yang diizinkan adalah perbaikan blocking, kejujuran teks dan dokumentasi, serta perbaikan keamanan yang diperlukan.
- Sebelum penjurian, workspace demo di-reset ke seed sintetis dan dicek menampilkan 48 anak; jangan mengimpor data uji ke workspace demo sesudahnya.
- Gerbang sebelum submit: `bun run check` lulus penuh dan cek tautan dokumentasi bersih. Perintahnya ada di `docs/panduan-pengembangan.md`.
- Semua klaim di dokumentasi dan demo harus sesuai kode: WhatsApp tetap outbox simulasi, data sintetis, belum ada validasi lapangan atau dampak terukur.

## Pasca lomba (roadmap, bukan scope sekarang)

- Integrasi API ASIK/SatuSehat menggantikan impor dan ekspor file, lewat adapter sumber data tanpa mengubah domain services.
- WhatsApp Business API resmi menggantikan outbox simulasi, lewat adapter notifier yang sama.

Keduanya tidak dikerjakan dalam scope lock sekarang dan tidak boleh ditulis sebagai fitur yang sudah ada. Konsep dan batas scope saat ini ada di `docs/konsep-dan-scope.md`, fondasi teknis di `docs/arsitektur.md`.
