# Proposal Teknis SigapBalita

**Co-Pilot Kunjungan Rumah Posyandu: dari angka SKDN menjadi daftar nama.**

|            |                                                                 |
| ---------- | --------------------------------------------------------------- |
| Lomba      | Tech League GDGoC IPB 2026, cabang Software Development         |
| Tema       | Agentic Era: Human-AI Collaboration in the Digital Economy      |
| Tim        | [NAMA TIM, isi sesuai pendaftaran]                              |
| Ketua      | Fatih Mumtaz                                                    |
| Anggota    | [isi nama anggota sesuai pendaftaran]                           |
| Repositori | https://github.com/jaweed3/sigap-balita                         |
| Demo       | https://sigap.wedjaw.my.id (juga bisa lokal di localhost:3000)  |
| Tanggal    | 25 Desember 2026                                                |
| Lisensi    | AGPL-3.0 (+ batasan penggunaan untuk Anthropic, lihat `ADDITIONAL-TERMS.md`) |

> Catatan penyusunan: sampul final memakai template cover resmi panitia.
> Dokumen ini adalah isi proposal (bagian B sampai G), daftar pustaka (H),
> dan lampiran (I) sesuai struktur guidebook. Format PDF final: Times New
> Roman 12, spasi 1,5, margin kiri 4 cm, atas/kanan/bawah 3 cm, maksimal
> 10 halaman isi di luar sampul, daftar pustaka, dan lampiran.

## B. Latar Belakang Masalah

### B.1 Angka agregat ada, daftar kerja per anak tidak ada

Posyandu memantau balita lewat SKDN: **S** (seluruh balita), **K** (punya
KMS), **D** (datang ditimbang bulan ini), **N** (ditimbang dan naik
beratnya). Rasio D/S, D/K, dan N/D menunjukkan masalah pada level Posyandu,
tetapi angka agregat itu **tidak menyebut nama anak, alasan, dan rumah mana**
yang harus dikunjungi minggu ini. Anak yang absen dua bulan, yang beratnya
tidak naik, dan yang imunisasinya tertinggal tersebar di register kertas,
ASIK, e-PPGBM, dan Buku KIA.

Pedoman kerja puskesmas klaster manajemen Kemenkes menempatkan kunjungan
rumah kader sebagai mekanisme resmi: evaluasi cakupan, Posyandu, kader,
kunjungan rumah untuk _missing services_, lalu evaluasi mingguan. Yang tidak
disediakan pedoman adalah **alat untuk menyusun daftar kunjungan itu dari
data**, sehingga di lapangan daftarnya bergantung pada ingatan kader dan
kedekatan rumah. Target pengguna utama kami satu: bidan penanggung jawab
Posyandu yang harus memutuskan siapa dikunjungi lebih dulu, dengan kader
sebagai pelaksana kunjungan.

### B.2 Bukti publik

| Bukti (sumber resmi)                                                                                                                       | Angka                                                                                                         | Celah yang diisi SigapBalita                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Balita tidak tercatat ditimbang setiap bulan, Profil Kesehatan Indonesia 2024 [1]                                                          | Rata-rata bulanan **80,96%** dari sasaran (S 15.940.488; D 12.906.206), sekitar 3,03 juta anak/bulan tidak tercatat | Angka SKDN tidak menyebut nama, alasan, atau rumah; SigapBalita menghasilkan daftar per anak, per RT |
| Skala jaringan, Renstra Kemenkes dan Permenkes No. 12/2025                                                                                 | **304.282** Posyandu bidang kesehatan dan **1.415.919** kader (2024)                                          | Beban audit register tidak mungkin dikerjakan manual oleh 1,4 juta relawan                           |
| Alur resmi menuntut kunjungan rumah, praktiknya sering tidak jalan (Pedoman Kerja Puskesmas; studi kualitatif kader Puskesmas Binaus, TTS) | Kader umumnya tidak menilai hasil, tidak merencanakan bulan berikutnya, dan tidak melakukan kunjungan rumah   | SigapBalita menyediakan alat penyusunan daftar yang tidak disediakan pedoman                         |
| Imunisasi dasar lengkap jauh dari target, BPS Susenas Maret 2024; Strategi Imunisasi Nasional 2025-2029                                    | **63,69%** anak 12-23 bulan vs target RPJMN 90%; selisih cakupan laporan digital vs manual 15-30%             | Imunisasi terlewat masuk antrean yang sama dengan absen timbang dan berat tidak naik, dengan alasan  |
| Masalah gizi tetap besar, SSGI 2024 [2]                                                                                                    | Stunting **19,8%** (sekitar 4,48 juta balita), wasting 7,4%, underweight 16,8%                                | Penimbangan rutin adalah jalur deteksi dini; produk tidak mengklaim menurunkan stunting              |
| Bukti intervensi kader kuat, bukti _growth monitoring_ mandiri belum (Cochrane LHW; Cochrane GMP 2023)                                     | Dukungan kader cenderung meningkatkan imunisasi sampai tuntas (RR 1,22); bukti GMP mandiri masih terbatas     | Agen hanya memindai layanan terlewat deterministik dan mengorkestrasi kerja kader dan bidan (HITL)   |

**Framework yang mengikat:** ILP/Pedoman Kerja Puskesmas Klaster Manajemen,
25 Keterampilan Dasar Kader + SAJI, SKDN, Buku KIA 2024, Permenkes No. 2/2020
(Standar Antropometri Anak), dan kewenangan bidan (UU No. 4/2019; Kepmenkes
No. 320/2020).

**Batas klaim yang jujur:** Cochrane 2023 menilai bukti _growth monitoring
and promotion_ yang berdiri sendiri masih terbatas. Karena itu SigapBalita
**tidak mengklaim menurunkan stunting dari software**. Klaim yang dibuktikan
adalah hasil proses: daftar layanan terlewat yang lengkap dari data, waktu
menyusunnya, kunjungan yang benar-benar selesai, dan status anak yang
teratasi atau terjadwal. Data demo seluruhnya sintetis dan belum ada dampak
lapangan terukur.

### B.3 Batasan ruang lingkup

Satu siklus bulanan mengikuti hari buka Posyandu, dua peran layar (bidan dan
kader), nol aplikasi orang tua. Di luar scope dan sengaja tidak dibangun:
chatbot tanya jawab bebas, diagnosis atau prediksi stunting, klasifikasi
gizi baru, aplikasi mobile baru, dan pengiriman WhatsApp nyata (lihat C.3).

## C. Solusi yang Ditawarkan

SigapBalita adalah lapisan tindak lanjut di atas sistem yang sudah dipakai
Posyandu, bukan aplikasi pencatatan kedua. Ia membaca ekspor
register/e-PPGBM/ASIK (CSV/XLSX), memindai layanan yang terlewat per anak,
menyusun antrean kunjungan beralasan yang realistis terhadap kapasitas
kader, meminta persetujuan bidan, lalu menugaskan kader dan mencatat
hasilnya. Hasil kunjungan diekspor kembali ke format sumber.

### C.1 Lima fitur utama

1. **Pindai layanan terlewat deterministik.** Per anak dihitung absen bulan
   ini/beruntun, berat tidak naik, imunisasi jatuh tempo, dan penanda status
   dari sumber. Setiap tanda membawa alasan satu kalimat dan skor prioritas
   yang aturannya ditampilkan, bukan skor kotak hitam.
2. **Antrean kunjungan sadar kapasitas.** Agen mengusulkan antrean per RT
   terhadap batas beban tiap kader. Anak berisiko yang tidak muat masuk
   daftar tunggu terprioritas, bukan hilang. Rencana agen, jejak tool, dan
   chip bukti per anak terlihat di UI sebelum bidan memutuskan.
3. **Triase sadar ketidakpastian data.** Data anak yang basi, kosong, atau
   bertentangan tidak dipaksakan menjadi flag risiko. Agen mengusulkan tugas
   verifikasi data dan menyebut data apa yang kurang. Ini kualitas data,
   bukan diagnosis.
4. **Draf pengingat yang disetujui bidan.** Agen menyusun draf pesan
   pengingat sesuai alasan tindak lanjut. Bidan bisa menyetujui, mengedit,
   atau menolak antrean dan draf; penolakan dan edit tercatat di audit
   trail, sehingga human-in-the-loop bukan stempel.
5. **Loop tertutup dan ringkasan efisiensi transparan.** Hasil kunjungan
   kader (ditemui, dijadwalkan, rumah kosong, pindah, menolak, tanda bahaya
   dieskalasi) masuk sebagai data siklus berikutnya. Ringkasan efisiensi
   membandingkan kunjungan terarah vs menyeluruh dengan asumsi jam kader
   ditulis di layar dan dilabeli estimasi simulasi dari data sintetis.

### C.2 Keunggulan terhadap sistem yang sudah ada

| Pemain     | Kekuatan                                           | Celah                                                               |
| ---------- | -------------------------------------------------- | ------------------------------------------------------------------- |
| ASIK       | Pencatatan nasional layanan luar gedung, imunisasi | Fokus pencatatan/laporan; tidak menyusun antrean kunjungan per anak |
| e-PPGBM    | Pencatatan gizi masyarakat, data SKDN              | Agregat program; bukan daftar kerja per rumah tangga                |
| Saga Sehat | Pengukuran digital, analisis WHO, KMS, ekspor CSV  | Kuat di hari buka; tidak mengorkestrasi tindak lanjut antar-hari    |
| KaderKita  | Screening Posyandu, kunjungan rumah, mode offline  | Pencatatan satu kunjungan; belum ada prioritas lintas sumber + HITL |

SigapBalita sengaja berada **di atas** sistem-sistem itu: membaca ekspornya,
bukan menggantikannya.

### C.3 Pembagian peran agen AI dan kendali manusia

| Aktor                      | Masuk lewat    | Pekerjaan dalam satu siklus                                                   | Tidak dilakukan                                      |
| -------------------------- | -------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------- |
| **Bidan penanggung jawab** | Web dashboard  | Impor, periksa usulan agen, setujui/edit/tolak antrean dan draf, evaluasi     | Mengaudit register anak-per-anak secara manual       |
| **Kader**                  | Web mobile     | Terima tugas per RT, buka brief, kunjungi rumah (SAJI), catat hasil           | Mengukur/mendiagnosis untuk klasifikasi gizi baru    |
| **Orang tua/wali**         | Pesan pengingat| Pilih datang ke Posyandu/pustu atau terima kunjungan                          | Mengunduh aplikasi atau mengisi formulir             |
| **Agen AI**                | Di dalam server| Pindai, usulkan antrean dan draf, ringkasan evaluasi                          | Menyetujui usulannya sendiri, mendiagnosis, merujuk  |

Kejujuran kanal: pada versi lomba ini pengingat orang tua berupa **outbox
simulasi terstruktur**, belum terkirim nyata lewat WhatsApp. Antarmuka
`Notifier` disiapkan untuk WhatsApp Business API resmi sebagai roadmap.
Kami memilih simulasi yang jujur daripada klaim pengiriman yang tidak bisa
ditunjukkan ke juri.

Alur satu siklus: **impor** (baris buruk dilaporkan dengan alasannya, tidak
menggagalkan seluruh impor), **pindai**, **usulan antrean sadar kapasitas +
tugas verifikasi**, **gerbang bidan** (setujui/edit/tolak per anak, kandidat
rujukan diputuskan terpisah), **dispatch** idempoten hanya setelah disetujui,
**kunjungan kader** dengan brief SAJI dan antrean offline yang tersinkron
tepat sekali, lalu **evaluasi dan tutup siklus** dengan ekspor CSV.

## D. Rancangan Teknis

### D.1 Diagram arsitektur dan alur agen

```mermaid
flowchart LR
  Impor[Ekspor register / e-PPGBM / ASIK CSV-XLSX] --> Validasi[Validasi baris + alias anak]
  Validasi --> DB[(SQLite demo / PostgreSQL produksi)]
  DB --> Agen[Agen: rencana + tool calling tercatat]
  Agen --> Baca[Tool baca: SKDN, pindai, riwayat, beban kader]
  Agen --> Aksi[Tool aksi: propose_home_visit_queue, draft_reminder_message]
  Aksi --> Gerbang{Gerbang bidan: setujui / edit / tolak}
  Gerbang -->|disetujui| Tugas[Tugas kader + outbox pengingat simulasi]
  Gerbang -->|ditolak/diedit| Audit[(Audit trail append-only)]
  Tugas --> Kader[Kader: kunjungan + hasil terstruktur]
  Kader --> DB
  Agen --> Audit
```

### D.2 Spesifikasi integrasi AI

- **Kode deterministik:** aturan pindai, skor prioritas, SKDN, validasi
  impor, transisi status, kapasitas antrean, triase verifikasi, dan semua
  guardrail. Bagian ini diuji unit dan tidak bergantung model.
- **LLM (opsional, API existing):** memilih urutan tool domain dalam loop
  yang tercatat, mengusulkan antrean dan draf lewat tool aksi, lalu menyusun
  ringkasan naratif untuk bidan.
- **Tool baca:** `get_register_overview`, `compute_skdn`,
  `scan_missing_services`, `get_child_history`, `draft_household_brief`,
  `get_coverage_by_rt`, `get_kader_workload`.
- **Tool aksi:** `propose_home_visit_queue` (hasil selalu berstatus
  `PENDING_MIDWIFE_APPROVAL`, tidak pernah langsung jalan) dan
  `draft_reminder_message` (draf baru masuk outbox setelah bidan menyetujui).

Guardrail ditegakkan di server, bukan di prompt:

- Periode run dikunci: argumen periode dari model di-clamp ke periode impor.
- Flags dan SKDN yang disimpan selalu output tool kanonis penuh, bukan hasil
  saringan atau karangan model. Antrean usulan model divalidasi ulang
  terhadap aturan prioritas dan kapasitas di server.
- Model hanya menerima **alias register** (`child_alias`); nama anak, NIK,
  dan nomor ibu tidak dikirim ke model, dan narasi disanitasi dari kode alias.
- Tool tak dikenal atau anak tak ditemukan dikembalikan sebagai error agar
  model mencoba lagi, bukan menebak.
- Dispatch menolak antrean yang belum disetujui bidan.
- Semua run, tool call, keputusan, edit, dan penolakan tercatat di
  `agent_runs`, `tool_calls`, dan `audit_logs` (append-only).

Bila `LLM_API_KEY` tidak diset, orkestrator deterministik menjalankan tool
inti yang sama dan status run ditandai `FALLBACK_COMPLETED` di UI. Juri tetap
bisa menjalankan seluruh demo tanpa biaya model dan tanpa bergantung pada
jaringan provider. Mode LLM aktif ditandai indikator di UI.

### D.3 Tech stack

Satu **modular monolith** di runtime **Bun 1.4**: server **Elysia 1.2** (API
`/api`, validasi TypeBox) menyajikan sekaligus hasil build **SolidJS 1.9
SPA** (Vite 6) dari origin yang sama. Klien memakai **Eden Treaty 1.2** agar
kontrak client-server type-safe tanpa code generation. Bahasa **TypeScript
5.7**. Database demo **SQLite embedded** (`bun:sqlite`) supaya clone-and-run
tanpa layanan eksternal; DDL **PostgreSQL** yang strukturnya sama ada di
`db/schema/` sebagai target produksi. Semua akses data lewat
`repositories/`, sehingga pergantian dialect tidak menyentuh services.
Tidak ada microservice, antrean pesan, atau cache terpisah pada MVP: satu
container always-on dengan healthcheck lebih andal untuk penilaian daripada
deployment serverless yang berisiko cold-start saat juri membuka tautan.

Skema mencakup `posyandus`, `users`, `kader_assignments`, `children` (alias
`BAL-xxx`, tanpa NIK), `measurements`, `immunizations`, `import_runs`,
`import_row_errors`, `agent_runs`, `tool_calls`, `scan_cycles`, `visit_tasks`,
`visit_outcomes`, `referrals`, `messages`, dan `audit_logs`. Seluruh tabel
operasional ter-scope `posyandu_id`; tugas unik per siklus+anak; outcome
punya `client_mutation_id` untuk idempotensi sinkronisasi offline.

Keamanan dan privasi: dua pintu terpisah (login akun asli dan Login Demo,
sesi demo hanya menyentuh workspace demo), cookie sesi HttpOnly, gagal login
5 kali dalam 10 menit dikunci sementara (HTTP 429 + `Retry-After`), tanpa
NIK pada MVP, kontak orang tua dipseudonimkan dan nomor dimasker di UI,
akses anak dibatasi per workspace dan peran.

Kualitas: verifikasi lokal 25 Desember 2026, `bun test` **367 test lulus**
(73 file, 1.657 assertion). Domain murni diuji unit (scanner, growth,
selector, parser register, antrean kapasitas, triase, keamanan). Peta fitur
ke halaman, endpoint, dan invariant ada di `docs/arsip/feature-map.md`;
fondasi masalah dan sumber angka di `docs/arsip/fondasi-posyandu.md`.

### D.4 Demo golden path (maksimal 3 menit, satu take)

1. Bidan membuka tautan demo, Login Demo, pilih **Bidan**: dashboard antrean
   dengan alasan per anak dan ringkasan SKDN.
2. Buka **Pindaian Agen**: rencana agen, jejak tool (argumen, status, durasi),
   dan chip bukti per anak terlihat.
3. Agen mengusulkan antrean sadar kapasitas (yang tidak muat masuk daftar
   tunggu), satu tugas verifikasi data, dan draf pengingat.
4. Bidan mengedit satu item, lalu **Setujui & Kirim**; counter berubah dari
   Menunggu menjadi Terkirim. Tanpa persetujuan ini tidak ada tugas terkirim.
5. Keluar, Login Demo sebagai **Kader**: tugas hasil persetujuan muncul di
   Hari Ini.
6. **Mulai Kunjungan**, baca brief (riwayat, imunisasi, SAJI), pilih hasil,
   **Simpan Hasil**.
7. Kembali ke Bidan, **Evaluasi**: ringkasan hasil, alasan absen, ringkasan
   efisiensi berlabel simulasi, ekspor CSV, tutup siklus.
8. Untuk juri berikutnya, **Reset Demo** mengembalikan data seed.

Catatan uji demo sebagai juri (login chip, approval sampai outcome, reset,
mode tanpa kunci LLM, uji tautan publik) ada di `uji-demo-juri.md` di folder
yang sama. Rekaman alur ini: `demo-golden-path.mp4` (2 menit 44 detik,
caption bahasa Indonesia) sebagai bahan video submission.

## E. Rencana Pengerjaan

Periode pengerjaan lomba 7 Desember 2026 sampai 6 Januari 2027. Pembagian
peran teknis: ketua memegang arsitektur, agen dan guardrail, serta integrasi;
anggota memegang antarmuka bidan/kader, data demo, dan pengujian.
[sesuaikan pembagian peran dengan tim sebenarnya]

| Tahap | Waktu | Hasil |
| ----- | ----- | ----- |
| Fondasi dan riset masalah | 7-14 Des 2026 | Fondasi Posyandu, bukti publik, scope satu siklus |
| Inti deterministik dan demo | 15-20 Des 2026 | Impor, pindai, SKDN, dashboard bidan/kader, demo publik, proposal awal |
| Tool aksi dan inovasi agen | 21-24 Des 2026 | `propose_home_visit_queue`, `draft_reminder_message`, edit/tolak bidan, antrean kapasitas, triase verifikasi, ringkasan efisiensi, UI rencana agen |
| Freeze dan QA | 29 Des 2026 | Feature freeze, QA skenario demo dari nol, perbaikan bug saja |
| Dokumen dan video | 30 Des 2026-3 Jan 2027 | Proposal final format panitia, poster 4:5, surat orisinalitas, video demo satu take |
| Submit | 5 Jan 2027 (target internal) | Seluruh berkas terkirim sebelum kunci karya 6 Jan 2027 23.59 WIB |

### Deklarasi proyek yang sudah ada dan pemakaian AI

SigapBalita adalah proyek yang sudah ada sebelum pendaftaran Tech League,
dikembangkan oleh tim yang sama, dan **belum pernah memenangkan kompetisi
tingkat mana pun**. [verifikasi kalimat ini terhadap riwayat lomba tim]
Bagian yang sudah ada sebelum periode lomba: konsep dan fondasi masalah,
impor register, pindai layanan terlewat deterministik, perhitungan SKDN,
dashboard bidan dan kader, audit trail, dan demo publik. Bagian yang dibangun
atau dikembangkan signifikan selama periode 7 Desember 2026 sampai 6 Januari
2027 untuk tema Agentic Era: dua tool aksi agen (`propose_home_visit_queue`
dan `draft_reminder_message`) dengan gerbang setujui/edit/tolak bidan, UI
rencana agen dan chip bukti, antrean sadar kapasitas kader, triase sadar
ketidakpastian data, dan ringkasan efisiensi transparan.

Alat bantu AI dipakai dalam pengembangan kode dan penyusunan dokumentasi
proposal ini, dengan keputusan desain, review, dan pengujian tetap di tangan
tim. [sebutkan alat yang benar-benar dipakai tim] Repositori bersifat publik
dan demo dapat diakses juri selama masa penilaian, aktif minimal sampai
19 Januari 2027.

## F. Dampak dan Keberlanjutan

Nilai ekonominya adalah produktivitas layanan publik: waktu kader yang
terbatas dipakai untuk anak dengan alasan terkuat lebih dulu, dan waktu bidan
menyusun daftar kunjungan menyusut dari audit register manual menjadi
menyetujui usulan beralasan. Yang diukur adalah proses, bukan janji gizi:

- Waktu dari tenggat terlewat sampai flag pertama.
- Proporsi anak terlewat yang terkunjungi dalam 14 hari.
- Proporsi tugas yang statusnya teratasi atau terjadwal ulang.
- D/S bulanan Posyandu dan sebaran alasan absen yang terselesaikan.
- Waktu bidan menyusun daftar kunjungan, sebelum vs sesudah.

Skalanya nyata, 304 ribu Posyandu dan 1,4 juta kader, tetapi produk sengaja
dibangun untuk satu Posyandu dulu sampai alurnya terbukti.

Validasi lapangan berjalan bertahap dan belum selesai: survei bidan
11 pertanyaan diterbitkan 24 Desember 2026 dan disebarkan lewat jalur
organisasi bidan, hasilnya belum dianalisis saat proposal ini ditulis.
Rencana berikutnya berurutan: wawancara dan observasi satu bidan serta satu
sampai dua kader memakai aplikasi di ponsel mereka, uji lapangan terbatas
satu Posyandu dengan izin puskesmas, lalu pengukuran indikator pilot di atas.
Indikator ditetapkan sebelum pilot, bukan dipilih setelah hasil terlihat.

Keberlanjutan pasca-lomba: migrasi pengingat ke WhatsApp Business API resmi
lewat antarmuka `Notifier` yang sudah ada, adapter API ASIK/SatuSehat
menggantikan impor CSV lewat antarmuka `SourceFileAdapter`, dan target
produksi PostgreSQL yang DDL-nya sudah disiapkan. Lisensi AGPL-3.0 membuat
kode bisa diaudit dan diadopsi fasilitas kesehatan lain.

## G. Kesimpulan dan Saran

Masalahnya bukan ketiadaan data, melainkan ketiadaan daftar kerja: angka
SKDN menunjukkan ada anak yang terlewat, tetapi tidak menyebut siapa.
SigapBalita menutup celah itu dengan agen yang memindai, mengusulkan antrean
realistis terhadap kapasitas kader, dan menyusun draf, lalu **berhenti di
gerbang bidan** sebelum siapa pun bergerak. Inti deterministik dan guardrail
di server membuat usulan agen bisa diperiksa, diedit, dan ditolak, dan demo
tetap jalan tanpa kunci LLM.

Saran pengembangan: selesaikan validasi lapangan sebelum menambah fitur,
jaga klaim tetap pada hasil proses sampai ada data pilot, dan prioritaskan
integrasi resmi (WhatsApp Business API, ASIK/SatuSehat) di atas kanal tidak
resmi. Batasan yang kami akui: belum ada validasi lapangan, pengingat masih
simulasi, dan integrasi masih impor/ekspor CSV.

## H. Daftar Pustaka

[1] Kementerian Kesehatan RI, *Profil Kesehatan Indonesia 2024*, Jakarta,
Indonesia: Kemenkes RI, 2025. Lampiran 47: S 15.940.488, D 12.906.206.

[2] Kementerian Kesehatan RI, *Survei Status Gizi Indonesia (SSGI) 2024*,
Jakarta, Indonesia: Kemenkes RI, 2025. Stunting 19,8%, wasting 7,4%,
underweight 16,8%.

[3] Badan Pusat Statistik, *Profil Anak Usia Dini 2024* (Susenas Maret
2024), Jakarta, Indonesia: BPS, 2024. Imunisasi dasar lengkap usia 12-23
bulan 63,69%.

[4] Kementerian Kesehatan RI, *Strategi Imunisasi Nasional 2025-2029*,
Jakarta, Indonesia: Kemenkes RI, 2025.

[5] Kementerian Kesehatan RI, *Pedoman Kerja Puskesmas Klaster 1
Manajemen* dan Keputusan Menteri Kesehatan HK.01.07/MENKES/2015/2023
tentang Petunjuk Teknis Integrasi Pelayanan Kesehatan Primer, Jakarta,
Indonesia: Kemenkes RI, 2023.

[6] Kementerian Kesehatan RI, *Permenkes No. 2 Tahun 2020 tentang Standar
Antropometri Anak*, Jakarta, Indonesia: Kemenkes RI, 2020.

[7] S. Lewin dkk., "Lay health workers in primary and community health care
for maternal and child health and the management of infectious diseases,"
*Cochrane Database of Systematic Reviews*, 2010. Dukungan kader
meningkatkan imunisasi anak sampai tuntas (RR 1,22).

[8] "The impact of growth monitoring and promotion on health indicators in
children under five," *Cochrane Database of Systematic Reviews*, 2023.
Bukti GMP yang berdiri sendiri masih terbatas.

[9] Studi kualitatif kader Posyandu Puskesmas Binaus, Kabupaten Timor
Tengah Selatan, *Jurnal Manajemen Pelayanan Kesehatan*, 2024. Tugas
pasca-Posyandu sering tidak terlaksana.

Sitasi lengkap dan sumber sistem eksisting (ASIK, e-PPGBM, Saga Sehat,
KaderKita) ada di `docs/arsip/fondasi-posyandu.md` bagian Referensi.

## I. Lampiran: Tangkapan Layar Aplikasi Berjalan

1. ![Dashboard antrean bidan](uji-pengguna/screenshots/demo/01-bidan-antrean.png)
   Dashboard bidan: antrean kunjungan beralasan per anak dan ringkasan SKDN.
2. ![Tugas kader hari ini](uji-pengguna/screenshots/demo/02-kader-hari-ini.png)
   Layar kader Hari Ini: tugas kunjungan hasil persetujuan bidan.
3. ![Kunjungan selesai](uji-pengguna/screenshots/demo/03-kader-selesai.png)
   Hasil kunjungan tercatat dan ringkasan selesai terbarui.
4. ![Reset demo kembali ke seed](uji-pengguna/screenshots/demo/04-reset-kembali-seed.png)
   Reset Demo mengembalikan data seed untuk juri berikutnya.
5. ![Tautan publik bidan](uji-pengguna/screenshots/demo/05-tautan-publik-bidan.png)
   Demo publik sigap.wedjaw.my.id terbuka sebagai bidan tanpa instalasi.

> Tangkapan layar di atas dari versi sebelum tool aksi agen. Perbarui dengan
> layar rencana agen, antrean kapasitas/daftar tunggu, dan tugas verifikasi
> sebelum render PDF final.
