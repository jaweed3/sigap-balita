# Proposal Teknis — SigapBalita

**Co-Pilot Kunjungan Rumah Posyandu: dari angka SKDN menjadi daftar nama.**

|                  |                                                                       |
| ---------------- | --------------------------------------------------------------------- |
| Lomba            | Tech League GDGoC IPB 2026 — cabang Software Development              |
| Tema             | Agentic Era: Human-AI Collaboration in the Digital Economy           |
| Pengembang       | Fatih Mumtaz                                                          |
| Repositori       | https://github.com/jaweed3/sigap-balita                                |
| Demo             | https://sigap.wedjaw.my.id (juga bisa lokal di `http://localhost:3000`) |
| Tanggal          | 20 Desember 2026                                                      |
| Lisensi          | AGPL v3 or newer                                                      |

## 1. Ringkasan

SigapBalita adalah co-pilot untuk bidan penanggung jawab dan kader Posyandu:
ia mengubah data penimbangan bulanan yang sudah ada menjadi **daftar kunjungan
rumah yang terprioritas, disetujui bidan, dan tertutup loop-nya**. Aplikasi
membaca ekspor register/e-PPGBM/ASIK (CSV/XLSX), memindai layanan yang terlewat
per anak, menyusun antrean beralasan per RT, meminta persetujuan bidan, lalu
menugaskan kader untuk berkunjung dan mencatat hasilnya. Ibu tidak perlu
mengunduh aplikasi apa pun: satu-satunya kontak adalah pesan WhatsApp dari nomor
kader yang sudah dikenal.

Tiga hal yang membedakan:

1. **Bukan aplikasi pencatatan kedua.** SigapBalita adalah lapisan tindak lanjut
   di atas sistem yang sudah dipakai Posyandu; hasil kunjungan diekspor kembali.
2. **Inti deterministik, LLM sebagai orkestrator.** Aturan pindai, skor
   prioritas, SKDN, dan transisi status adalah kode biasa yang diuji unit. LLM
   hanya memilih urutan tool domain read-only dan menyusun narasi; tanpa kunci
   LLM pipeline deterministik menjalankan langkah yang sama.
3. **Guardrail di server, bukan di prompt.** Tidak ada tugas yang terkirim ke
   kader tanpa persetujuan bidan per item, dan setiap tool call tercatat di
   jejak audit append-only.

## 2. Masalah

### 2.1 Angka agregat ada, daftar kerja per anak tidak ada

Posyandu sudah memantau balita lewat SKDN: **S** (seluruh balita), **K** (punya
KMS), **D** (datang ditimbang bulan ini), **N** (ditimbang dan naik beratnya).
Rasio D/S, D/K, dan N/D menunjukkan masalah pada level Posyandu. Tetapi angka
agregat itu **tidak menyebut nama anak, alasan, dan rumah mana** yang harus
dikunjungi minggu ini. Anak yang absen dua bulan, yang beratnya tidak naik, dan
yang imunisasinya tertinggal tersebar di register kertas, ASIK, e-PPGBM, dan
Buku KIA.

Pedoman kerja puskesmas klaster manajemen Kemenkes memang menempatkan kunjungan
rumah kader sebagai mekanisme resmi: evaluasi cakupan → Posyandu → kader →
kunjungan rumah untuk *missing services* → evaluasi mingguan. Yang tidak
disediakan pedoman adalah **alat untuk menyusun daftar kunjungan itu dari
data**, sehingga di lapangan daftarnya bergantung pada ingatan kader dan
kedekatan rumah.

### 2.2 Bukti publik

| Bukti (sumber resmi)                                                                                                                                                                                     | Angka                                                                                                              | Celah yang diisi SigapBalita                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Balita tidak tercatat ditimbang setiap bulan — Profil Kesehatan Indonesia 2024                                                                                                                           | Rata-rata bulanan **80,96%** dari sasaran (S 15.940.488; D 12.906.206) → ±3,03 juta anak/bulan tidak tercatat       | Angka SKDN tidak menyebut nama, alasan, atau rumah; SigapBalita menghasilkan daftar per anak, per RT  |
| Skala jaringan — Renstra Kemenkes, Permenkes No. 12/2025                                                                                                                                                  | **304.282** Posyandu bidang kesehatan dan **1.415.919** kader (2024)                                                | Beban audit register tidak mungkin dikerjakan manual oleh 1,4 juta relawan                           |
| Alur resmi menuntut kunjungan rumah, praktiknya sering tidak jalan (Pedoman Kerja Puskesmas; studi kualitatif kader Puskesmas Binaus, TTS)                                                                | Kader umumnya tidak menilai hasil, tidak merencanakan bulan berikutnya, dan tidak melakukan kunjungan rumah          | SigapBalita menyediakan alat penyusunan daftar yang tidak disediakan pedoman                         |
| Imunisasi dasar lengkap jauh dari target — BPS Susenas Maret 2024; Strategi Imunisasi Nasional 2025–2029                                                                                                  | **63,69%** anak 12–23 bulan vs target RPJMN 90%; selisih cakupan laporan digital vs manual 15–30%                    | Imunisasi terlewat masuk antrean yang sama dengan absen timbang dan berat tidak naik, dengan alasan  |
| Masalah gizi tetap besar — SSGI 2024                                                                                                                                                                      | Stunting **19,8%** (±4,48 juta balita), wasting 7,4%, underweight 16,8%                                             | Penimbangan rutin adalah jalur deteksi dini; produk tidak mengklaim menurunkan stunting             |
| Bukti intervensi kader kuat, bukti *growth monitoring* mandiri belum (Cochrane LHW; Cochrane GMP 2023)                                                                                                   | Dukungan kader cenderung meningkatkan imunisasi sampai tuntas (RR 1,22); bukti GMP mandiri masih terbatas           | Agen hanya memindai layanan terlewat deterministik dan mengorkestrasi kerja kader+bidan (HITL)       |

**Framework yang mengikat:** ILP/Pedoman Kerja Puskesmas Klaster Manajemen,
25 Keterampilan Dasar Kader + SAJI, SKDN, Buku KIA 2024, Permenkes No. 2/2020
(Standar Antropometri Anak), dan kewenangan bidan (UU No. 4/2019; Kepmenkes
No. 320/2020).

**Batas klaim yang jujur:** Cochrane 2023 menilai bukti *growth monitoring and
promotion* yang berdiri sendiri masih terbatas. Karena itu SigapBalita **tidak
mengklaim menurunkan stunting dari software**. Klaim yang dibuktikan adalah
hasil proses: daftar layanan terlewat yang lengkap dari data, waktu menyusunnya,
kunjungan yang benar-benar selesai, dan status anak yang teratasi atau
terjadwal.

### 2.3 Posisi terhadap sistem yang sudah ada

| Pemain        | Kekuatan                                           | Celah                                                              |
| ------------- | -------------------------------------------------- | ------------------------------------------------------------------ |
| ASIK          | Pencatatan nasional layanan luar gedung, imunisasi   | Fokus pencatatan/laporan; tidak menyusun antrean kunjungan per anak |
| e-PPGBM       | Pencatatan gizi masyarakat, data SKDN               | Agregat program; bukan daftar kerja per rumah tangga                |
| Saga Sehat    | Pengukuran digital, analisis WHO, KMS, ekspor CSV   | Kuat di hari buka; tidak mengorkestrasi tindak lanjut antar-hari    |
| KaderKita     | Screening Posyandu, kunjungan rumah, mode offline   | Pencatatan satu kunjungan; belum ada prioritas lintas sumber + HITL |

SigapBalita sengaja berada **di atas** sistem-sistem itu: membaca ekspornya,
bukan menggantikannya.

## 3. Pengguna dan batas peran

| Aktor                      | Masuk lewat         | Pekerjaan dalam satu siklus                                                    | Tidak dilakukan                                       |
| -------------------------- | ------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------- |
| **Bidan penanggung jawab** | Web dashboard       | Impor, periksa hasil pindai, setujui/tunda antrean & rujukan, evaluasi hasil    | Mengaudit register anak-per-anak secara manual         |
| **Kader**                  | Web mobile          | Terima tugas per RT, buka brief, kunjungi rumah (SAJI), catat hasil 3 ketukan   | Mengukur/mendiagnosis untuk klasifikasi gizi baru      |
| **Orang tua/wali**         | Pesan WhatsApp      | Pilih datang ke Posyandu/pustu atau terima kunjungan                            | Mengunduh aplikasi atau mengisi formulir               |
| **Agen AI**                | Di dalam server     | Pindai, susun antrean beralasan, draft brief, ringkasan evaluasi               | Menyetujui antreannya sendiri, mendiagnosis, merujuk   |

Siklusnya bulanan mengikuti hari buka Posyandu. Itulah yang membuat scope kecil
dan bisa dikerjakan sampai tuntas: satu siklus, dua peran layar, nol aplikasi
orang tua.

## 4. Solusi: satu siklus, dua peran

Alur produk yang dibangun (dan tidak lebih):

1. **Impor** — bidan mengunggah ekspor bulan berjalan; setiap baris divalidasi
   dan baris buruk dilaporkan dengan alasannya, tidak menggagalkan seluruh impor.
2. **Pindai** — agen menghitung per anak: absen bulan ini/beruntun, berat tidak
   naik, imunisasi jatuh tempo, penanda status dari sumber. Setiap tanda membawa
   alasan satu kalimat dan skor prioritas yang aturannya ditampilkan.
3. **Antrean** — tugas dikelompokkan per RT dan diusulkan ke kader sesuai
   wilayah penugasannya.
4. **Gerbang bidan** — per anak: setujui, tunda (wajib alasan), atau keluarkan.
   Kandidat rujukan diputuskan terpisah agar keputusan klinis tidak tenggelam.
5. **Dispatch** — hanya setelah disetujui: tugas ke kader dan pesan netral ke
   orang tua (template yang sudah disetujui bidan), idempoten.
6. **Kunjungan kader** — brief rumah tangga (riwayat berat/imunisasi, checklist
   SAJI), hasil terstruktur: ditemui/dibawa ke Posyandu, imunisasi dijadwalkan,
   tanda bahaya → eskalasi, rumah kosong, pindah, menolak, anak sakit, jadwal
   ulang. Antrean offline tersinkron tepat sekali saat sinyal kembali.
7. **Evaluasi & tutup siklus** — ringkasan hasil, alasan absen agregat, tugas
   yang lewat janji, ekspor CSV, lalu tutup siklus.

Sisi ibu tetap sederhana: pesan WA berisi satu pilihan yang bisa dibalas angka
(`1` = dikunjungi, `2` = datang ke Posyandu). Balasan dicatat ke tugas terkait;
kata kunci tanda bahaya langsung dieskalasi ke bidan sebagai kandidat rujukan,
bukan dinilai oleh agen.

## 5. Agen AI dan human-in-the-loop

### 5.1 Pembagian kerja

- **Kode deterministik:** aturan pindai, skor prioritas, SKDN, validasi impor,
  transisi status, dan guardrail.
- **LLM (opsional):** memilih urutan tool domain read-only dalam loop yang
  tercatat, lalu menyusun ringkasan naratif untuk bidan.
- **Manusia:** bidan memutuskan antrean, rujukan, dan intervensi lanjutan;
  kader melakukan kunjungan dan mencatat hasil.

### 5.2 Tool domain yang tersedia

`get_register_overview` → `compute_skdn` + `scan_missing_services` →
`get_child_history` (menelusuri anak prioritas) → `draft_household_brief`
(brief kunjungan SAJI) → `get_coverage_by_rt` / `get_kader_workload` →
ringkasan narasi.

### 5.3 Guardrail (ditegakkan di server)

- Periode run dikunci: argumen periode dari model di-clamp ke periode impor.
- Flags dan SKDN yang disimpan selalu output tool kanonis penuh, bukan hasil
  saringan atau karangan model.
- Model hanya menerima **alias register** (`child_alias`); nama anak, NIK, dan
  nomor ibu tidak dikirim ke model, dan narasi disanitasi dari kode alias.
- Tool tak dikenal atau anak tak ditemukan dikembalikan sebagai error agar
  model mencoba lagi, bukan menebak.
- Dispatch menolak antrean yang belum disetujui bidan.
- Semua run, tool call, dan keputusan tercatat di `agent_runs`, `tool_calls`,
  dan `audit_logs` (append-only).

### 5.4 Tanpa kunci LLM

Bila `LLM_API_KEY` tidak diset, orkestrator deterministik menjalankan tool inti
yang sama dan status run ditandai `FALLBACK_COMPLETED` di UI. Juri tetap bisa
menjalankan seluruh demo tanpa biaya model dan tanpa bergantung pada jaringan
provider.

## 6. Arsitektur dan keputusan engineering

### 6.1 Bentuk aplikasi

Satu **modular monolith** di runtime **Bun**: server **Elysia** (API `/api`,
validasi TypeBox) menyajikan sekaligus hasil build **SolidJS SPA** (Vite) dari
origin yang sama. Klien memakai **Eden Treaty** agar kontrak client–server
type-safe tanpa code generation. Database demo **SQLite embedded**
(`bun:sqlite`) supaya clone-and-run tanpa layanan eksternal; DDL **PostgreSQL**
yang strukturnya sama ada di `db/schema/` sebagai target produksi. Semua akses
data lewat `repositories/`, sehingga pergantian dialect tidak menyentuh
services.

Alasan untuk lomba: bundle Solid kecil tanpa SSR/hydration, startup Bun/Elysia
cepat, satu repo untuk proposal dan penilaian kode, dan satu container
always-on dengan healthcheck lebih andal daripada deployment serverless yang
berisiko cold-start saat juri membuka tautan. Tidak ada microservice, antrean
pesan, atau cache terpisah pada MVP.

### 6.2 Data

Skema MVP mencakup `posyandus`, `users`, `kader_assignments`, `children`
(alias `BAL-xxx`, tanpa NIK), `measurements`, `immunizations`, `import_runs`,
`import_row_errors`, `agent_runs`, `tool_calls`, `scan_cycles`, `visit_tasks`,
`visit_outcomes`, `referrals`, `messages`, dan `audit_logs`. Seluruh tabel
operasional ter-scope `posyandu_id`; tugas unik per siklus+anak; outcome punya
`client_mutation_id` untuk idempotensi sinkronisasi offline.

### 6.3 Keamanan dan privasi

- Dua pintu terpisah: login akun asli dan Login Demo. Sesi demo hanya menyentuh
  workspace demo (`kind='demo'`), tidak pernah bercampur dengan data asli.
- Cookie sesi HttpOnly; gagal login 5 kali dalam 10 menit dikunci sementara
  (HTTP 429 + `Retry-After`).
- Tanpa NIK pada MVP; data demo seluruhnya sintetis. Kontak orang tua
  dipseudonimkan, nomor WA dimasker di UI.
- Audit append-only; akses anak dibatasi per workspace dan peran.
- `WHATSAPP_PROVIDER=simulated` adalah default aman; Baileys (WA Web tidak
  resmi) adalah adaptor opsional dengan risiko ToS yang dicatat jujur.

### 6.4 Kualitas

- Domain murni diuji unit (scanner, growth, selector, parser register, parent
  bot, keamanan).
- Verifikasi lokal 20 Desember 2026: `bun test` **246 test lulus** (45 file,
  930 assertion), `tsc --noEmit` bersih, `check:casing` 844 file 0 pelanggaran,
  dan `vite build` sukses.
- `feature-map.md` memetakan fitur → halaman → endpoint → journey → invariant,
  termasuk protokol pengujian browser.

## 7. Demo golden path (3 menit)

1. Bidan membuka tautan demo (`https://sigap.wedjaw.my.id`) → **Coba Dulu** → dialog Early Access → **Lanjut ke Demo**.
2. Login Demo → pilih **Bidan** → dashboard antrean (7 anak, alasan per anak, ringkasan SKDN).
3. Buka **Pindaian Agen** untuk melihat jejak langkah agen (tool, status, durasi).
4. Setujui satu anak → **Setujui & Kirim** ke kader → counter berubah (Menunggu → Terkirim).
5. Keluar → Login Demo → pilih **Kader Sari** → tugas muncul di Hari Ini.
6. **Mulai Kunjungan** → baca brief (riwayat, imunisasi, SAJI) → pilih hasil → **Simpan Hasil**.
7. Kembali ke Bidan → **Evaluasi & WA** → ringkasan hasil, alasan absen, ekspor CSV, tutup siklus.
8. Untuk juri berikutnya: **Evaluasi & WA → Siklus → Reset Demo** mengembalikan data seed.

Rekaman layar alur ini: [`demo-golden-path.mp4`](demo-golden-path.mp4)
(2 menit 44 detik, caption bahasa Indonesia).

### 7.1 Status uji demo (20 Desember 2026)

| Uji                          | Hasil                                                              |
| ---------------------------- | ------------------------------------------------------------------ |
| `GET /health`                | 200 `{"ok":true}`                                                  |
| Login Demo bidan             | Berhasil, dashboard 7 anak tampil                                   |
| Approval → dispatch          | Berhasil, Menunggu 7 → 6 dan Terkirim 1                             |
| Login Demo kader             | Berhasil, tugas hasil approval muncul                               |
| Mulai kunjungan → outcome    | Berhasil, ringkasan berubah menjadi 1/1 selesai                     |
| Reset Demo                   | Berhasil; DB kembali berisi 7 tugas `PENDING_MIDWIFE_APPROVAL`      |
| Tanpa `LLM_API_KEY`          | Seed + pindai berjalan deterministik (`FALLBACK_COMPLETED`)        |
| Tautan publik                | `https://sigap.wedjaw.my.id` → `200 {"ok":true}`; Login Demo → Bidan membuka dashboard |

Catatan lengkap ada di [`uji-demo-juri.md`](uji-demo-juri.md).

## 8. Dampak dan metrik keberhasilan

Yang diukur adalah proses, bukan janji gizi:

- Waktu dari tenggat terlewat → flag pertama.
- Proporsi anak terlewat yang terkunjungi dalam 14 hari.
- Proporsi tugas yang statusnya teratasi atau terjadwal ulang.
- D/S bulanan Posyandu dan sebaran alasan absen yang terselesaikan.
- Waktu bidan menyusun daftar kunjungan (sebelum vs sesudah).

Skalanya nyata: 304 ribu Posyandu dan 1,4 juta kader, tetapi produk sengaja
dibangun untuk satu Posyandu dulu sampai alurnya terbukti.

## 9. Batasan dan roadmap

- **Integrasi:** impor/ekspor CSV dulu; adapter API ASIK/SatuSehat adalah
  roadmap pasca-lomba (`SourceFileAdapter` sudah berupa interface).
- **WhatsApp:** simulasi + adaptor Baileys; WhatsApp Business API resmi adalah
  roadmap (`Notifier` interface).
- **Validasi lapangan:** wawancara bidan/kader nyata dan observasi di HP mereka
  belum selesai; keputusan target pengguna ada di `validasi-pengguna.md`.
- **Jangan diklaim:** penurunan stunting, klasifikasi gizi baru, atau integrasi
  ASIK langsung.

## 10. Tautan

- Repositori: https://github.com/jaweed3/sigap-balita
- README produk & cara menjalankan: [`../README.md`](../README.md)
- Fondasi masalah, bukti, dan desain: [`../fondasi-posyandu.md`](../fondasi-posyandu.md)
- Peta fitur & protokol pengujian: [`../feature-map.md`](../feature-map.md)
- Validasi pengguna dan keputusan target: [`../validasi-pengguna.md`](../validasi-pengguna.md)
- Aturan kode: [`../aturan-kode.md`](../aturan-kode.md)
- Kontrak API: `../api-collection/` (Bruno OpenCollection)
- Data demo sintetis: `../sample-data/`

> Proposal ini dirancang maksimal 10 halaman isi. Angka bukti publik dikutip
> beserta batasannya; klaim produk dibatasi pada apa yang bisa ditunjukkan di
> demo.
