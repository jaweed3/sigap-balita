# Catatan Perbaikan — Hasil Uji Pengguna 12 Des 2026 (Bidan & Kader)

Dokumen ini adalah daftar issue dari uji end-to-end sebagai bidan dan kader
non-teknis ([`bidan.md`](bidan.md), [`kader.md`](kader.md), metode di
[`README.md`](README.md)). Prioritas versi parent (gabungan keparahan persona +
verifikasi teknis parent). Format tiap issue: **bukti → akar masalah → usulan
perbaikan → cara terima (acceptance)**.

## Ringkasan verdict

| Persona | Alur inti | Putusan |
|---|---|---|
| Bidan (desktop) | Impor → pindai → setujui/tunda → kirim ke kader → WA ibu tercatat → edit profil → catat vaksin → rujukan → template → persist sesudah relogin | **Jalan, tapi belum aman untuk hari kerja**: 2 jalur menghapus kerjaan bidan tanpa peringatan (UJI-01, UJI-02), kirim WA tanpa pratinjau (UJI-05) |
| Kader (HP) | Lihat tugas → brief/SAJI → mulai → catat 4 jenis hasil → Riwayat → persist sesudah relogin | **Online jalan end-to-end (4/4 skenario)**. **Offline rusak** (UJI-03) padahal dijanjikan di tur & README |
| Backend/teknis | `bun test` 185 pass; auth generik & anti-SQLi; endpoint balasan ibu berfungsi; guardrail dispatch menahan isi | 1 lubang role-guard baca (UJI-04); typecheck working tree masih merah di refactor impor (UJI-22) |

Hal yang **sudah enak — pertahankan**: alasan per anak di antrean jelas &
ada skor; setujui/tunda dengan alasan + jalan kembali; tur Melati isinya
(bahasa polos, sekali selesai tidak diulang); panduan SAJI; alur tanda bahaya
kader dua langkah yang menenangkan; pencarian/filter & pesan kosong di
Wilayah; profil anak lengkap + edit nomor WA berhasil; chip vaksin mudah +
vaksin ganda ditolak; template punya pratinjau langsung; log WA terpusat;
riwayat perubahan (audit) terbaca bidan; export CSV hanya alias (privasi);
pesan salah sandi jelas.

---

## P0 — Kehilangan data / klaim inti rusak

### UJI-01. "Pindai ulang" meng-yatimkan siklus lama: persetujuan, tundaan, dan tugas yang sudah ter-dispatch hilang dari tampilan
- **Bukti:** Bidan.md Temuan 1 (Aisyah "Siap Kirim" & Damar "Ditunda" kembali
  "Menunggu 7" sesudah klik *Pindai ulang*, tanpa peringatan). **Parent
  mereproduksi via API di instance teknis:** approve 1 task → dispatch →
  kader1 melihat 1 `ASSIGNED` → `POST /api/agent/run` → siklus baru semua
  `PENDING_MIDWIFE_APPROVAL`; `/api/tasks/mine?scope=latest` kader1 = **0
  tugas** (tugas yang sudah dikirim hilang dari Hari Ini; hanya ada di
  `scope=history`).
- **Akar masalah:** `persistScanRun` (`src/server/services/agentService.ts`)
  selalu membuat `scan_cycle` + task baru; ringkasan bidan dan daftar kader
  memakai siklus terakhir (`latestConfirmedImportRun`/scope latest). Tidak
  ada carry-over keputusan bidan antar-run, tidak ada larangan rescan saat
  siklus aktif punya keputusan/dispatch, tidak ada dialog konfirmasi di UI.
- **Usulan:** pilih satu kebijakan eksplisit, urut aman:
  1. Bila siklus aktif punya task `ASSIGNED`+ (sudah jalan di kader) **atau**
     keputusan bidan: rescan diblokir dengan penjelasan, atau wajib dialog
     konfirmasi yang menyebut akibatnya ("3 tugas sudah terkirim ke kader
     akan hilang dari Hari Ini kader").
  2. Keputusan bidan per anak (`child_alias`) yang masih relevan dibawa ke
     siklus baru sebagai status awal (approve/postpone + alasannya), dengan
     penanda "dibawa dari pindaian sebelumnya".
  3. Task yang sudah `ASSIGNED`/berjalan tidak boleh hilang dari
     `scope=latest` kader hanya karena siklus baru lahir (tampilkan sampai
     selesai/ditutup eksplisit).
- **Acceptance:** approve+dispatch 1 task, lalu pindai ulang → kader tetap
  melihat task tersebut di Hari Ini (atau rescan ditolak dengan pesan
  jelas); approval & tundaan tidak hilang diam-diam (terbawa atau
  dikonfirmasi penghapusannya).

### UJI-02. "Konfirmasi impor" menimpa edit manual bidan (status vaksin) tanpa peringatan
- **Bukti:** Bidan.md Temuan 2 (MR1 Aisyah ditandai bidan "Sudah vaksin"
  → 20/20; sesudah konfirmasi impor file yang sama kembali "Terlewat"
  19/20). Nomor WA editan bertahan karena file tidak punya kolom itu —
  khusus field yang ada di file yang kalah.
- **Akar masalah:** diff impor di `src/server/services/importService.ts`
  (~baris 576-613) membandingkan baris existing vs file; beda →
  `immunizationUpdateDrafts` menimpa `dose_status/date_given/place`.
  Tabel `immunizations` tidak punya penanda asal (`source`, diedit oleh
  siapa/kapan), jadi edit manual bidan tidak bisa dibedakan dari data
  impor lama. UI validasi hanya menonjolkan ringkasan
  diterima/ditolak; baris **UPDATED** (yang akan ditimpa) tidak
  disajikan sebagai daftar konflik.
- **Usulan:**
  1. Tambah provenans edit manual (mis. `edited_by_user_id`, `edited_at`,
     `source: IMPORT|MANUAL`) pada imunisasi/pengukuran/profil anak.
  2. Nilai file **tidak menimpa** nilai manual secara diam-diam: baris
     konflik masuk daftar "Perlu keputusan bidan" di halaman Validasi
     (file bilang X, catatan bidan bilang Y) dengan pilihan per baris
     atau sekaligus; default konservatif = nilai manual menang.
  3. Ringkasan validasi wajib menyebut jumlah baris yang **akan diubah**
     ("899 masuk, 0 ditolak, 12 akan menggantikan catatan bidan") sebelum
     tombol Konfirmasi.
- **Acceptance:** tandai vaksin manual → impor ulang file lama berisi
  status berbeda → konfirmasi → status manual tetap, konflik tampil
  sebagai pilihan eksplisit; tidak ada overwrite senyap di audit log
  (`IMPORT_CONFIRMED` mencatat jumlah konflik yang diputuskan).

### UJI-03. Offline kader tidak berfungsi: mutasi gagal jaringan tidak pernah masuk antrean
- **Bukti:** Kader.md P2-3 (route `/api/**` dimatikan → "Permintaan gagal.
  Coba lagi.", tanpa pesan "tersimpan di HP", tidak tersinkron sesudah
  jaringan hidup, catatan hilang saat reload). **Parent membuktikan
  mekanismenya:** treaty Eden ke port mati →
  `error={status:503,value:{code:"ECONNREFUSED"}}` →
  `unwrap()` di `src/client/api.ts:32-46` melempar
  `new Error("Permintaan gagal. Coba lagi.")` → `isNetworkError()`
  (`kaderOfflineQueue.ts:86-90`) = **false** (bukan `TypeError`, pesan
  tidak cocok regex) → `runQueued` tidak enqueue. Probe Bun dijalankan
  terhadap kode asli (`offline-probe.ts` di arsip uji, hasil:
  `isNetworkError(thrown): false => would be QUEUED: false`).
  Cadangan: `onMount` KaderView juga tidak mem-flush antrean (hanya
  event `online`/visibility/manual), jadi reload sesudah online pun
  tidak menyinkronkan.
- **Akar masalah:** identitas error jaringan hilang di lapis `unwrap`;
  deteksi network-error mengandalkan tipe/pesan error mentah fetch yang
  sudah dibungkus treaty+unwrap.
- **Usulan:**
  1. `unwrap` harus melempar error bertipe khusus untuk gagal jaringan
     (mis. `NetworkError extends TypeError`, atau tautkan `cause` +
     status treaty 0/`value.code`) — `isNetworkError` mengenali tipe itu,
     bukan tebakan regex pesan.
  2. Flush antrean juga saat mount (sesudah `reloadToday`) bila antrean
     tidak kosong.
  3. Tambah test integrasi: server dimatikan di tengah submit outcome →
     antrean berisi item dengan `client_mutation_id` yang sama → server
     hidup → flush → outcome tercatat **satu kali** (dedupe server
     sudah ada, buktikan).
- **Acceptance:** matikan jaringan sungguhan (CDP emulate offline /
  airplane mode browser) → catat hasil → layar: "Tersimpan di HP — akan
  terkirim saat online lagi" + badge antrean; nyalakan jaringan →
  tersinkron tanpa pencet apa pun (atau satu tombol / jelas); reload di
  tengah antrean tidak menghilangkan antrean (localStorage). Test
  `tests/kaderOfflineQueue.test.ts` tetap hijau + test baru lolos.

---

## P1 — Keamanan aksi & kejelasan alur inti

### UJI-04. Sesi kader bisa membaca `/api/summary` dan `/api/evaluation` (data bidan)
- **Bukti (parent probe):** cookie kader1 → `GET /api/summary` 200
  (posyandu, counts antrean, dsb.) dan `GET /api/evaluation` 200.
  Endpoint bidan lain (`/api/settings`, `/api/antigens`,
  `/api/imports/latest`, `/api/whatsapp/status`, dispatch, referral-send,
  approve, demo/reset) benar 403 untuk kader; bidan→kader juga 403.
- **Akar masalah:** dua route GET di `bidan.routes.ts` memanggil
  `requireUser(headers)` tanpa argumen role `"BIDAN"`.
- **Usulan:** samakan semua route bidan memakai `requireUser(headers,
  "BIDAN")`; tambah test role-matrix untuk semua endpoint (401 unauth /
  403 wrong-role / 200 right-role).
- **Acceptance:** probe ulang: kader → kedua endpoint 403; bidan tetap 200.

### UJI-05. Kirim WA sekali klik tanpa pratinjau/konfirmasi; pengingat tanpa tanggal ter-default hari ini
- **Bukti:** Bidan.md Temuan 4 & langkah 17 (klik "Kirim 2 tugas ke
  kader" langsung terkirim, isi WA baru terlihat di Evaluasi; klik
  "Kirim pengingat ke ibu" **tanpa memilih tanggal** dengan pilihan H-2
  langsung terkirim, isi pesan bertanggal hari itu juga:
  "pada Sabtu, 12 Desember 2026").
- **Usulan:** dialog pratinjau sebelum kirim: daftar penerima (nama ibu /
  kader, nomor tersamar), tanggal posyandu terpilih eksplisit, isi pesan
  hasil render (satu contoh + jumlah penerima), tombol Batal/Kirim.
  Bila aturan jadwal belum diatur: kirim pengingat wajib pilih tanggal
  dulu (tombol nonaktif + kalimat penjelasan), jangan default hari ini.
  Halaman antrean sudah menampilkan kotak "Aturan jadwal belum diatur —
  pilih tanggal manual" — jadikan itu gerbang, bukan sekadar teks.
- **Acceptance:** tanpa tanggal → tidak bisa kirim; dengan tanggal →
  pratinjau menampilkan teks persis yang akan terkirim; Batal tidak
  mengirim apa pun (log WA kosong).

### UJI-06. Template WA ibu generik untuk semua alasan + nama kader "(sintetis)" ikut terkirim
- **Bukti:** Bidan.md Temuan 5 (pesan Aisyah berbunyi "belum tercatat
  ditimbang" padahal anaknya ditimbang, alasannya MR1 tertinggal; pesan
  berisi "saya Kader Sari (sintetis) dari Posyandu Melati"; subtitle log
  "Kader Kader Sari (sintetis)" — terlihat juga di
  `screenshots/styled/styled-07-evaluasi-wa.png`).
- **Akar masalah:** teks default ibu fix satu kalimat
  (`workflowService.ts:232,1381`, `bidanSettingsService.ts:39`) tidak
  memakai `reason_codes` task; `{kader}` diisi `display_name` yang di
  seed bernama "Kader Sari (sintetis)".
- **Usulan:** template per alasan utama (absen timbang / berat tidak
  naik / imunisasi tertinggal) dengan fallback generik netral
  ("mengingatkan jadwal posyandu") bila alasan majemuk; field nama kader
  untuk pesan dipisah dari label demo (atau strip sufiks "(sintetis)"
  saat render); label log tidak menggandakan kata "Kader" untuk nama
  yang sudah diawali "Kader".
- **Acceptance:** task imunisasi-saja → pesan menyebut imunisasi, bukan
  timbangan; grep semua teks pesan keluar: tidak ada kata "(sintetis)"
  di pesan ke ibu.

### UJI-07. Tidak ada cara mensimulasikan balasan ibu dari UI (endpoint ada, tombol tidak)
- **Bukti:** Bidan.md Temuan 3 (Evaluasi & WA hanya filter + "Lihat isi
  pesan"/"Lihat tugas"). Parent verifikasi backend berfungsi:
  `POST /api/whatsapp/inbound` (khusus bidan) → balasan "1" =
  `VISIT_OK/replyCode 1`; teks tanda bahaya = `DANGER_SIGN/DANGER` +
  kandidat rujukan baru `PENDING_MIDWIFE_APPROVAL` dibuat.
- **Usulan:** panel "Simulasikan balasan ibu" di Evaluasi & WA per
  pesan/task: tombol *Balas "1" (mau dikunjungi)*, *Balas "2" (ke
  posyandu)*, *Minta jadwal ulang*, *Tanda bahaya* (isi teks), *Voice
  note* (transkrip demo) — semua berlabel SIMULASI dan memanggil
  endpoint yang ada. Sertakan penjelasan satu kalimat bahwa di
  produksi balasan datang lewat WhatsApp sungguhan.
- **Acceptance:** klik Balas "1" → log berubah "Sudah dibalas", badge
  kader muncul, detail task menampakkan intent; teks bahaya → eskalasi
  terlihat bidan hari itu juga.

### UJI-08. Kode teknis tampil mentah ke pengguna awam (status, fungsi, istilah impor)
- **Bukti:** Bidan.md Temuan 6, 7, 9; Kader.md P1-2, P2-7. Persisnya:
  `PENDING_MIDWIFE_APPROVAL`, `DISPATCHED`, `TASK_ASSIGNED`,
  `REMINDER_PARENT`, `PRE REMINDERS SENT`, `compute_skdn()`,
  `scan_missing_services()`, `build_home_visit_queue()`,
  `request_midwife_approval()`, `import_source_exports()`, kolom
  Alias/Verdict/`UNCHANGED`, `outbox`, `provider`, `eligible`,
  `read-only`, periode `2026-11`, kata "(sintetis)" menempel di mana-mana.
- **Usulan:**
  1. Satu peta label status→bahasa dipakai semua view (kader terutama):
     mis. `PENDING_MIDWIFE_APPROVAL` → "Menunggu persetujuan Bu Bidan",
     `DISPATCHED` → "Terkirim ke kader", `ASSIGNED` → "Belum dikunjungi",
     dsb. Tidak ada enum mentah di UI kader/bidan.
  2. "Detail teknis" pindaian: sembunyikan di balik mode pengembang
     (Pengaturan → "Tampilkan detail teknis") atau ganti judul
     "Cara agen bekerja" berisi langkah bahasa manusia saja (versi
     ringkas di atasnya sudah bagus).
  3. Validasi impor: kolom jadi *Baris / Kode anak / Nama anak / …*
     dengan keterangan "Masuk / Ditolak: \<alasan\> / Sudah sama, tidak
     diubah / Sama dengan catatan bidan, lihat konflik"; baris
     UNCHANGED disembunyikan default (filter "Tampilkan semua baris").
  4. Periode tampil "November 2026" (format ISO tetap untuk API).
- **Acceptance:** grep string UI (snapshot bidan+kader) tidak menemukan
  literal enum/fungsi; kader tidak pernah melihat kata `PENDING_…`.

### UJI-09. Formulir hasil kader tidak menanyakan berat — data timbang hanya lewat catatan bebas
- **Bukti:** Kader.md P2-2 (8 pilihan hasil + alasan + tanggal janji +
  catatan; "9,2 kg" hanya teks bebas; probe "sembilan" diterima sebagai
  catatan wajib).
- **Usulan:** field opsional "Berat hari ini (kg)" sejajar pilihan hasil
  yang relevan (Ditemui), validasi angka dengan desimal koma diterima
  ("9,2" → 9.2), pesan contoh ("Contoh: 9,2"); nilai masuk outcome
  terstruktur (dan bila keputusan produk: langsung jadi pengukuran
  hari itu untuk SKDN bulan berjalan — perlu keputusan bidan/puskesmas,
  jangan diam-diam). Catatan wajib-tanda-bahaya minimal panjang/kata
  bermakna? Cukup pertahankan non-kosong, tapi contohkan isi yang baik.
- **Acceptance:** isi 9,2 → bidan melihat berat terstruktur di evaluasi/
  profil; isi "sembilan" → ditolak dengan contoh format.

### UJI-10. Sukses simpan tidak terlihat kader; Riwayat kadang basi (stale)
- **Bukti:** Kader.md P2-1 (tidak ada kalimat berhasil yang disadari
  persona; hitungan berubah, panel pindah) & P2-5 (Riwayat pertama kali
  dibuka menampilkan "Belum Dikunjungi" untuk hasil yang baru dicatat;
  benar sesudah reload; tidak ada tombol Segarkan di Riwayat).
  Catatan parent: kode memang memasang feedback sukses
  (`Kunjungan X tersimpan.` / eskalasi, `KaderView.tsx:274-276`) —
  persona tidak menyadarinya → masalah penempatan/ketahanan banner,
  bukan ketiadaan.
- **Usulan:** banner sukses menempel di panel tugas yang baru disimpan
  (bukan toast jauh di atas yang hilang saat panel berganti), sampai
  aksi berikutnya; Riwayat selalu refetch saat dibuka + tombol
  "Segarkan" sama seperti Hari Ini.
- **Acceptance:** sesudah Simpan Hasil, tanpa scroll pengguna melihat
  "Hasil Citra tersimpan — sudah masuk daftar Bu Bidan"; buka Riwayat
  langsung menampilkan hasil terakhir.

### UJI-11. Keputusan rujukan tanpa angka anak terakhir
- **Bukti:** Bidan.md Temuan 8 (alasan hanya penanda BGM; tidak ada
  berat/tinggi/tanggal timbang di kartu rujukan; bidan harus
  pindah-pindah halaman).
- **Usulan:** kartu kandidat rujukan memuat 2-3 baris terakhir
  (tanggal, berat, tinggi bila ada, imunisasi terlewat) + tautan profil.
- **Acceptance:** bidan dapat memutuskan dari kartu saja (atau satu klik
  ke profil).

---

## P2 — Kenyamanan & konsistensi

- **UJI-12 Tur tanpa Lewati.** Bidan langkah 3, Kader P1-4. Tambah
  tombol "Lewati tur" yang persisten di semua slide; pertahankan isi &
  "sekali selesai tidak diulang" (di profil browser yang sama).
- **UJI-13 Modal Early Access setiap masuk dari landing.** Kader P1-5,
  Bidan langkah 1. Ingat pilihan per browser (sekali per perangkat);
  disclaimer kecil tetap di halaman login.
- **UJI-14 Pengaturan angka tanpa penjelasan; huruf diam-diam mengosongkan kotak.**
  Bidan Temuan 10. Helper text per field ("mengubah siapa yang masuk
  daftar besok: …"), input numerik menolak huruf dengan pesan
  "Isi angka, contoh: 25", samakan konsep jadwal teks vs aturan
  terstruktur (saat ini teks terisi tapi aturan "Belum diatur").
- **UJI-15 Error form berantai & dobel.** Bidan Temuan 12. Satu ringkasan
  error menunjuk field (bukan satu-satu dari bawah), inline per field;
  hilangkan kalimat generik "Tidak berhasil diproses. Coba lagi ya."
  bila pesan spesifik sudah ada (sumber: lapisan catch di client).
  Pertahankan contoh format ("081234567890") yang dipuji persona.
- **UJI-16 Login lagi mendarat di halaman terakhir.** Bidan Temuan 11.
  Login selalu mulai dari halaman rumah peran (antrean bidan / Hari Ini
  kader), atau tampilkan banner "Terakhir dibuka: Data Ibu & Balita —
  ke antrean hari ini". Relevan untuk PC puskesmas bergantian.
- **UJI-17 Kader: salah catat tidak ada jalan keluar tertulis; centang SAJI reset;
  hitungan Selesai vs Jadwal ulang tidak konsisten.**
  Kader P1-10/P2-9: tambah kalimat polos di Riwayat ("Hasil yang sudah
  terkirim tidak bisa diubah di sini; bila salah catat hubungi Bu
  Bidan") dan/atau tombol "Minta perbaikan" ke bidan. P2-4: centang
  SAJI persisten per task (localStorage) atau labeli eksplisit
  "pengingat untukmu, tidak terkirim" + jangan reset saat Mulai.
  P2-6: samakan pemetaan outcome→status terhitung: hasil dengan janji
  masa depan ("memilih jadwal lain", rumah kosong) masuk bucket
  "Jadwal ulang" sampai kunjungan ulang tercatat — satu kalimat yang
  bisa diceritakan kader ke bidan.
- **UJI-18 Panduan tanpa "mulai dari sini".** Bidan Temuan 13, Kader
  P1-12. Topik #1 bidan: "Mulai di sini: impor → pindai → setujui →
  kirim kader → cek balasan ibu (5 langkah)". Judul topik kader ditulis
  polos ("Cara bicara SAJI saat berkunjung", "Cara membaca SKDN").
  Menu kader "Pengaturan" bila memang read-only → "Profil Saya".
- **UJI-19 Tombol berbahaya tanpa penjelasan akibat + dialog konfirmasi.**
  Bidan Temuan 14 (Tutup Siklus, Reset Demo, Unduh CSV); parent probe:
  API `close` menerima siklus dengan task belum diputuskan (6/7
  `PENDING_MIDWIFE_APPROVAL` → `CLOSED` 200). Tambah dialog: akibat
  persis + jumlah task belum diputuskan; Reset Demo wajib konfirmasi
  ketik/centang.
- **UJI-20 Dispatch senyap 0-task & status siklus DISPATCHED parsial.**
  Parent probe: dispatch sebelum approve apa pun → 200
  `{dispatched:0}`; approve 1/7 lalu dispatch → siklus `DISPATCHED`
  walau 6 masih menunggu. Guardrail isi aman (yang belum disetujui
  tidak terkirim) — perbaiki sinyalnya: UI/API bedakan "belum ada yang
  disetujui" (peringatan, bukan sukses) dan label status parsial
  ("Sebagian terkirim (1/7)") sampai semua diputuskan.
- **UJI-21 Header keamanan response origin tidak ada.** Parent probe:
  hanya `Cache-Control`. Tambah CSP (self), `X-Frame-Options: DENY`
  (atau frame-ancestors), `Referrer-Policy`, di app/proxy; verifikasi
  juga di depan Cloudflare Tunnel produksi.
- **UJI-22 `bun run check` gagal di typecheck (working tree).** Parent:
  run pertama 13 error seputar refactor impor
  (`ImportFileReport`/`ImportBundleResult`/`verdict DUPLICATE`), run
  terakhir 2 error di `ImportPanel.tsx` — file berubah di sesi lain
  selama uji (refactor berjalan). Runtime tidak terpengaruh (Bun tanpa
  typecheck), `bun test` 185 pass, lint exit 0 (410 warning). Selesaikan
  refactor impor sampai `tsc --noEmit` hijau agar gerbang `bun run check`
  bisa dipakai lagi; jangan jadikan temuan produk.

---

## Temuan yang gugur setelah verifikasi (artefak browser uji)

- **Kader P1-3** ("di HP halaman polos, tombol/kotak tidak terlihat,
  chip demo berhimpit, maskot hanya teks miring") dan sebagian
  **P1-7** (sidebar menumpuk/menelan halaman): **artefak** — browser
  agent-browser di mesin uji ini tidak memuat stylesheet eksternal
  sama sekali (dibuktikan dengan halaman probe `python http.server`:
  stylesheet tidak pernah di-fetch; `fetch()` manual bisa). Screenshot
  login/Hari Ini versi styled tertera di `screenshots/styled/kader-*`
  — tombol berwarna jelas, chip berjarak, navigasi HP adalah tab atas
  yang bisa digeser. Persona bidan tidak mengajukan temuan visual
  serupa (fokus teks), jadi tidak ada temuan visual bidan yang gugur.
  Catatan jujur: tampilan *mobile* asli kader belum dinilai persona
  dalam kondisi styled; penilaian rupa mobile perlu putaran uji
  lanjutan di browser biasa bila diinginkan, tapi tidak ada bukti
  maskot/layout rusak dari uji ini.

## Tidak terverifikasi / batasan uji

- **Model LLM asli** (`LLM_*` di `.env` repo): instance uji sengaja
  memakai agen deterministik (`LLM_API_KEY=` dieksplisitkan kosong —
  terverifikasi menang atas `.env`; trace UI menampilkan mode cadangan).
  Kualitas narasi LLM & tool-loop tidak dinilai.
- **WhatsApp Baileys sungguhan**: sengaja `simulated` (tidak ada pesan
  keluar). Pairing QR, pengiriman, dan inbound socket Baileys belum
  diuji; endpoint jembatan inbound terverifikasi (UJI-07).
- **Voice note/STT**: `STT_PROVIDER=none` di instance uji; transkripsi
  Groq tidak dinilai.
- **Vite dev server (:5173)**: frontend uji disajikan versi build
  produksi dari origin backend (proxy vite hardcoded ke :3000).
  Pengalaman dev-mode tidak dinilai.
- **CSRF cookie SameSite=Lax** cukup untuk demo ini; tidak diuji
  eksploitasi (di luar scope uji pengguna).
