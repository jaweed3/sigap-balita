# Konsep dan Scope SigapBalita

Sumber kebenaran untuk konsep produk dan batas scope. Diperbarui 24 Desember 2026.

## Masalah

Data pencatatan balita sudah ada di register Posyandu, e-PPGBM, dan ASIK, tetapi tidak otomatis menjadi daftar kerja kunjungan rumah. Angka agregat SKDN (S, K, D, N) menunjukkan cakupan di level posyandu tanpa menyebut anak mana yang absen timbang, beratnya tidak naik, atau imunisasinya tertinggal, dan rumah mana yang perlu dikunjungi. Pedoman Integrasi Layanan Primer mewajibkan kader menindaklanjuti layanan terlewat lewat kunjungan rumah, tetapi penyusunan daftar masih manual dan bergantung pada ingatan. Ringkasan dari `docs/arsip/fondasi-posyandu.md` (fondasi konsep Posyandu, 11 Desember 2026) dan `docs/arsip/validasi-pengguna.md` (keputusan target pengguna).

## Pengguna

| Peran | Kebutuhan dalam satu siklus | Batas |
| --- | --- | --- |
| Bidan penanggung jawab Posyandu | Mengimpor register, memeriksa hasil pindai, menyetujui, menolak, atau mengedit rencana kunjungan dan kandidat rujukan, mengevaluasi hasil | Pemegang keputusan klinis dan otorisasi antrean |
| Kader Posyandu | Menerima tugas per RT, membuka brief rumah tangga, melakukan kunjungan dengan panduan SAJI, mencatat hasil dalam tiga ketukan, bekerja saat sinyal hilang | Tidak menilai klinis, tidak memutuskan rujukan, tidak mengirim pesan bebas |
| Ibu atau wali | Menerima pengingat dan pilihan jadwal dari kader/posyandu, memberi balasan singkat | Tidak ada aplikasi dan tidak ada login baru |

## Konsep agent dan human-in-the-loop

SigapBalita adalah agent tindak lanjut Posyandu, bukan dashboard umum. Alurnya satu siklus tertutup:

1. Bidan mengimpor data register (CSV mengikuti format register Posyandu/e-PPGBM/ASIK atau tiga file terpisah).
2. Agen memindai layanan terlewat per anak dan menghitung SKDN. Setiap tanda disertai alasan yang bisa dibaca bidan, dan angka kanonis dihitung server.
3. Agen mengusulkan rencana kunjungan terprioritas. Rencana berhenti di server pada status `PENDING_MIDWIFE_APPROVAL`.
4. Bidan menyetujui, menolak, atau mengedit sebelum kader bergerak. Keputusan rujukan dipisahkan dari tugas kunjungan.
5. Kader mengerjakan tugas dan mencatat hasil kunjungan. Tanda bahaya dieskalasi ke bidan hari itu juga.
6. Hasil kunjungan kembali menjadi data untuk evaluasi bidan dan penutupan siklus, lalu diekspor untuk dicatat ulang ke sistem sumber.

Agen berperan sebagai pekerja back-office yang menyiapkan daftar, konteks per rumah tangga, dan draf. Agen tidak menyetujui antreannya sendiri, tidak mendiagnosis, tidak menentukan rujukan, dan tidak mengirim pesan ke warga tanpa gerbang bidan. Guardrail ditegakkan di server, bukan di prompt atau tampilan (rincian di `docs/arsitektur.md`). Pola siklus dan peran Posyandu diringkas dari `docs/arsip/fondasi-posyandu.md`, `docs/arsip/feature-map.md`, dan `docs/arsip/rencana-role-kader.md`.

## Yang sudah ada saat ini

- Tujuh tool agent read-only: `get_register_overview`, `compute_skdn`, `scan_missing_services`, `get_child_history`, `get_coverage_by_rt`, `get_kader_workload`, `draft_household_brief`.
- Dua tool aksi: `propose_home_visit_queue` (UNIDA-529) dan `draft_reminder_message` (UNIDA-530), keduanya tervalidasi server dan tetap menunggu keputusan bidan.
- Review draf pengingat bidan lewat endpoint lihat, edit teks dan prioritas, tolak, dan setujui (`/api/tasks/:id/reminder-draft`).
- Triage sadar ketidakpastian (UNIDA-533): jalur kunjungan dan jalur verifikasi data dipisahkan, ringkasan dua jalur tersedia di `/api/summary.scan_triage`.
- Antrean sadar kapasitas kader (UNIDA-532): antrean aktif terurut risiko dibatasi kapasitas per kader, sisanya masuk daftar tunggu `WAITLISTED_NO_TASK` tanpa tugas aktif, dengan alasan urutan bahasa bidan dan kontrak `CapacityQueue` di `/api/summary.capacity_queue`. Perhitungan kapasitas di server identik antara fallback dan LLM, dan alias jalur verifikasi ditolak. Batas: persistensi `visit_tasks` masih membuat seluruh flag kanonis berstatus `PENDING_MIDWIFE_APPROVAL`, sedangkan persetujuan bidan dibatasi `active_queue`.
- Human-in-the-loop di server dengan status `PENDING_MIDWIFE_APPROVAL` dan audit setiap pemanggilan tool.
- Guardrail `child_alias`: model hanya menerima kode register, tanpa nama anak, NIK, atau nomor ibu.
- Angka kanonis dari server; hasil tool tidak disaring atau dikarang ulang oleh model.
- Fallback deterministik tanpa LLM, dengan pipeline dan angka yang sama.
- Ringkasan efisiensi transparan (UNIDA-534): kontrak `EfficiencySummary` di `/api/summary.efficiency_summary` membandingkan antrean aktif sadar kapasitas dengan kunjungan menyeluruh ke semua balita aktif terdaftar pada periode, memakai asumsi 30 menit per kunjungan yang dapat diatur lewat parameter domain, definisi kunjungan menyeluruh, dan label estimasi simulasi dari data sintetis. Dihitung server identik pada fallback dan LLM, tanpa PII baru, dan belum punya tampilan UI atau dampak lapangan terukur.
- Branch integrasi berbasis PR #22 (audit Linear), UNIDA-529, UNIDA-530, UNIDA-532, UNIDA-533, UNIDA-534, dan ADR 0001 dengan 353 tes lulus.

## Scope lock Tech League GDGoC IPB (sisa pekerjaan)

Sudah terintegrasi di server: P0 tool aksi `propose_home_visit_queue` dan `draft_reminder_message` beserta review bidan, inovasi A antrean sadar kapasitas kader dengan daftar tunggu pada kontrak `CapacityQueue`, serta inovasi B triage sadar ketidakpastian pada jalur server.

Yang berikut belum selesai dan tidak boleh diklaim sebagai fitur jadi:

- **P0 UI:** halaman bidan untuk daftar verifikasi data dan review draf pengingat, chip bukti, serta indikator mode LLM yang baru (saat ini baru ada baris mode pada jejak agen).
- **Inovasi A (sisa UI dan alur approval):** kontrak antrean aktif dan daftar tunggu sudah dihitung server, tetapi UI bidan untuk daftar tunggu, pembukaan kapasitas, dan pembatasan persetujuan ke `active_queue` belum dibuat. Persistensi `visit_tasks` masih mencatat seluruh flag kanonis sebagai `PENDING_MIDWIFE_APPROVAL`.
- **Inovasi D (sisa UI):** kontrak ringkasan efisiensi transparan berlabel estimasi simulasi sudah dihitung server, tetapi tampilan UI bidan belum dibuat; tidak ada klaim dampak terukur di lapangan.

## Yang sengaja tidak dibawa

- Dashboard umum, chatbot ibu, alat diagnosis, atau prediksi stunting. Status gizi tetap berasal dari sumber dan diverifikasi bidan.
- Aplikasi mobile baru atau aplikasi orang tua terpisah. Ibu berinteraksi lewat pesan dari nomor yang dikenal, tanpa login.
- Integrasi API ASIK/SatuSehat dan WhatsApp Business API resmi. Keduanya masuk roadmap pasca lomba di `docs/roadmap.md`.
- Klasifikasi gizi baru, OCR tulisan tangan sebagai jalur utama, dan pesan keluar otonom tanpa persetujuan bidan.

## Batasan jujur

- WhatsApp masih berupa outbox simulasi, belum ada pesan yang terkirim nyata. Semua dokumentasi menyebutnya sebagai simulasi.
- Data demo di `sample-data/` sintetis (48 anak), dibuat mengikuti format publik, bukan data pasien asli.
- Belum ada validasi lapangan dengan bidan/kader menggunakan data sendiri, dan belum ada dampak terukur yang diklaim.
- Tool aksi, review draf, triage dua jalur, kontrak antrean sadar kapasitas, dan kontrak ringkasan efisiensi simulasi sudah ada di server, tetapi UI bidan untuk review/verifikasi, daftar tunggu inovasi A, dan tampilan inovasi D masih belum selesai; persistensi tugas belum membatasi flag `PENDING_MIDWIFE_APPROVAL` ke antrean aktif. Rincian status ada di `docs/roadmap.md` dan fondasi teknis di `docs/arsitektur.md`.
