# Rencana Implementasi Role Kader

Status: **SELESAI diimplementasikan end-to-end (Fase 0–4)** — menunggu review. Dokumen ini hasil audit kode per 2026-12-11.

Keputusan §6 yang diambil (rekomendasi): catatan wajib untuk `DANGER_SIGN`/`REFUSED`/`MOVED`/`CHILD_SICK`;
kader boleh memulai ulang tugas `RESCHEDULED` sendiri (`ESCALATED` read-only); balasan ibu ditampilkan
sebagai `reply_code` terjemahan (badan pesan tidak ditampilkan); kader kirim WA hanya template dari server;
centang SAJI state lokal; imunisasi & balita baru tetap lewat bidan. Satu deviasi dari rencana awal:
`visit_outcomes.task_id` yang tadinya `UNIQUE` (MVP 1 outcome) dilonggarkan — kunjungan ulang
`RESCHEDULED` perlu outcome kedua. Ada migrasi rebuild tabel di `db.ts` untuk DB existing dan cermin
di `db/schema.sql`.

Tujuan: menaikkan role kader ke tingkat kematangan yang setara bidan, tanpa melanggar
gerbang yang sudah ada — bidan tetap menyetujui antrean sebelum dispatch, kader tidak
memutuskan rujukan, tidak memberi label gizi baru, dan tidak ada pesan keluar tanpa
persetujuan bidan atas template-nya.

---

## 1. Kondisi sekarang (hasil audit)

### Bidan — sudah “advance”

- 7 halaman di `src/client/views/BidanView.tsx`: Perlu Kunjungan, Data Ibu & Balita,
  Vaksinasi, Rujukan, Evaluasi & WA, Jejak Agen, Pengaturan.
- Komponennya sudah terpecah rapi di `src/client/views/bidan/` (`VisitsPage`,
  `EvalPage`, `AgentTracePage`, `SettingsPage`, `VisitDetailModal`,
  `ReferralsSection`, `useBidanData`, `selectors`).
- ~24 handler route di `src/server/interfaces/http/bidan.routes.ts`: summary,
  evaluation, children monitoring (cari/RT/status/paginasi), papan vaksinasi,
  approve/postpone, follow-up WA, dispatch, close cycle, rujukan
  (decide/create/send/resolve), update imunisasi, tambah anak
  (manual + auto-fill WA), register invite/draft/decide, koneksi Baileys
  (status/connect/disconnect/inbound), agent run, demo reset.

### Kader — baru fondasi

- 1 halaman di `src/client/views/KaderView.tsx` (267 baris, semua state inline)
  dengan 2 “menu” yang sebenarnya satu daftar + filter: *Perlu Dikunjungi* dan
  *Sudah Selesai*.
- 3 endpoint di `src/server/interfaces/http/kader.routes.ts`:
  `GET /api/tasks/mine`, `POST /api/tasks/:id/start`, `POST /api/tasks/:id/outcome`
  — plus satu endpoint bersama `POST /api/children/:childId/phone` yang didaftarkan
  di file bidan.
- Yang sudah jalan: daftar tugas + kartu prioritas (`taskContextLine`, chips flag),
  panel detail dengan strip SAJI statis, form outcome 8 kode
  (`src/shared/types.ts`) + catatan, simpan nomor WA ibu, onboarding 5 langkah.
- Data yang diterima kader (`listKaderTasks` di `repositories/cycles.ts`) hanya
  dari **siklus terakhir**, terurut status lalu skor prioritas.

### Lubang nyata yang ditemukan saat audit

1. **Tugas `RESCHEDULED` hilang dari alur kader.** `isDoneStatus()` di
   `views/kader/outcomes.ts` memasukkan `RESCHEDULED` (juga `ESCALATED`) ke tab
   “Selesai”, dan panel detail hanya menampilkan tombol mulai untuk status
   `ASSIGNED`/`IN_PROGRESS`. Padahal balasan ibu “minta jadwal ulang” dan outcome
   kader `HOUSE_EMPTY`/`CHILD_SICK`/`REFUSED` sama-sama menghasilkan status
   `RESCHEDULED` (`workflowService.recordOutcome`, `parentReplyService`) — tugas
   itu tidak pernah bisa dikunjungi ulang dari UI kader.
2. **Idempotency outcome tidak bekerja saat retry.** Backend mendukung dedupe via
   `client_mutation_id`, tapi `KaderView.saveOutcome` membuat UUID baru di setiap
   klik “Simpan”. Gagal jaringan lalu klik lagi = outcome kedua untuk tugas yang
   sama.
3. **Tidak ada jalan kembali setelah simpan outcome.** Setelah sukses, kader
   dilempar ke daftar dan tetap “memegang” tugas yang sudah selesai terpilih —
   tidak otomatis lanjut ke tugas berikutnya.
4. **Kader tidak melihat balasan ibu.** Balasan WA (mau dikunjungi / datang ke
   posyandu / minta jadwal ulang / tanda bahaya) hanya tampil di dashboard bidan
   (`messages.reply_code` via `getSummary`). Kader yang akan berkunjung tidak tahu
   ibu sudah membalas apa.
5. **Tidak ada konteks anak.** Detail kader hanya menampilkan `reason_flags`.
   Riwayat berat dan status imunisasi sudah ada (`measurements`,
   `immunizations`, komponen `WeightChart`/`VaccineChip`/`ChildDetailModal` sudah
   dipakai bidan) tapi tidak terekspos ke kader.
6. **Tidak ada riwayat.** Karena query terkunci ke siklus terakhir, tugas siklus
   lalu (yang sudah `CLOSED` oleh bidan) tidak bisa dilihat kader sama sekali.
7. **Tidak ada pencarian/filter.** Daftar kader tidak bisa dicari nama ibu/anak
   atau difilter per RT — padahal `kader_assignments` (RT per kader) sudah ada di
   skema dan dipakai bidan untuk `kaderRtLoad`.
8. **Tidak ada tes khusus kader.** Semua tes di `tests/` adalah unit domain murni;
   tidak ada tes route/service kader, selector kader, maupun skenario workflow
   kader (mulai → outcome → eskalasi).

---

## 2. Batasan yang tidak boleh dilanggar

Dipertahankan dari arsitektur yang sudah ada (lihat README & `db/schema.sql`):

- Kader **tidak** menyetujui tugasnya sendiri, tidak dispatch, tidak memutuskan
  rujukan, tidak mengubah status imunisasi, tidak menjalankan agen, tidak
  menyentuh pengaturan WhatsApp/posyandu. Semua itu tetap milik bidan.
- Kader hanya boleh membaca/mengubah data miliknya: tugas dengan
  `assigned_kader_id = user.id` dalam `posyandu_id` yang sama. Endpoint kader
  baru wajib menutup celah baca lintas kader/lintas posyandu (samakan pola
  `getTask(taskId, actor.posyandu_id)` + cek kepemilikan yang sudah ada di
  `workflowService`).
- Brief kader memakai penilaian dari backend (`assessMeasurements`,
  `attentionReasons` di `domain/growth.ts`) dan menandainya sebagai data sumber
  yang diverifikasi bidan — kader tidak membuat klasifikasi gizi baru.
- Nomor WA ibu: daftar menampilkan ter-mask (pola `62•••1234` yang sudah ada di
  detail), nomor penuh hanya di detail tugas miliknya sendiri.
- Pesan keluar dari kader (Fase 3): hanya template yang sudah disetujui bidan,
  bukan teks bebas.

---

## 3. Target pengalaman kader

Navigasi kader menjadi 4 halaman (tetap memakai `Sidebar` yang sama):

| Halaman | Isi |
| --- | --- |
| **Hari Ini** | Ringkasan siklus berjalan + daftar tugas yang bisa ditindaklanjuti (cari, filter RT/prioritas/status, kelompok per RT) + panel detail tugas |
| **Wilayah Saya** | Daftar balita di RT tugas kader (read-only): mana yang perlu perhatian, mana yang sudah punya tugas |
| **Riwayat** | Tugas & hasil siklus-siklus sebelumnya, per periode |
| **Pengaturan** | Profil singkat (nama, posyandu, RT/wilayah), tombol Bantuan (onboarding), Keluar |

Halaman “Sudah Selesai” sebagai tab terpisah dihapus — status selesai/eskalasi/
jadwal-ulang menjadi filter di halaman Hari Ini dan Riwayat, bukan tempat tugas
menetap.

---

## 4. Rincian implementasi per fase

Urutannya sengaja dari fondasi → yang paling terasa → yang berisiko (WA/offline)
paling akhir.

### Fase 0 — Fondasi data & struktur (backend ringan, tanpa fitur terlihat)

Tujuan: kader punya kontrak data yang aman dan terarah sebelum UI dipercantik.

Backend:

- [ ] `GET /api/kader/summary` — DTO kader dari siklus terakhir:
  `period_label`, jumlah per status (`ASSIGNED`, `IN_PROGRESS`, `RESCHEDULED`,
  `ESCALATED`, selesai), hitungan per RT, 3 prioritas teratas miliknya, daftar
  `rt_rw` wilayahnya. Implementasi baru di
  `services/summary/kaderSummary.ts` (mengikuti pola pemecahan `summary/` bidan),
  query baru `listKaderAssignmentsByKader(kaderId, posyanduId)` di
  `repositories/users.ts` (yang ada sekarang mengambil semua kader satu posyandu).
- [ ] Perluas `listKaderTasks(kaderId, posyanduId, opts)` di
  `repositories/cycles.ts`: parameter opsional `cycleId`, `q` (nama ibu/anak/RW),
  `rt`, `status`. Tambahkan kolom yang memang sudah ada di skema tapi belum
  diseleksi: `dasawisma`, dan `reply_code`/`reply_at` dari pesan WA ibu terakhir
  untuk tugas itu (`JOIN`/`subquery` ke `messages` penerima `PARENT`),
  plus `outcome_at` dari `visit_outcomes`.
- [ ] `GET /api/kader/tasks/:id/brief` — konteks satu tugas milik kader:
  data anak + 3 penimbangan terakhir terassess (`assessMeasurements`),
  ringkasan imunisasi (`immunizations` + `immunizationCounts`), hasil kunjungan
  sebelumnya untuk anak ini, dan status rujukan bila tugas ini dieskalasi
  (read-only, memakai `enrichReferral` yang sudah ada). Pengecekan kepemilikan
  sama seperti `workflowService.startTask`.
- [ ] `workflowService.startTask`: batasi transisi sah dari `ASSIGNED` dan
  `RESCHEDULED` saja (sekarang status apa pun diterima dan dipaksa
  `IN_PROGRESS`); kembalikan 409 untuk status lain.
- [ ] Tambah tipe bersama di `src/shared/types.ts`: `KaderSummary`,
  `KaderTaskListItem`, `KaderTaskBrief` — gantikan `any[]` yang dipakai
  `KaderView` sekarang.

Frontend:

- [ ] Pecah `KaderView.tsx` mengikuti pola bidan: `views/kader/useKaderData.ts`
  (muat summary + tasks, `act()` bersama), `views/kader/selectors.ts` (filter
  cari/RT/status, kelompok per RT, hitung ringkasan) — fungsi murni agar bisa
  ditest seperti `shared/agentContext.ts`.
- [ ] Perbaiki `saveOutcome`: `client_mutation_id` dibuat **sekali per draf
  outcome** (saat form dibuka) dan dipakai ulang sampai sukses — bukan UUID baru
  per klik.
- [ ] Setelah outcome tersimpan: otomatis pindah ke tugas `todo` berikutnya
  (pola urut yang sama dengan query backend), bukan tetap menampilkan tugas selesai.

Verifikasi: `bun test` untuk selector kader baru; `bunx tsc --noEmit`.

### Fase 1 — Dashboard “Hari Ini” + detail tugas yang berguna (inti advance)

Frontend (`KaderView` menjadi container tipis seperti `BidanView`):

- [ ] Strip ringkasan dari `GET /api/kader/summary`: “X perlu dikunjungi · Y sedang
  berjalan · Z minta jadwal ulang · W eskalasi ke bidan · S selesai” + periode
  siklus. Klik angka = filter daftar sesuai statusnya.
- [ ] Toolbar daftar: pencarian nama ibu/anak, filter chip per RT (dari wilayah
  kader), filter status (Semua / Belum / Berjalan / Jadwal ulang / Selesai /
  Eskalasi). Hasil dikelompokkan per RT, di dalam kelompok urut prioritas —
  ini pengganti “rute per RT” tanpa perlu peta/GPS (skema tidak punya koordinat).
- [ ] Kartu tugas ditambah: badge balasan ibu bila sudah membalas
  (`VISIT_OK`/`POSYANDU_OK`/`RESCHEDULE`/`DANGER_SIGN` diterjemahkan ke bahasa
  manusia, bukan menyalin isi pesan mentah), badge “jadwal ulang” yang jelas
  terpisah dari “selesai”, dasawisma.
- [ ] Panel detail dibagi seksi:
  1. **Kenapa dikunjungi** — konteks prioritas (`taskContextLine`) + daftar flag.
  2. **Riwayat singkat anak** — komponen `WeightChart` dan `VaccineChip` yang
     sudah ada dipakai ulang (data dari endpoint brief Fase 0), dengan label
     “dari pencatatan posyandu — diverifikasi bidan”.
  3. **Komunikasi ibu** — nomor WA ter-mask + form simpan nomor (sudah ada),
     status balasan terakhir ibu + waktunya.
  4. **Panduan SAJI interaktif** — 4 langkah SAJI bisa dicentang (state lokal,
     tidak disimpan ke server di fase ini; strip statis sekarang diganti).
  5. **Form hasil** — form yang ada, dengan:
     - konfirmasi dua langkah untuk `DANGER_SIGN` (pesan eksplisit: laporan
       dieskalasikan ke bidan hari itu juga, kader tidak menilai klinis);
     - catatan **wajib** untuk `DANGER_SIGN`, `REFUSED`, `MOVED`, `CHILD_SICK`
       (validasi client + server di `recordOutcome`/route; keputusan final di
       §6);
     - untuk status `RESCHEDULED`: tombol “Mulai kunjungan” muncul lagi, dan
       mengisi outcome kedua menimpa status tugas (outcome lama tetap tersimpan
       sebagai baris `visit_outcomes` terpisah — riwayat lengkapnya tampil di
       panel detail).
  6. **Status eskalasi** — bila `ESCALATED`, tampilkan read-only stepper rujukan
     (`ReferralStepper` yang sudah ada) supaya kader tahu laporan tanda
     bahayanya sudah sampai mana, tanpa bisa mengubahnya.

Backend pendukung fase ini:

- [ ] `listMessagesByTask(posyanduId, taskId)` di `repositories/messages.ts`
  untuk timeline pesan tugas (terbatas tugas milik kader).
- [ ] (Opsional, menunggu keputusan di §6) catat badan balasan ibu: tabel
  `wa_inbound` sudah menyimpan `body`, tapi hanya bila `messageId` ada. Bila
  badan pesan mau ditampilkan, tambah `listInboundByTask` di
  `repositories/whatsapp.ts` + pastikan jalur demo/inbound tanpa messageId juga
  tercatat. Rekomendasi: cukup tampilkan `reply_code` terjemahan di fase ini.

### Fase 2 — Riwayat & Wilayah Saya (read-only, nilai jaga kesinambungan)

- [ ] **Riwayat:** `GET /api/kader/tasks?scope=history` (atau parameter
  `cycleId`/`scope` pada endpoint Fase 0) — tugas semua siklus milik kader,
  dikelompokkan per `period_label`, menampilkan outcome + catatan tersimpan.
  Halaman memuatnya per periode terpilih. Menghapus kunci “siklus terakhir”
  yang sekarang ada di `listKaderTasks`.
- [ ] **Wilayah Saya:** `GET /api/kader/children` — balita di RT wilayah kader
  (`kader_assignments`), memakai logika `assessMeasurements` +
  `attentionReasons` dari `getChildrenMonitoring` tetapi dibatasi RT miliknya
  dan tanpa aksi edit apa pun (tidak ada update imunisasi/daftar anak;
  satu-satunya aksi tetap simpan nomor WA ibu dari detail tugas).
  Cantumkan badge “sudah ada tugas” / “sedang dirujuk” agar kader tidak
  mengunjungi dobel.
- [ ] Halaman **Pengaturan** minimal: nama pengguna, posyandu, daftar RT
  wilayah, tombol Buka kembali panduan, Keluar. (Koneksi WhatsApp tetap tidak
  terekspos ke kader.)

### Fase 3 — Offline-first & komunikasi dari kader (paling berisiko, terakhir)

Butuh keputusan di §6 sebelum dikerjakan.

- [ ] **Antrian offline:** outcome/start/simpan-nomor yang gagal karena jaringan
  disimpan di `localStorage` (antrian kecil, tanpa dependensi baru) memakai
  `client_mutation_id` yang stabil dari Fase 0; banner “N hasil belum terkirim”
  + tombol “Sinkronkan sekarang”; retry otomatis saat event `online` dan saat
  halaman kembali fokus. Konflik (mis. tugas diubah balasan ibu/bidan selagi
  offline) harus muncul sebagai pesan, bukan gagal diam-diam — respons server
  yang sudah ada (`duplicate`, transisi 409) dipakai apa adanya.
  Mulai tugas dari offline cukup dicatat lokal dan disinkronkan sebagai
  `start` yang idempotent (`started_at` tidak ditimpa bila sudah ada).
- [ ] **Kirim WA ke ibu dari panel kader, template saja:**
  `POST /api/kader/tasks/:id/parent-message` dengan `templateCode` dari daftar
  putih (pengingat kunjungan memakai template `REMINDER_PARENT` posyandu yang
  sama dengan dispatch bidan; tindak lanjut memakai pembangun
  `shared/followUp.ts`). Syarat server: tugas milik kader asker, status
  `ASSIGNED`/`IN_PROGRESS`/`RESCHEDULED`, teks dihasilkan server dari template
  (client tidak mengirim teks bebas), audit `actor_type=KADER`, idempotency key
  per tugas+template (+tanggal untuk pengingat). Follow-up teks hasil review
  bidan tetap hanya lewat endpoint bidan yang sudah ada.
- [ ] **Timeline komunikasi per tugas** di panel detail: pesan keluar (pengingat,
  tindak lanjut) + balasan ibu (`reply_code`/`reply_at`, badan pesan hanya bila
  keputusan §6 mengizinkan) secara kronologis.

### Fase 4 — Polish & onboarding

- [ ] Perbarui `OnboardingFlow` langkah kader (tambah dashboard Hari Ini,
  balasan ibu, jadwal ulang, offline) dan naikkan kunci penyimpanan
  `sigap_onboarded_kader_v3` → `v4` di `KaderView`.
- [ ] Tambahkan gaya kader yang hilang di `styles/kader.css` (strip ringkasan,
  toolbar filter, pengelompokan RT, seksi detail) mengikuti pola `dashboard.css`
  bidan; pastikan tampilan mobile list↔detail yang sudah ada tetap bekerja.
- [ ] Tambahkan “Terakhir diperbarui” + tombol Segarkan manual (memuat ulang
  summary + tasks) — tanpa polling agresif; tidak ada service worker/PWA di
  repo saat ini, jadi notifikasi push **di luar cakupan**.

---

## 5. Tes & verifikasi (berlaku tiap fase)

Yang sudah ada: unit test domain murni di `tests/` (`bun test`), typecheck
(`bunx tsc --noEmit`), build web (`bun run build:web`). Tidak ada harness HTTP
integration di repo — tes baru mengikuti pola yang ada: ekstrak logika murni.

- [ ] `tests/kaderSelectors.test.ts` — filter cari/RT/status, pengelompokan per
  RT, hitungan ringkasan, pemisahan `RESCHEDULED`/`ESCALATED` dari “selesai”.
- [ ] Tes logika ringkasan kader (`kaderSummary` sebagai fungsi murni atas daftar
  tugas/assignments, pola `kaderRtLoad` di `shared/agentContext.ts`).
- [ ] Tes transisi di domain/service bila memungkinkan tanpa DB: guard
  `startTask` per status, larangan catat outcome untuk tugas orang lain
  (jalur service memakai DB SQLite in-memory seperti tes yang ada, bila dibuat;
  bila tidak, verifikasi manual terstruktur di bawah menggantikannya).
- [ ] QA manual terstruktur (akun demo `kader1`/`kader2`, kata sandi `demo1234`):
  bidan approve → dispatch → tugas muncul di kader1 **dan tidak** di kader2;
  balasan ibu via `POST /api/whatsapp/inbound` (demo) terlihat sebagai badge di
  kader; ibu balas jadwal ulang → tugas muncul lagi sebagai bisa dikunjungi;
  outcome tanda bahaya → status eskalasi read-only di kader, kandidat rujukan
  muncul di bidan; outcome offline (server dimatikan/mode pesawat) → antrian
  terkirim sekali saja setelah online (cek tidak ada outcome dobel via halaman
  Evaluasi bidan); riwayat menampilkan siklus `CLOSED` sebelumnya.

---

## 6. Keputusan yang perlu diambil sebelum Fase 1/3 dikerjakan

| Keputusan | Rekomendasi | Dampak bila lain |
| --- | --- | --- |
| Catatan wajib untuk outcome tertentu? | Wajib hanya `DANGER_SIGN`, `REFUSED`, `MOVED`, `CHILD_SICK`; lainnya opsional | Bila semua opsional, kasus sulit ditindaklanjuti bidan; bila semua wajib, kader lapangan terbebani |
| Kader boleh memulai ulang tugas `RESCHEDULED` sendiri, atau bidan re-dispatch per tugas? | Kader memulai langsung dalam siklus yang sama (bidan tidak punya aksi re-dispatch per tugas saat ini); `ESCALATED` tetap read-only | Jalan bidan berarti menambah endpoint + UI bidan baru di luar rencana ini |
| Badan balasan ibu ditampilkan ke kader? | Fase 1 cukup `reply_code` terjemahan + waktu; badan pesan di Fase 3 setelah pencatatan `wa_inbound` dijamin selalu ada | Menampilkan badan pesan sekarang bisa kosong diam-diam pada jalur tanpa `messageId` |
| Kader bisa kirim WA teks bebas ke ibu? | Tidak — hanya template daftar-putih dari server; teks bebas tetap review bidan (alur `sendFollowUp` yang ada) | Teks bebas melanggar guardrail “tidak ada pesan keluar tanpa review bidan” |
| Checkbox SAJI disimpan ke server? | Tidak di Fase 1 (state lokal); simpan bila bidan butuh bukti kunjungan terpandu | Menyimpan butuh keputusan skema (`visit_outcomes` vs kolom baru) |
| Kader bisa melaporkan imunisasi “sudah diberikan” / balita baru? | Tidak di cakupan ini — tetap lewat outcome + verifikasi bidan (pola `pending_register` yang ada adalah pola yang benar bila kelak dibuka) | Membuka sekarang berarti antrean verifikasi & UI bidan baru |
| Peta/rute GPS antar rumah? | Tidak — pengelompokan per RT adalah penggantinya; skema tidak punya koordinat dan tidak ada data alamat presisi | Perlu data + kajian privasi baru |

---

## 7. Yang sengaja **tidak** dibangun untuk kader

Menyontek dashboard bidan mentah-mentah bukan tujuannya. Tetap khusus bidan:
SKDN & jejak agen, menjalankan agen, approve/postpone antrean, keputusan/kirim/
selesai rujukan, edit status imunisasi, tambah anak (manual/WA), koneksi
Baileys, tutup siklus, demo reset. Juga tidak ada leaderboard antar kader
(berisiko permainan metrik & privasi) dan tidak ada chat bebas kader↔bidan di
web (komunikasi tugas tetap lewat owner tugas + WA template).

---

## 8. Urutan pengerjaan yang disarankan (commit-sized)

1. Fase 0 penuh (endpoint summary/brief, perluasan `listKaderTasks`, tipe,
   `useKaderData` + `selectors`, perbaikan mutation id & auto-advance).
2. Fase 1: strip ringkasan + toolbar + grup RT; perbaiki status jadwal-ulang.
3. Fase 1: seksi detail (riwayat anak, balasan ibu, SAJI interaktif, konfirmasi
   tanda bahaya, stepper eskalasi read-only).
4. Fase 2: Riwayat, lalu Wilayah Saya, lalu Pengaturan minimal.
5. Fase 3 hanya setelah keputusan §6 dijawab: antrian offline, lalu WA template
   + timeline.
6. Fase 4: onboarding v4 + polish + QA manual penuh.

Tidak ada perubahan skema database yang dibutuhkan Fase 0–2 (semua tabel yang
dipakai sudah ada: `kader_assignments`, `visit_tasks`, `visit_outcomes`,
`measurements`, `immunizations`, `messages`, `wa_inbound`, `referrals`). Skema
PostgreSQL di `db/schema.sql` harus tetap dicerminkan bila kelak ada kolom baru.
