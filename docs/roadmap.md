# Roadmap dan Timeline Lomba

Sumber kebenaran untuk timeline dan pelacakan kerja. Diperbarui 24 Desember 2026.

## Fase menuju deadline

| Tanggal / fase | Hasil yang ditargetkan | Pelacakan |
| --- | --- | --- |
| Kondisi saat ini (24 Desember 2026) | Integrasi PR #22 (audit Linear), UNIDA-529 sampai UNIDA-534, UNIDA-531 (UI alur agen bidan), dan ADR 0001 dengan 363 tes lulus; sembilan tool agent, HITL `PENDING_MIDWIFE_APPROVAL`, triage dua jalur, antrean sadar kapasitas dan daftar tunggu, review draf pengingat, dan ringkasan efisiensi simulasi sudah tampil di UI bidan. Angka kanonis dari server, fallback deterministik, WhatsApp outbox simulasi. Sisa scope lock: UNIDA-535 dan batas persistensi tugas. | Linear UNIDA-528 induk, UNIDA-529 sampai 535 rincian; GitHub issue #23 sampai 30 |
| Feature freeze, 29 Desember 2026 | Penutupan fitur P0: tool aksi `propose_home_visit_queue` dan `draft_reminder_message` dengan edit/tolak/setujui bidan; UI rencana agent, chip bukti, indikator mode LLM; inovasi A antrean sadar kapasitas kader per RT dengan daftar tunggu; inovasi B triage sadar ketidakpastian; inovasi D ringkasan efisiensi berlabel estimasi simulasi. | Milestone `freeze`; Linear UNIDA-528 sampai 535, GitHub issue #23 sampai 30 |
| Video demo, 2-3 Januari 2027 | Rekaman demo alur yang sudah membeku, dengan status jujur WhatsApp outbox simulasi dan data demo sintetis. | Milestone `freeze` |
| Target submit, 5 Januari 2027 | Pengumpulan karya lebih awal dari batas, setelah verifikasi dokumen dan tautan. | Milestone `submit` |
| Deadline karya, 6 Januari 2027 pukul 23.59 WIB | Batas akhir pengumpulan karya. | Milestone `submit` |
| App demo aktif sampai 19 Januari 2027 | Aplikasi demo tetap dapat diakses selama periode demo. | |
| Final online, 17 Januari 2027 (bila lolos) | Presentasi final online bila lolos seleksi. | |

## Progres scope lock

- UNIDA-529 `propose_home_visit_queue` sudah terintegrasi di `feat/refactor-integrasi-stack` lewat merge sungguhan, dengan tes validasi dan scenario DB temp.
- UNIDA-530 `draft_reminder_message` beserta endpoint lihat, edit, tolak, dan setujui bidan sudah terintegrasi; bidan meninjau, mengubah teks dan prioritas, menolak dengan alasan, atau menyetujui draf di halaman Pindaian Agen lewat endpoint yang ada.
- UNIDA-532 antrean sadar kapasitas kader sudah terintegrasi di server dengan `active_queue`, daftar tunggu `WAITLISTED_NO_TASK`, alasan urutan bahasa bidan, fallback yang sama dengan LLM, penolakan alias verifikasi, dan kontrak `CapacityQueue` di `/api/summary.capacity_queue`. UI menampilkan antrean aktif dan daftar tunggu terpisah, pengelompokan RT, kapasitas beserta asumsinya, chip bukti per anak, dan tombol persetujuan hanya pada antrean aktif. Batas: persistensi `visit_tasks` masih membuat seluruh flag kanonis berstatus `PENDING_MIDWIFE_APPROVAL`, dan pembukaan kapasitas dari UI belum tersedia.
- UNIDA-533 triage verifikasi data terpisah dari antrean kunjungan sudah terintegrasi di server dan `/api/summary.scan_triage`; UI menampilkan daftar verifikasi dengan alasan spesifik per anak tanpa tombol kunjungan.
- UNIDA-534 ringkasan efisiensi transparan sudah terintegrasi di server lewat `/api/summary.efficiency_summary` dan tampil di UI dengan angka terarah vs menyeluruh, estimasi jam, asumsi 30 menit per kunjungan, dan label simulasi persis dari kontrak. Identik antara fallback dan LLM; belum ada dampak terukur di lapangan.
- UNIDA-531 UI alur agen bidan sudah dikerjakan: rencana template jujur terhubung ke jejak tool dengan argumen tersaring, indikator mode LLM atau aturan tetap, chip bukti, antrean dan daftar tunggu, verifikasi data, tinjauan draf pengingat, serta ringkasan efisiensi berlabel simulasi. Rencana adalah dekomposisi alur sistem, bukan reasoning model.
- UNIDA-535 belum dikerjakan.

## Aturan freeze

- Sejak 29 Desember 2026 tidak ada penambahan fitur baru. Yang diizinkan adalah perbaikan blocking, kejujuran teks dan dokumentasi, serta perbaikan keamanan yang diperlukan.
- Sebelum penjurian, workspace demo di-reset ke seed sintetis dan dicek menampilkan 48 anak; jangan mengimpor data uji ke workspace demo sesudahnya.
- Gerbang sebelum submit: `bun run check` lulus penuh dan cek tautan dokumentasi bersih. Perintahnya ada di `docs/panduan-pengembangan.md`.
- Semua klaim di dokumentasi dan demo harus sesuai kode: WhatsApp tetap outbox simulasi, data sintetis, belum ada validasi lapangan atau dampak terukur.

## Pasca lomba (roadmap, bukan scope sekarang)

- Integrasi API ASIK/SatuSehat menggantikan impor dan ekspor file, lewat adapter sumber data tanpa mengubah domain services.
- WhatsApp Business API resmi menggantikan outbox simulasi, lewat adapter notifier yang sama.

Keduanya tidak dikerjakan dalam scope lock sekarang dan tidak boleh ditulis sebagai fitur yang sudah ada. Konsep dan batas scope saat ini ada di `docs/konsep-dan-scope.md`, fondasi teknis di `docs/arsitektur.md`.
