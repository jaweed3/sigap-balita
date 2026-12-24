# Fondasi Masalah & Cetak Biru Proyek: Co-Pilot Kunjungan Rumah Balita Posyandu

> **Status — TERKUNCI 11 Desember 2026 untuk lomba:** Posyandu (bidan penanggung jawab + kader) adalah satu-satunya target pengguna. Fondasi pengadaan apotek (`fondasi.md`) dan ide TB-PMO **tidak dipakai**; dari keduanya hanya pola arsitekturnya yang dipakai ulang (agen back-office + gerbang approval manusia). Keputusan scope lomba ini bukan klaim bahwa alur sudah terbukti di lapangan — uji satu siklus penuh dengan bidan/kader tetap berjalan sesuai [`validasi-pengguna.md`](validasi-pengguna.md).

Dokumen ini membedah masalah tindak lanjut layanan kesehatan balita di Posyandu sebagai dasar kajian tim untuk proyek Software Development — Tech League GDGoC IPB 2026 (Agentic Era: Human-AI Collaboration in the Digital Economy).

### Kenapa proyek ini harus ada — ringkasan justifikasi data

Rinciannya di Bagian 2E–2H; ringkasannya untuk proposal/juri:

| Bukti (sumber resmi/terverifikasi) | Angka | Celah yang diisi SigapBalita |
| --- | --- | --- |
| Balita tidak tercatat ditimbang setiap bulan (Profil Kesehatan Indonesia 2024) | Rata-rata bulanan 80,96% dari sasaran (S 15.940.488; D 12.906.206) — selisih ±3,03 juta anak/bulan yang tidak tercatat ditimbang, dengan sebaran timpang antarprovinsi | Angka SKDN tidak menyebut nama anak/alasan/rumah. SigapBalita mengubahnya menjadi daftar kunjungan terprioritas per anak, per RT |
| Skala jaringan (Renstra Kemenkes, Permenkes No. 12/2025) | 304.282 Posyandu bidang kesehatan, 1.415.919 kader (2024); 178.799 Posyandu sudah melayani seluruh siklus hidup | Tugas pasca-hari-buka tidak bisa dikerjakan manual oleh >1,4 juta relawan untuk seluruh siklus hidup — daftar kerja jadi dan brief per rumah tangga mengurangi beban audit register |
| Alur resmi menuntut kunjungan rumah, praktiknya sering tidak jalan (Pedoman Kerja Puskesmas Klaster Manajemen Kemenkes; studi kualitatif kader Puskesmas Binaus, Kab. TTS) | Pedoman mewajibkan kader mengidentifikasi *missing services* lewat kunjungan rumah + evaluasi mingguan; studi Binaus (19 informan) menemukan kader umumnya tidak menilai hasil, tidak merencanakan bulan berikutnya, dan tidak melakukan kunjungan rumah | SigapBalita menyediakan alat penyusunan daftar yang tidak disediakan pedoman: pindai → antrean beralasan → approval bidan → tugas kader → evaluasi — satu siklus, tanpa aplikasi orang tua |
| Imunisasi dasar lengkap jauh dari target (BPS Susenas Maret 2024; Strategi Imunisasi Nasional 2025–2029) | 63,69% anak 12–23 bulan vs target RPJMN 90%; dokumen strategi mencatat selisih cakupan laporan digital vs manual 15–30% | Imunisasi terlewat dari catatan sumber masuk antrean yang sama dengan absen timbang/berat tidak naik, masing-masing dengan alasan satu kalimat |
| Masalah gizi tetap besar (SSGI 2024) | Stunting 19,8% (±4,48 juta balita), wasting 7,4%, underweight 16,8%; ±50% balita stunting terkonsentrasi di 6 provinsi; target RPJMN 14,2% pada 2029 | Penimbangan rutin adalah jalur resmi deteksi dini; produk **tidak** mengklaim menurunkan stunting — klaimnya proses: layanan terlewat terdeteksi per anak, terkunjungi, dan loop-nya tertutup |
| Intervensi kader/komunitas punya bukti, *growth monitoring* sendiri belum (Cochrane LHW; Cochrane GMP 2023) | Dukungan kader cenderung meningkatkan imunisasi anak sampai tuntas (RR 1,22); bukti GMP berdiri sendiri masih terbatas/tidak pasti | Karena itu agen hanya memindai *missing services* deterministik dan mengorkestrasi kerja kader+bidan (HITL) — bukan mesin diagnosis/klasifikasi gizi baru |

**Framework yang mengikat alur di atas:** Kemenkes — ILP/Pedoman Kerja Puskesmas Klaster Manajemen (evaluasi cakupan → Posyandu → kunjungan rumah *missing services* → evaluasi mingguan), 25 Keterampilan Dasar Kader + SAJI, SKDN, Buku KIA 2024, Permenkes No. 2/2020 (Standar Antropometri Anak); otoritas bidan dari UU No. 4/2019 tentang Kebidanan + Kepmenkes No. 320/2020 (Standar Profesi Bidan). WHO/ICM dipakai sebagai legitimasi global pendamping (ICM Essential Competencies for Midwifery Practice; WHO Framework for Action to Strengthen Midwifery Education; pedoman WHO program kader kesehatan masyarakat), bukan SOP operasional Indonesia. Kemnaker (SKKNI) tidak dipakai sebagai framework alur layanan — ranahnya pelatihan/sertifikasi kerja, bukan kewenangan klinis bidan/kader.

## 1. Definisi Fokus Tunggal

- **Pelanggan Utama:** Bidan penanggung jawab Posyandu/Pustu (pembina wilayah) yang bertanggung jawab atas cakupan layanan balita di wilayah binaannya.
- **Pengguna Lapangan Utama:** Kader Posyandu pelaksana kunjungan rumah.
- **Masalah Utama:** Data pencatatan balita sudah ada (register/KMS, ASIK, e-PPGBM), tetapi tidak berubah menjadi daftar kerja kunjungan rumah yang terprioritas — bidan dan kader harus menyusun sendiri siapa yang belum datang, siapa yang beratnya tidak naik, dan imunisasinya tertinggal, dari data yang tersebar. Akibatnya kunjungan rumah yang diwajibkan kerangka Integrasi Layanan Primer (ILP) berjalan reaktif dan tidak merata, sementara masalah SKDN (misalnya D/S rendah) terlihat di laporan bulanan tetapi tidak tertindaklanjuti per anak.

**Analogi pola (bukan nama penyakitnya):** seperti PMO pada TB, kader adalah manusia lapangan yang dipercaya keluarga dan tidak bisa digantikan perangkat lunak — dialah yang berkunjung, mengamati, dan mengedukasi. Agen berperan sebagai *back-office worker*: menyusun daftar kunjungan, menyiapkan konteks per rumah tangga, dan mengingatkan. Bidan memegang otoritas validasi klinis dan rujukan.

## 2. Anatomi Masalah

### A. Data agregat ada, daftar kerja per anak tidak ada

Pemantauan pertumbuhan balita di Posyandu diringkas dalam SKDN: **S** = seluruh balita di wilayah, **K** = balita terdaftar dan memiliki KMS, **D** = balita yang datang ditimbang bulan ini, **N** = balita yang ditimbang dan beratnya naik. Rasio turunannya — D/S (partisipasi), D/K (kesinambungan), N/D (kecenderungan status gizi) — menunjukkan masalah pada level posyandu. Tetapi angka agregat itu tidak menyebut nama anak, alasan, dan rumah mana yang harus dikunjungi minggu ini. Anak yang tidak naik timbangannya, yang dua bulan tidak datang, dan yang imunisasinya tertinggal tersebar di catatan yang berbeda (Buku KIA/KMS, register, ASIK untuk imunisasi, e-PPGBM untuk gizi).

### B. Kunjungan rumah adalah kewajiban kerangka ILP, tetapi perencanaannya manual

Pedoman kerja puskesmas klaster manajemen Kemenkes menempatkan kunjungan rumah kader sebagai mekanisme resmi: puskesmas mengevaluasi cakupan per wilayah → diteruskan ke unit desa/Posyandu → kader menindaklanjuti dengan kunjungan rumah → hasil dievaluasi mingguan. Saat kunjungan, kader memeriksa catatan *home based record* (Buku KIA) dan mengidentifikasi *missing services*, ketidakpatuhan layanan, dan tanda bahaya. Artinya daftar kunjungan memang harus disusun — tetapi pedoman tidak menyediakan alat untuk menyusunnya dari data. Praktiknya, penyusunan daftar bergantung pada ingatan kader dan kedekatan rumah.

### C. Kapasitas kader sangat beragam

Kader adalah relawan masyarakat dengan 25 keterampilan dasar posyandu dalam kerangka ILP, dengan tingkat kecakapan berbeda (Purwa/Madya/Utama) dan pelatihan yang belum merata. Beban mereka melebar dari layanan balita ke seluruh siklus hidup, sementara waktu kunjungan rumah bersaing dengan pekerjaan lain. Daftar prioritas yang jelas dan konteks per rumah tangga mengurangi beban pengambilan keputusan di lapangan — kader tidak perlu mengaudit seluruh register untuk memutuskan rumah mana yang didahulukan.

### D. Sinyal yang bisa ditindaklanjuti bersifat deterministik, bukan diagnosis

Permasalahan yang ingin dideteksi sistem dibatasi pada layanan yang terlewat dan terukur dari catatan, bukan diagnosis klinis:

- Balita terdaftar yang tidak datang/ditimbang pada bulan berjalan, terutama bila absen beruntun.
- Balita yang ditimbang tetapi beratnya tidak naik dibanding penimbangan sebelumnya di posyandu.
- Imunisasi yang jatuh tempo/terlewat menurut catatan ASIK.
- Status gizi dari sumber data (misalnya berada di bawah garis merah pada KMS) — dipakai sebagai penanda untuk diverifikasi bidan, bukan label diagnosis dari sistem.
- Laporan tanda bahaya atau masalah dari kader/ibu saat kunjungan — selalu diteruskan sebagai eskalasi ke bidan, tidak dinilai oleh agen.

### E. Bukti Publik: Masalah Ini Nyata dan Terukur

Patokan pembuktian saat ini adalah data dan dokumen publik resmi — bukan asumsi tim. Angka-angka berikut sengaja dikutip dengan batasannya agar tidak melebihi bukti.

**1. Sekitar 19% sasaran balita tidak tercatat ditimbang dalam rata-rata bulanan (Profil Kesehatan Indonesia 2024).** Kemenkes melaporkan persentase rata-rata balita yang ditimbang per bulan tahun 2024 sebesar **80,96%**, dengan sasaran 15.940.488 balita (S) dan yang ditimbang 12.906.206 (D) pada Lampiran 47. Artinya ada selisih sekitar 19 poin persen antara sasaran dan realisasi penimbangan bulanan — dan sebarannya sangat timpang antarprovinsi (tertinggi Gorontalo 93,33%; terendah Papua Pegunungan 20,72%). Angka ini adalah rata-rata bulanan dari data rutin administrasi, bukan jumlah anak yang tidak pernah ditimbang — tetapi justru karena itu ia menunjukkan pekerjaan tindak lanjut yang harus dilakukan setiap bulan di setiap posyandu, bukan kejadian langka.

**2. Masalah gizi yang dipantau posyandu masih besar (SSGI 2024).** Prevalensi stunting balita turun dari 21,5% (2023) menjadi **19,8% (2024)**, dengan wasting 7,4% dan underweight 16,8%. Sekitar separuh balita stunting (±2,3 juta anak) terkonsentrasi di enam provinsi, dan target RPJMN adalah 14,2% pada 2029. Tren membaik tidak menghilangkan beban kasusnya — deteksi dini lewat penimbangan rutin adalah jalur resmi untuk menemukan masalah pertumbuhan sebelum menjadi stunting berat.

**3. Imunisasi dasar lengkap masih jauh dari target menurut survei (BPS, Susenas Maret 2024).** Hanya **63,69%** anak usia 12–23 bulan yang memperoleh imunisasi dasar lengkap, terhadap target RPJMN 2024 sebesar 90%. Angka survei ini berbeda dari data administrasi Kemenkes (indikator kinerja IDL 95,3% pada 2024), dan dokumen Strategi Imunisasi Nasional 2025–2029 sendiri mencatat perbedaan cakupan laporan digital vs manual sebesar 15–30% — bukti tambahan bahwa data imunisasi dan data posyandu berjalan terpisah dan tidak otomatis menghasilkan daftar anak yang tertinggal.

**4. Alur resmi menuntut kunjungan rumah, tetapi studi lapangan menemukan tugas pasca-posyandu sering tidak berjalan.** Pedoman Kemenkes mewajibkan kader mengidentifikasi *missing services* lewat kunjungan rumah dan mengevaluasi hasilnya mingguan (bagian 2B di atas). Studi kualitatif kader di Puskesmas Binaus (19 informan) menemukan kader umumnya menjalankan tugas sebelum dan saat hari buka, tetapi **tidak menilai/mengevaluasi hasil, tidak merencanakan bulan berikutnya, dan tidak melakukan kunjungan rumah**. Studi lain pada kader posyandu melaporkan hambatan yang konsisten: beban kerja bertambah, pencatatan ganda kertas-plus-digital, literasi digital rendah, dan pelatihan yang terlalu teoritis.

**5. Alasan ibu tidak datang bersifat operasional dan bisa ditindaklanjuti.** Studi-studi lokal di jurnal keperawatan/kesehatan masyarakat secara berulang menemukan penyebab yang sama: jam posyandu bertabrakan dengan pekerjaan, jarak dan tidak ada yang mengantar, anak sedang sakit, lupa jadwal, perubahan jadwal yang tidak terinformasikan, serta anggapan posyandu "hanya menimbang". Sebagian besar alasan ini adalah masalah informasi dan penjadwalan — jenis masalah yang memang bisa dikerjakan daftar kunjungan + pengingat, bukan semata-mata masalah pengetahuan gizi.

**Batas klaim yang jujur:** bukti intervensi untuk *growth monitoring* yang berdiri sendiri masih lemah/tidak pasti (Cochrane 2023: *limited and uncertain evidence*), sedangkan bukti untuk worker kesehatan masyarakat yang melakukan kunjungan dan engagement komunitas lebih kuat (Cochrane lay health worker: kemungkinan meningkatkan imunisasi anak sampai tuntas, RR 1,22; meta-analisis community engagement: efek kecil positif pada cakupan imunisasi lengkap). Karena itu produk ini **tidak mengklaim menurunkan stunting dari software**. Klaim yang dibuktikan dalam demo adalah hasil prosesnya: daftar layanan terlewat yang lengkap dari data, waktu yang dibutuhkan untuk menyusunnya, kunjungan yang benar-benar selesai, dan status anak terlewat yang teratasi/terjadwal — outcome antropometri jangka panjang adalah dampak program, bukan janji produk.

### F. Kenapa Aktor Bertindak Seperti Itu — dan di Titik Mana Alur Dipotong

"Pelanggaran" dalam konteks ini bukan pelanggaran aturan oleh warga, melainkan **layanan yang terlewat karena tenggatnya lewat tanpa kejadian tercatat** (tidak ditimbang bulan ini, imunisasi jatuh tempo tidak diberikan, berat tidak naik tanpa tindak lanjut). Sistem tidak memutus akses siapa pun — ia memotong alur keterlambatan itu sesegera mungkin setelah tenggat lewat, dengan eskalasi proporsional.

**Mengapa ibu tidak datang / terlambat:** biaya kehadiran bersifat segera dan nyata (jam posyandu bertabrakan dengan pekerjaan, jarak, tidak ada yang mengantar, anak sedang tidur/sakit), sedangkan manfaatnya jauh dan tidak kasatmata (grafik pertumbuhan yang "baik-baik saja" tidak terasa mendesak). Ditambah faktor informasi: lupa jadwal, perubahan jadwal tak terinformasikan, dan anggapan posyandu "cuma menimbang" atau imunisasi sudah lengkap sehingga kunjungan berikutnya tidak perlu. Perilaku ini rasional terhadap insentifnya — pengingat yang datang sebelum hari-H dan pilihan jadwal yang fleksibel lebih tepat daripada edukasi gizi generik.

**Mengapa kader tidak menindaklanjuti:** tugas pasca-hari-buka (menilai hasil, merencanakan bulan berikutnya, kunjungan rumah) adalah pekerjaan tambahan di luar hari buka yang tidak terlihat oleh sistem mana pun, dikerjakan relawan dengan beban peran ganda dan pencatatan ganda kertas–digital. Tanpa daftar nama yang sudah jadi, kader harus mengaudit register sendiri — pekerjaan yang kalah oleh waktu. Kader cenderung mengunjungi rumah yang mudah dan dikenal, bukan yang paling membutuhkan.

**Mengapa bidan terlambat tahu:** bidan menerima laporan agregat (SKDN) bulanan dari banyak posyandu; ketika D/S terlihat turun, laporan itu sudah tidak menyebut anak mana yang harus dicari. Supervisi menjadi reaktif berbasis angka, bukan berbasis daftar nama.

**Tangga titik potong (intervensi berjenjang, dari yang paling ringan):**

1. **Sebelum tenggat:** pengingat jadwal posyandu/imunisasi ke orang tua dengan template yang sudah disetujui bidan, berisi pilihan nyata (datang hari-H atau dibantu penjadwalan ulang).
2. **Hari-H lewat, anak absen:** flag dibuat di hari yang sama (bukan menunggu rekap bulanan) → pesan personal kader, bukan broadcast.
3. **Absen beruntun / berat tidak naik / imunisasi terlewat:** masuk antrean kunjungan rumah terprioritas untuk approval bidan — inilah titik potong utama produk.
4. **Kunjungan gagal / masalah menetap:** eskalasi ke bidan (telepon kunjungan, penjadwalan ke pustu/puskesmas, rujukan) — diputuskan manusia, agen hanya menyiapkan paketnya.
5. **Tanda bahaya dari laporan kader/ibu:** jalur cepat terpisah dari antrean prioritas — langsung ke bidan, tidak menunggu giliran mingguan.

Ukuran keberhasilan titik potong bersifat proses dan terukur dalam demo: waktu dari tenggat terlewat → flag pertama, proporsi anak terlewat yang terkunjungi dalam 14 hari, dan proporsi yang statusnya tertangani/terjadwal ulang.

### G. Prinsip Integrasi Mendalam dan Low-Effort

Sistem harus menempel pada kebiasaan yang sudah ada, bukan meminta aktor mengubahnya ("user tidak sadar dibantu sistem"):

- **Ibu:** tidak ada aplikasi baru dan tidak ada formulir. Satu-satunya kontak adalah pesan WA dari nomor kader yang sudah dikenal, berbahasa polos, tanpa label penyakit, berisi satu pilihan yang bisa dibalas singkat (datang / dijadwal ulang). Keluarga tanpa smartphone tetap terjangkau lewat kunjungan kader.
- **Kader:** tidak ada pencatatan ganda. Data dibaca dari ekspor yang sudah ada; tugas datang sebagai daftar per RT dengan konteks per rumah tangga yang sudah terisi; hasil kunjungan cukup tiga ketukan (ditemui/tidak, anak akan dibawa, masalah yang ditemukan) dan antrean tersinkron saat ada sinyal. Checklist kunjungan memakai format SAJI (Salam, Ajak bicara, Jelaskan dan bantu, Ingatkan) yang memang diajarkan Kemenkes.
- **Bidan:** cukup membuka satu layar antrean mingguan dan menyetujui/menunda dengan alasan — sistem yang menyaring, bukan bidan yang mengaudit register.
- **Di balik layar (deep integration):** pencocokan identitas anak lintas sumber memakai kunci alias posyandu + tanggal lahir (bukan NIK di MVP), validasi baris yang gagal impor dilaporkan apa adanya tanpa menggagalkan seluruh impor, penugasan tugas bersifat idempotent (tidak terkirim ganda), dan hasil kunjungan dapat diekspor kembali ke format sumber.

Batas integrasi yang jujur untuk lomba: impor/ekspor CSV dan gateway WA **simulasi** — bukan koneksi API ASIK/SatuSehat langsung. Kedalaman integrasinya dibuktikan pada alur kerjanya (tanpa input ulang, tanpa aplikasi baru bagi ibu), sementara koneksi API dicantumkan sebagai peta jalan pasca-kompetisi, bukan klaim produk.

Kriteria "flawless" untuk demo: impor dengan baris buruk tetap menampilkan daftar terlewat (baris bermasalah dilaporkan, bukan crash), skor prioritas selalu bisa dijelaskan dalam satu kalimat per anak, dan tidak ada aksi keluar (tugas kader, pesan, rujukan) yang berjalan tanpa jejak approval dan audit.

### H. Cara Menjaga Ibu Tetap Datang — Per Segmen Hambatan

Retensi ibu tidak dikejar dengan satu pesan untuk semua orang. Setiap alasan tidak datang yang tercatat (dari balasan WA dan outcome kunjungan kader) dipetakan ke intervensi yang berbeda:

| Segmen hambatan | Intervensi konkret | Yang dilakukan sistem |
| --- | --- | --- |
| Bertabrakan jam kerja | Pilihan jadwal nyata: hari buka posyandu, sesi pustu alternatif, atau kunjungan kader di luar jam kerja; pengingat malam sebelumnya, bukan pagi harinya | Preferensi waktu ibu dicatat kader sekali di awal; tawaran reschedule selalu berisi pilihan, bukan sekadar imbauan |
| Jarak / tidak ada pengantar | Koordinasi berangkat bareng tetangga satu dasawisma; pengingat juga dapat ditujukan (seizin ibu) ke anggota keluarga yang mengantar | Kelompok dasawisma sudah menjadi unit penugasan kader — pengingat dikelompokkan per dasawisma |
| Lupa jadwal | Rangkaian pengingat personal dari kader yang dikenal: H-2, H-1, dan hari-H; memakai nama anak dan bulan terakhirnya datang | Template disetujui bidan; balasan satu angka (1 = kunjungan, 2 = posyandu) tanpa aplikasi |
| Anak sakit/tidur siang | Reschedule dalam minggu yang sama (bukan menunggu bulan depan); kader mengonfirmasi kondisi anak lewat kunjungan bila perlu | Status *reschedule* dengan tanggal baru terpantau bidan sampai benar-benar datang |
| "Imunisasi sudah lengkap, tidak perlu datang" | Umpan balik pertumbuhan yang terlihat: grafik KMS dijelaskan kader dalam bahasa polos + info layanan bulan ini (vitamin A, ukur tinggi, imunisasi lanjutan) | Brief kunjungan dan pesan pasca-kunjungan selalu merujuk bulan ini, bukan materi edukasi generik |
| Pengalaman buruk (antre lama, jadwal berubah mendadak) | Estimasi antrean, kepastian jadwal, dan jadwal ulang mudah; perubahan jadwal hari buka selalu disertai pemberitahuan personal | Agregat alasan absen ditampilkan ke bidan agar akar masalah layanan (jam buka, antrean) bisa diubah, bukan hanya ibunya yang diingatkan |

Prinsip yang mengikat semuanya:

- **Tidak ada hukuman, ranking publik, atau label pada ibu/anak.** Anak yang paling sering terlewat justru paling didahulukan; daftar kunjungan tidak pernah dipublikasikan.
- **Orang tua selalu ditawari pilihan, bukan diperintah** — dua opsi konkret lebih efektif daripada imbauan "jangan lupa datang".
- **Orang tua yang mengantar dilibatkan seizin ibu** (ayah/nenek) karena keputusan berangkat sering bukan keputusan ibu sendirian.
- **Setelah kunjungan berhasil, loop diberi penutup positif:** terima kasih kader keesokan harinya + tanggal kunjungan berikutnya disebutkan sekaligus, sehingga kunjungan pertama menjadi jangkar habit bulanan berikutnya.
- **Ukurannya proses, bukan kepatuhan:** D/S bulanan posyandu, proporsi ibu dengan ≥3 kunjungan beruntun, waktu dari absen → tracer pertama, dan sebaran alasan absen yang teratasi dalam 14 hari. Alasan yang menumpuk pada satu segmen (misalnya jam kerja) adalah sinyal untuk bidan mengubah layanan — bukan untuk menyalahkan ibu.

## 3. Peta Kompetitor & Celah Diferensiasi

| Pemain | Kekuatan Utama | Yang Tidak/Belum Dilakukan (dari halaman resmi yang diakses) |
| --- | --- | --- |
| ASIK (Kemenkes) | Sistem pencatatan nasional layanan di luar gedung (termasuk imunisasi & balita), alur data PWS; kader mencatat layanan luar gedung via ASIK/WhatsApp | Fokus pencatatan & pelaporan; tidak menyusun antrean kunjungan rumah terprioritas per anak dari lintas sumber |
| e-PPGBM | Pencatatan dan pelaporan gizi berbasis masyarakat; data SKDN | Agregat program; bukan daftar kerja kunjungan per rumah tangga |
| Saga Sehat | Pengukuran digital (timbangan/tinggi terhubung), analisis pertumbuhan standar WHO, KMS digital, ekspor/impor CSV ke e-PPGBM | Kuat di pengukuran di hari buka; tidak ada orkestrasi tindak lanjut kunjungan rumah antar-hari-buka |
| KaderKita | Screening posyandu & kunjungan rumah (formulir dari kartu bantu Kemenkes), mode offline, rekomendasi hasil pelayanan | Mendukung pencatatan satu kunjungan; belum ditemukan penyusunan prioritas lintas anak dari gabungan data timbang+imunisasi+gizi, pengelompokan wilayah tugas kader, dan loop approval bidan |

**Posisi produk:** lapisan tindak lanjut di atas sistem pencatatan eksisting — membaca ekspor data (CSV/Excel) dari ASIK/e-PPGBM/register, menghasilkan antrean kunjungan, dan mengekspor hasil kunjungan kembali. Bukan aplikasi pencatatan kedua.

## 4. Arsitektur Solusi: Agen + HITL

**Prinsip eksekusi lomba (dikunci): satu framework end-to-end yang bekerja tanpa cacat, bukan banyak fitur.** Satu-satunya alur produk adalah: impor data → pindai layanan terlewat → antrean kunjungan beralasan → approval bidan → tugas kader → hasil kunjungan → ringkasan evaluasi. Di luar alur itu tidak dibangun: tidak ada chatbot tanya-jawab bebas, tidak ada aplikasi orang tua terpisah (pengingat memakai template WA simulasi), tidak ada klaim integrasi API ASIK (impor/ekspor CSV), tidak ada mesin klasifikasi gizi baru — status gizi memakai kategori dari sumber data sesuai Permenkes No. 2/2020 tentang Standar Antropometri Anak, dan agen hanya menandai untuk diverifikasi bidan. Konsekuensi desainnya: antarmuka dua peran saja (bidan pada tampilan antrean & approval; kader pada daftar tugas lapangan yang besar, sederhana, dan berkontras tinggi), bahasa polos, dan satu layar demo yang utuh.

### Peran Agen Otonom (Multi-Step Tool Calling)

- **`import_source_exports(files)`** — Mengimpor ekspor data balita (CSV/Excel menyerupai format ASIK/e-PPGBM/register) dan menormalkannya menjadi tabel anak, penimbangan, dan imunisasi.
- **`scan_missing_services()`** — Menghitung per anak layanan yang terlewat: absen penimbangan bulan berjalan/beruntun, berat tidak naik dari penimbangan sebelumnya, imunisasi jatuh tempo berdasarkan usia dan catatan, serta status penanda dari sumber data. Setiap tanda dilengkapi alasan yang bisa dibaca manusia.
- **`build_home_visit_queue()`** — Menyusun antrean kunjungan rumah yang dikelompokkan per dusun/RT, diurutkan dengan skor prioritas yang transparan (aturan poin yang ditampilkan), dan mengusulkan penugasan ke kader sesuai wilayahnya.
- **`draft_household_brief(task_id)`** — Menyiapkan konteks kunjungan per rumah tangga: alasan kunjungan, riwayat penimbangan terakhir, imunisasi yang tertinggal, dan daftar periksa konseling (bawa Buku KIA, jadwal imunisasi kejar, MPASI sesuai usia) — tanpa kesimpulan diagnosis.
- **`request_midwife_approval(queue_id)`** — Mengunci antrean pada status antrean persetujuan bidan, dengan penanda risiko yang wajib diverifikasi (misalnya penanda status gizi dari sumber, laporan tanda bahaya, anak yang sudah beberapa kali terlewat).
- **`dispatch_approved_tasks(queue_id)`** — Setelah disetujui, mengirim daftar tugas ke kader (simulasi notifikasi/WA) dan pengingat netral ke orang tua; hasil kunjungan yang dilaporkan kader dicatat untuk evaluasi minggu berikutnya dan disimpan sebagai audit.

### Gerbang Human-in-the-Loop (Guardrail)

Agen tidak mengunjungi rumah, tidak mengukur anak, tidak mendiagnosis, dan tidak memutuskan rujukan. Bidan wajib menyetujui:

1. **Antrean kunjungan final** — kader menerima tugas hanya dari antrean yang disetujui bidan.
2. **Rujukan ke puskesmas** — anak dengan penanda status gizi dari sumber data atau laporan tanda bahaya diteruskan atas keputusan bidan/dokter, bukan skor agen.
3. **Intervensi lanjutan** (misalnya usulan PMT atau imunisasi kejar) — agen hanya menandai kandidat, kelayakan diputuskan bidan.
4. **Perubahan prioritas** — kader/bidan dapat menurunkan atau menunda tugas dengan alasan tercatat; alasan itu menjadi data evaluasi.

Pengingat rutin ber-template yang sudah disetujui bidan boleh berjalan otomatis; measurement di rumah (bila dilakukan kader) selalu diverifikasi ulang pada hari buka posyandu.

## 5. Flow User End-to-End & Rancangan Engineering

### 5.1 Aktor dan batas perannya

| Aktor | Masuk lewat | Pekerjaan dalam satu siklus | Tidak dilakukan |
| --- | --- | --- | --- |
| **Bidan penanggung jawab** (pelanggan utama) | Web dashboard posyandu | Mengimpor data bulan berjalan, memeriksa hasil pindaian, menyetujui/menunda antrean dan kandidat rujukan, mengevaluasi hasil kunjungan | Tidak mengaudit register anak-per-anak secara manual |
| **Kader** (pengguna lapangan) | Web mobile daftar tugas | Menerima tugas per RT, membuka brief rumah tangga, melakukan kunjungan (SAJI), mencatat hasil dalam tiga ketukan | Tidak mengukur/mendiagnosis untuk klasifikasi gizi; pengukuran verifikasi tetap di hari buka |
| **Orang tua/wali** | Pesan WA dari nomor kader | Memilih datang ke posyandu/pustu atau menerima kunjungan; tidak ada aplikasi/login | Tidak mengisi formulir apa pun |
| **Agen AI** | Di dalam server | Mengimpor-menormalkan data, memindai layanan terlewat, menyusun antrean beralasan, menyiapkan brief, membuat ringkasan evaluasi | Tidak menyetujui antreannya sendiri, tidak mengontak warga tanpa template yang sudah disetujui, tidak memberi nasihat klinis |

Siklusnya bulanan mengikuti hari buka posyandu — bukan aplikasi real-time. Inilah yang membuat scope-nya kecil dan bisa flawless: satu siklus, dua peran layar (bidan + kader), nol aplikasi orang tua.

### 5.2 Flow per tahap (dengan state-nya)

**Tahap 0 — Penyiapan (sekali, dalam demo sudah terisi seed):** bidan membuat satu workspace posyandu, mendaftarkan kader beserta wilayah RT-nya, dan menyetujui template pesan pengingat. Aturan ambang (bulan absen yang memicu flag, kapasitas kunjungan kader per minggu) memakai nilai bawaan yang dapat diubah bidan.

**Tahap 1 — Impor data (`ImportRun: UPLOADED → VALIDATING → IMPORTED`)**
<<<<<<<< HEAD:docs/fondasi-posyandu.md
Bidan mengunggah ekspor CSV/XLSX bulan berjalan sesudah hari buka. Sistem memetakan kolom, memvalidasi per baris (tanggal, angka berat/tinggi yang masuk akal, anak ganda), dan menampilkan laporan: baris diterima, baris ditolak beserta alasannya. Baris buruk **tidak** menggagalkan impor dan tidak hilang diam-diam — bidan memperbaikinya di sumber atau menandainya dilewati. Hanya setelah bidan menekan "konfirmasi impor" data masuk snapshot periode itu. Onboarding data mengikuti format resmi publik — register bayi/balita Posyandu (Format 2: identitas, dasawisma, berat bulanan berkode N/T/O/B/BGM), kohort balita, variabel individu e-PPGBM, dan imunisasi ASIK/Buku KIA 2024 — yang di-MVP-kan menjadi tiga file tidy (`children`, `measurements`, `immunizations`); contoh sintetisnya ada di [`sample-data/`](../sample-data/README.md). **OCR/STT bukan jalur utama onboarding:** OCR tulisan tangan pada register kertas lebar tidak realistis untuk standar flawless (paling jauh pembantu untuk register cetak dengan koreksi manusia per sel), dan STT rawan salah untuk nama/tanggal/angka anak — keduanya adalah fase 2 opsional (STT paling masuk akal untuk catatan outcome kader, bukan pendaftaran anak). Input manual hanya untuk anak baru di luar ekspor.
========
Bidan mengunggah ekspor CSV/XLSX bulan berjalan sesudah hari buka. Sistem memetakan kolom, memvalidasi per baris (tanggal, angka berat/tinggi yang masuk akal, anak ganda), dan menampilkan laporan: baris diterima, baris ditolak beserta alasannya. Baris buruk **tidak** menggagalkan impor dan tidak hilang diam-diam — bidan memperbaikinya di sumber atau menandainya dilewati. Hanya setelah bidan menekan "konfirmasi impor" data masuk snapshot periode itu. Onboarding data mengikuti format resmi publik — register bayi/balita Posyandu (Format 2: identitas, dasawisma, berat bulanan berkode N/T/O/B/BGM), kohort balita, variabel individu e-PPGBM, dan imunisasi ASIK/Buku KIA 2024 — yang di-MVP-kan menjadi tiga file tidy (`children`, `measurements`, `immunizations`); contoh sintetisnya ada di [`sample-data/`](../../sample-data/README.md). **OCR/STT bukan jalur utama onboarding:** OCR tulisan tangan pada register kertas lebar tidak realistis untuk standar flawless (paling jauh pembantu untuk register cetak dengan koreksi manusia per sel), dan STT rawan salah untuk nama/tanggal/angka anak — keduanya adalah fase 2 opsional (STT paling masuk akal untuk catatan outcome kader, bukan pendaftaran anak). Input manual hanya untuk anak baru di luar ekspor.
>>>>>>>> origin/docs/konsolidasi-scope:docs/arsip/fondasi-posyandu.md

**Tahap 2 — Pindaian agen (`AgentRun`)**
Agen menjalankan scanner deterministik: per anak dihitung absen bulan ini/beruntun, berat tidak naik dibanding penimbangan posyandu sebelumnya, imunisasi jatuh tempo menurut catatan sumber, dan penanda status dari sumber. Outputnya dua hal: (a) ringkasan SKDN periode ini (S/K/D/N dan rasio D/S, N/D) untuk konteks bidan; (b) daftar kandidat kunjungan, masing-masing dengan alasan terbaca satu kalimat dan skor prioritas berbasis aturan poin yang ditampilkan apa adanya (misalnya absen bulan berjalan +20, absen ≥2 bulan +30, berat tidak naik +25, imunisasi terlewat +25, usia <12 bulan +10; laporan tanda bahaya tidak masuk skor — jalurnya eskalasi langsung).

**Tahap 3 — Review & approval bidan (`VisitTask: DRAFT → PENDING_MIDWIFE_APPROVAL`)**
Bidan membuka antrean yang sudah dikelompokkan per RT dan diusulkan kadernya. Per anak ia dapat: menyetujui, menunda (wajib alasan), atau mengeluarkan dari antrean (alasan tercatat). Kandidat rujukan (dari penanda sumber/laporan tanda bahaya) disetujui **terpisah** dari tugas kunjungan agar keputusan klinis tidak tenggelam dalam daftar tugas. Tidak ada tugas yang terkirim sebelum tahap ini selesai per item.

**Tahap 4 — Pengiriman (`VisitTask: APPROVED → ASSIGNED`)**
Sistem mengirim daftar tugas ke kader (tampilan mobile + pesan simulasi WA) dan pesan netral ke orang tua: ajakan kunjungan kader atau datang ke posyandu/pustu pada jadwal alternatif. Pengiriman bersifat idempotent — menjalankan ulang tidak menggandakan pesan. Respons orang tua (dikonfirmasi/ubah jadwal/tidak merespons) tampil di inbox bidan/kader pada demo; tanpa respons, tugas kader tetap berjalan sebagai kunjungan biasa.

**Tahap 5 — Kunjungan kader (`VisitTask: IN_PROGRESS → COMPLETED/RESCHEDULED/ESCALATED`)**
Kader membuka brief per rumah tangga (alasan, riwayat terakhir, imunisasi tertinggal, daftar periksa SAJI) dan mencatat hasil dengan kode terstruktur: *anak ditemui — akan dibawa ke posyandu/pustu*, *imunisasi perlu dijadwalkan*, *ada masalah/tanda bahaya* (→ eskalasi bidan hari itu juga), *rumah kosong*, *pindah*, *menolak*, *anak sakit*. Catatan dibuat offline-first di perangkat (tersimpan lokal, tersinkron saat sinyal kembali pada implementasi penuh; pada MVP cukup antrian kirim yang terlihat jelas). Kader tidak mencatat klasifikasi gizi baru.

**Tahap 6 — Evaluasi & penutupan siklus (`VisitTask: COMPLETED → CLOSED`)**
Bidan melihat ringkasan: terpenuhi, terjadwal ulang, belum teratasi >7 hari, rujukan terkirim. Ringkasan teks mingguan disusun agen dari data kunjungan (bukan dari opini model). Bidan menutup siklus; hasil kunjungan diekspor CSV untuk dicatat kembali ke sistem sumber. Bulan berikutnya impor baru menimpa snapshot — anak yang statusnya selesai tidak muncul lagi di antrean.

```mermaid
flowchart LR
    subgraph Pelanggan["Aktor manusia"]
        B[Bidan: impor & approval]
        K[Kader: kunjungan rumah]
        O[Orang tua: terima WA]
    end
    subgraph Sistem["Modular monolith"]
        UI[Tampilan bidan & kader]
        AG[Agent orchestrator<br/>tool calling + trace]
        SVC[Domain services:<br/>impor, pindai, antrean,<br/>approval, dispatch, laporan]
        NT[Notifier adapter<br/>WA simulasi]
        DB[(Postgres)]
    end
    B --> UI --> SVC
    AG --> SVC
    SVC --> DB
    SVC --> NT
    NT --> O
    K --> UI
    SVC --> AG
```

### 5.3 Keputusan engineering

- **Bentuk aplikasi: satu modular monolith ringan di runtime Bun** — server **Elysia** (API di prefix `/api`, validasi TypeBox) menyajikan sekaligus hasil build frontend **SolidJS SPA** (Vite, CSS custom sesuai token desain FigCraft) dari origin yang sama; akses API dari client memakai **Eden Treaty** agar kontrak client–server selalu type-safe tanpa code generation. Database demo **SQLite embedded (`bun:sqlite`)** agar clone-and-run tanpa layanan eksternal; DDL PostgreSQL yang strukturnya sama ada di `db/schema/` sebagai target produksi, dengan seluruh akses data lewat `repositories/` sehingga pergantian dialect tidak menyentuh services. Satu `Dockerfile` (builder Bun untuk client, runtime Bun untuk server) dideploy sebagai satu container always-on (Fly.io/Railway, dipilih saat build dimulai) dengan healthcheck — menggantikan deployment terpisah frontend/serverless yang berisiko cold-start saat juri membuka link. Alasan spesifik untuk lomba: bundle Solid kecil dan tanpa SSR/hydration, startup Elysia/Bun cepat, satu repo untuk proposal dan penilaian kualitas kode, link demo aktif sampai masa final, dan cukup untuk skala satu posyandu sampai ribuan baris. Tidak ada microservice, antrean pesan, cache terpisah, atau SolidStart/SSR pada MVP.
- **Risiko stack dan mitigasinya:** ekosistem Solid/Elysia lebih kecil daripada React/Next.js dan beberapa library Node tidak ramah Bun. Mitigasi: (1) semua domain services adalah TypeScript murni tanpa API khusus Bun — hanya entry server dan static serving yang memakai Bun; (2) library dipilih yang kompatibel Bun (Drizzle, `postgres.js`, PapaParse untuk CSV); (3) spike wajib 1–2 hari di awal — login, daftar antrean, approval bidan, dan pencatatan outcome kader harus jalan sebelum fitur lain — bila spike gagal karena tim belum nyaman, keputusan stack diganti **sebelum** build utama, bukan di tengah jalan; (4) build produksi diuji persis seperti deployment (container), bukan hanya mode dev.
- **Inti deterministik, LLM sebagai orkestrator:** aturan pindaian, skor prioritas, perhitungan SKDN, validasi impor, dan transisi state adalah kode biasa yang diuji unit — bukan tebakan model. LLM hanya: (1) memanggil tools domain di atas dalam loop yang tercatat, (2) merangkum catatan bebas kader menjadi ringkasan, (3) menyusun teks brief dari data terstruktur. Jika provider LLM mati/lambat saat demo final, pipeline deterministik tetap menjalankan langkah yang sama dan trace menandai mode fallback — demo tidak bergantung pada satu panggilan model.
- **Guardrail di server, bukan di prompt:** tool approval hanya bisa dipanggil dengan konteks aktor bidan; tool dispatch menolak queue yang belum `APPROVED`; setiap tool call divalidasi skemanya dan dicatat (`agent_runs`, `tool_calls`) sebelum hasilnya dipakai.
- **Adapter untuk integrasi masa depan:** `SourceFileAdapter` (CSV/XLSX sekarang; API ASIK/SatuSehat nanti) dan `Notifier` (simulasi sekarang; WhatsApp Business API nanti) adalah interface — mengganti keduanya tidak menyentuh domain services.
- **Auth & scoping:** akun demo bidan/kader dibuat seed (tanpa registrasi publik pada MVP); setiap query dibatasi `posyandu_id`; tidak ada NIK/nama lengkap sebagai kunci; audit bersifat append-only.
- **Test yang membuat "flawless" dapat dibuktikan:** (a) unit test aturan pindai untuk kasus tepi — anak baru (<2 penimbangan tidak bisa ditandai "tidak naik"), anak pindah, anak ganda, berat mustahil; (b) contract test impor atas 3 format sampel; (c) satu E2E golden path (impor → approval → kunjungan → ringkasan); (d) uji mode LLM-mati. Tombol "reset demo" mengembalikan seed yang sama untuk juri.

### 5.4 Urutan bangun menuju 6 Januari 2027

| Periode | Hasil yang harus jadi |
| --- | --- |
| Minggu 1 (setelah fondasi dikunci) | Skema data + seed dataset sintetis 1 posyandu; impor CSV dengan laporan kesalahan baris; scanner + ringkasan SKDN |
| Minggu 2 | Antrean bidan + approval + dispatch simulasi; tampilan kader + pencatatan hasil kunjungan |
| Minggu 3 | Ringkasan evaluasi, ekspor hasil, agent trace UI, mode fallback, hardening + E2E |
| Minggu terakhir | Deploy final + uji link sebagai juri, video demo 3 menit, proposal teknis (maks. 10 halaman isi), poster 4:5, README repo; buffer 2 hari sebelum batas 6 Januari 23.59 WIB |

## 6. Fondasi Skema Data MVP

DDL lengkap dan terverifikasi di PostgreSQL lokal ada di [`db/schema/`](../../db/schema/) (8 file SQL per domain). Ringkasannya per domain:

| Domain | Tabel | Kolom / kunci penting |
| --- | --- | --- |
| Workspace | `posyandus` | `id`, nama, desa, puskesmas, `scan_config` (threshold + bobot skor), `message_templates` (template yang disetujui bidan) |
| Workspace | `users` | `posyandu_id`, `role` (`BIDAN`/`KADER`), username unik per posyandu, password hash |
| Workspace | `kader_assignments` | kader ↔ `rt_rw`/`dasawisma` wilayah tugasnya |
| Anak (sumber) | `children` | alias `BAL-xxx` unik per posyandu (**tanpa NIK**), nama operasional, `date_of_birth`, `sex`, `mother_name`, `rt_rw`, `dasawisma`, `has_kia_book`, `birth_weight_kg`, status `ACTIVE/MOVED/DECEASED` |
| Anak (sumber) | `measurements` | `child_id`, `measured_date`, `period_label` (YYYY-MM), `weight_kg`, `height_cm`, `source` (`POSYANDU/ASIK/EPPGBM/MANUAL`), `status_marker_from_source`; unik per anak+tanggal+sumber |
| Anak (sumber) | `immunizations` | `child_id`, `antigen`, `dose_status` (`GIVEN/DUE/MISSED`), `date_given`, `due_date`, `place`; unik per anak+antigen+jatuh tempo |
| Impor | `import_runs` | periode, pengunggah, status (`UPLOADED/VALIDATING/NEEDS_ATTENTION/IMPORTED/REJECTED`), metadata file (tanpa menyimpan file mentah), hitungan diterima/ditolak, konfirmasi bidan |
| Impor | `import_row_errors` | file + nomor baris, payload mentah, kode/pesan error, status resolusi — baris buruk tidak pernah hilang diam-diam |
| Agen | `agent_runs` | pemicu user/sistem, status (`QUEUED/RUNNING/COMPLETED/FALLBACK_COMPLETED/FAILED`), mode (`LLM/DETERMINISTIC_FALLBACK`), provider/model, ringkasan input/output |
| Agen | `tool_calls` | langkah bernomor per run (unik run+step), nama tool, status, input teredaksi, output ringkas, durasi — inilah jejak yang ditampilkan UI |
| Agen | `scan_cycles` | satu siklus per impor (unik), periode, ringkasan SKDN, status approval→dispatch→closed |
| Workflow | `visit_tasks` | `cycle_id`, `child_id`, kader penugasan, `reason_flags` + `priority_score`, status lengkap (`DRAFT→PENDING_MIDWIFE_APPROVAL→APPROVED→ASSIGNED→IN_PROGRESS→COMPLETED/RESCHEDULED/ESCALATED→CLOSED`), approval dengan alasan penundaan, optimistic lock `version`; unik per siklus+anak |
| Workflow | `visit_outcomes` | satu outcome final per tugas (MVP): kode hasil (`VISITED_BRING_CHILD`, `VISITED_IMMUNIZATION_SCHEDULE`, `DANGER_SIGN`, `HOUSE_EMPTY`, `MOVED`, `REFUSED`, `CHILD_SICK`, `RESCHEDULE_PARENT_CHOICE`), `client_mutation_id` unik untuk idempotency sinkronisasi offline kader |
| Workflow | `referrals` | kandidat dari penanda sumber/tanda bahaya, keputusan bidan terpisah dari tugas kunjungan, status sampai `RESOLVED` |
| Workflow | `messages` | outbox dispatch: penerima kader/orang tua, channel `SIMULATED_WHATSAPP`, template, `idempotency_key` unik, status kirim, kode balasan simulasi |
| Audit | `audit_logs` | aktor (`AI_AGENT/MIDWIFE/KADER/SYSTEM`), entitas sasaran, aksi + tool, snapshot payload teredaksi, alasan keputusan; append-only di level aplikasi |

Indeks kunci: measurements per anak+tanggal & per posyandu+periode; imunisasi per anak+status; tugas per kader+status dan per siklus+status. Seluruh tabel operasional memiliki `posyandu_id` (scoping di setiap query), dan penghapusan workspace dipakai hanya oleh seed/reset demo. ERD dan flowchart engineering-nya di halaman kedua file FigCraft `desain-flow-posyandu.figcraft`.

Catatan privasi: NIK tidak disimpan di MVP; identitas memakai alias posyandu dan kontak orang tua dipseudonimkan. Data demo seluruhnya sintetis. Nama anak tetap dibutuhkan kader untuk berkunjung, sehingga aksesnya dibatasi per workspace dan peran — bukan disembunyikan dari kader yang bertugas.

## 7. Jalur Demo 3 Menit (Golden Path)

1. Bidan mengunggah ekspor CSV satu posyandu (sekitar 48 anak, 6 bulan terakhir).
2. Agen menormalkan data dan menampilkan ringkasan SKDN sederhana (S/K/D/N dan D/S, N/D).
3. Agen memindai *missing services*: 3 anak tidak datang 2 bulan, 2 anak berat tidak naik, 2 imunisasi tertinggal — masing-masing dengan alasan tampil.
4. Agen mengelompokkan 5 kunjungan rumah dalam 2 RT dan menugaskannya ke 2 kader, plus 1 kandidat rujukan yang ditandai untuk keputusan bidan.
5. Bidan menyetujui antrean (dan menunda 1 tugas dengan alasan) di gerbang approval.
6. Kader menerima tugas di daftar sederhana, menyelesaikan kunjungan, dan mencatat hasil (anak ditemui, akan dibawa ke posyandu/puskesmas, imunisasi dijadwalkan).
7. Dashboard menutup loop: kunjungan selesai, kandidat rujukan terkirim, audit log menampilkan seluruh jejak agen–bidan–kader.

## 8. Checklist Validasi Lapangan Sebelum Mengunci

Bukti awal saat ini bertumpu pada data publik di bagian 2E. Wawancara kader/bidan (daring bila akses fisik sulit) adalah validasi lanjutan yang diusahakan — bukan syarat untuk memulai pembangunan demo, tetapi jawabannya menentukan apakah prioritas dan format data di atas benar. Pertanyaan untuk kader dan bidan penanggung jawab satu posyandu:

1. Sekarang, siapa yang menyusun daftar rumah yang dikunjungi setelah hari buka, dari data apa, dan berapa lama prosesnya?
2. Data balita tersimpan di mana saja (Buku KIA/register, ASIK, e-PPGBM)? Siapa menginput, kapan, dan ekspor apa yang bisa dihasilkan?
3. Anak yang tidak datang sebulan terakhir — bagaimana pertama kali diketahui? Pernah ada yang baru diketahui setelah beberapa bulan?
4. Anak yang beratnya tidak naik: apa tindak lanjut resminya di posyandu ini, dan siapa yang memutuskan rujukan/PMT?
5. Imunisasi tertinggal dicatat di mana, dan siapa yang menjadwalkan imunisasi kejar?
6. Berapa kader per posyandu, wilayah tugas masing-masing, dan apakah mereka memakai WhatsApp untuk koordinasi? Konektivitas dan gawai di lapangan bagaimana?
7. Benarkah daftar prioritas per RT akan dipakai, atau kunjungan selama ini sudah terjadwal merata ke semua rumah sasaran? (Pertanyaan diskonfirmasi — jawaban "sudah terjadwal" melemahkan ide.)
8. Data apa yang tidak boleh keluar dari posyandu, dan izin apa yang diperlukan untuk memakai format kosongnya sebagai bahan pengembangan?

Kriteria gugur: bila daftar kunjungan ternyata sudah disusun rapi oleh sistem yang dipakai, atau data sumber tidak dapat diekspor/dijadikan daftar per anak, ide dipersempit atau ditinggalkan.

## 9. Referensi

**Regulasi & kerangka resmi:**
- Kementerian Kesehatan RI — Pedoman Kerja Puskesmas Klaster 1 Manajemen (alur ILP: evaluasi cakupan → Posyandu → kader → kunjungan rumah identifikasi *missing services* → evaluasi mingguan)
- Kementerian Kesehatan RI — Keputusan Menteri Kesehatan HK.01.07/MENKES/2015/2023 tentang Petunjuk Teknis Integrasi Pelayanan Kesehatan Primer
- Kementerian Kesehatan RI — Kurikulum Pelatihan Keterampilan Dasar Kader Posyandu (25 keterampilan; modul kunjungan rumah)
- Kementerian Kesehatan RI — Buku Panduan Orientasi Kader Posyandu (definisi SKDN: S/K/D/N dan rasio D/S, D/K, N/D, N/S)
- Kementerian Kesehatan RI — Permenkes No. 2 Tahun 2020 tentang Standar Antropometri Anak (indeks BB/U, PB/TB-U, BB/TB, IMT/U dan kategori status gizi)
- Kementerian Kesehatan RI — Integrasi Pelayanan Kesehatan Primer Memperkuat Peran Kader Kesehatan (kader mengidentifikasi *missing service* dan tanda bahaya)

**Data publik:**
- Kementerian Kesehatan RI — Profil Kesehatan Indonesia 2024 (rata-rata balita ditimbang per bulan 80,96%; Lampiran 47: S 15.940.488, D 12.906.206)
- Kementerian Kesehatan RI/BPS/BRIN — Survei Status Gizi Indonesia (SSGI) 2024 (stunting 19,8%, wasting 7,4%, underweight 16,8%)
- Badan Pusat Statistik — Profil Anak Usia Dini 2024, Susenas Maret 2024 (imunisasi dasar lengkap 12–23 bulan 63,69% vs target RPJMN 90%)
- Kementerian Kesehatan RI — Strategi Imunisasi Nasional 2025–2029 (perbedaan cakupan laporan digital vs manual 15–30%)

**Jurnal & bukti intervensi:**
- Lewin et al. — Cochrane Review, The effect of lay health workers on mother and child health and infectious diseases (dukungan kader meningkatkan imunisasi anak sampai tuntas, RR 1,22)
- Cochrane Review 2023 — The impact of growth monitoring and promotion on health indicators in children under five (bukti GMP yang berdiri sendiri masih terbatas/tidak pasti — dasar batas klaim produk)
- BMJ Open 2022 — Use of community engagement interventions to improve child immunisation in LMICs (meta-analisis; efek kecil positif pada cakupan imunisasi lengkap)
- Studi kualitatif kader Posyandu Puskesmas Binaus, Kab. Timor Tengah Selatan (Jurnal Manajemen Pelayanan Kesehatan, 2024) — tugas pasca-posyandu (evaluasi, rencana bulan berikutnya, kunjungan rumah) sering tidak terlaksana
- Studi-studi lokal tentang alasan ibu tidak rutin ke Posyandu (Jurnal Keperawatan Muhammadiyah 2025; Jurnal Gizi UNW 2023; Jurnal Kesehatan Tambusai 2024) — pekerjaan, jarak/tidak ada pengantar, anak sakit, lupa jadwal, perubahan jadwal tak terinformasikan

**Sistem eksisting:**
- ASIK / SehatIndonesiaKu — Dokumentasi Pusat Bantuan (pencatatan layanan luar gedung, imunisasi bayi-balita, integrasi e-PPGBM)
- Saga Sehat — Aplikasi Pencatatan Tumbuh Kembang Balita (pengukuran digital, analisis WHO, impor/ekspor CSV e-PPGBM)
- KaderKita — Pusat Bantuan (screening posyandu & kunjungan rumah, mode offline)
