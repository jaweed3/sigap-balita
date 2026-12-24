# Riset Layout Halaman Pindaian Agen — SigapBalita

> Tanggal riset: 14 Desember 2026. Dokumen ini riset saja — tidak mengubah kode/desain. Keputusan layout remake yang sedang berjalan (satu panel hasil + popup alur + breakdown/SKDN di bawah) diuji terhadap sumber primer dan arahan baru: **inspirasi Apple — minimalis, clean; clutter yang tidak mengubah keputusan bidan dihapus dari halaman, bukan sekadar dipindah; popup hanya untuk yang masih berguna bila dicari.**

## TL;DR rekomendasi

- **Satu panel hasil di atas, bukan empat panel.** Isi: satu baris status data, satu kalimat hasil, 3 statistik berbahasa manusia,
  daftar teks beban kader per RT, satu tombol utama "Pindai ulang", satu tombol teks "Cara agen menyusun daftar →" untuk popup.
  Panel status impor, chip status, dan panel alur inline **dihapus sebagai panel** — status impor menjadi satu baris teks, alur
  menjadi popup.
- **Hasil > proses > teknis adalah hierarki tetap.** Yang tampil tanpa klik hanya yang mengubah keputusan di halaman ini (data siap?
  berapa anak? menunggu apa?). Langkah agen hanya bila diminta; raw trace tidak tampil di UI bidan sama sekali (lihat audit
  clutter).
- **Popup modal "Cara agen menyusun daftar"** berisi 5 langkah berbahasa polos + catatan agen + satu baris mode ("aturan
  tetap/dibantu AI"). Modal hanya terbuka dari klik user, tidak pernah otomatis, mudah ditutup (×, Esc, klik latar), dan fokus
  kembali ke tombol pemicu.
- **Di bawah panel: dua blok saja** — "Kenapa anak-anak ini masuk daftar" (bar alasan terurut) dan SKDN ringkas dengan satu kalimat
  manusia, bukan barisan rasio jargon.
- **3 angka utama, label bahasa manusia:** "anak perlu dikunjungi", "menunggu keputusan Anda", "datang ditimbang bulan ini". Kata
  "terflag" dan "SKDN D/S" tidak menjadi label utama.
- **Apple-style tanpa ganti identitas:** palet cream/emerald/terracotta dan Plus Jakarta Sans + serif judul tetap. Yang berubah:
  whitespace antar-grup, hierarki tipografi, satu aksi utama, hairline separator, tanpa chip/badge/banner dekoratif, tanpa ikon
  hiasan per-baris.
- **Bukti belum ada dari bidan/kader nyata** untuk halaman ini — layout ini hipotesis kuat berbasis riset, wajib diuji 1 bidan + 1
  kader di perangkat mereka sendiri sebelum klaim "cocok" dibuat.

## Konteks & pekerjaan user di halaman ini

### Siapa dan pekerjaan utamanya

- Pelanggan utama adalah **bidan penanggung jawab Posyandu**; pengguna lapangan utama adalah **kader** — `fondasi-posyandu.md:24-26`. Keputusan scope lomba (11 Des 2026) mengunci bidan + kader posyandu sebagai target, dan secara sadar **bukan**
  hasil wawancara: `validasi-pengguna.md:78-93`.
- Pekerjaan bidan dalam satu siklus adalah mengimpor data, **memeriksa hasil pindaian**, menyetujui/menunda antrean, mengevaluasi
  hasil — `fondasi-posyandu.md:165`. Prinsipnya: "cukup membuka satu layar antrean mingguan dan menyetujui/menunda dengan alasan —
  sistem yang menyaring, bukan bidan yang mengaudit register": `fondasi-posyandu.md:96`.
- Karena itu pekerjaan bidan **di halaman Pindaian Agen** sempit dan berbeda dari halaman approval: (1) apakah data sudah
  terkonfirmasi dan siap dipindai, (2) jalankan/ulangi pindaian bila perlu, (3) pahami hasil agregat — berapa anak, menunggu apa,
  karena alasan apa secara umum, seberapa luas cakupannya. Keputusan per anak (setujui/tunda) terjadi di halaman antrean, bukan di
  sini: `fondasi-posyandu.md:182-184`.

### Aturan produk yang mengikat halaman ini

- Output pindaian selalu menunggu approval bidan; agen tidak menyetujui antreannya sendiri dan tidak mengontak warga tanpa template
  yang sudah disetujui — `fondasi-posyandu.md:150-157,168`.
- Setiap kandidat punya **alasan terbaca satu kalimat** dan skor prioritas berbasis aturan poin yang ditampilkan apa adanya:
  `fondasi-posyandu.md:180-181`. Kriteria "flawless" demo menegaskan hal yang sama: `fondasi-posyandu.md:101`.
- Output pindaian dua hal: ringkasan SKDN periode ini untuk konteks bidan, dan daftar kandidat — `fondasi-posyandu.md:179-181`.
  SKDN adalah bahasa kerja bidan (S/K/D/N dan rasio D/S, D/K, N/D): `fondasi-posyandu.md:34`.
- Invariant yang sudah tercatat: hasil scan selalu `PENDING_MIDWIFE_APPROVAL` dan **nama tool teknis hanya tampil di balik "Detail
  teknis"** — `feature-map.md:94` (baris Pindaian agen). Halaman ini hanya menampilkan strip status impor terakhir + tautan ke
  halaman Impor — `feature-map.md:92`. Rekomendasi di dokumen ini mempertahankan maksud kedua invariant itu, tetapi memperketat
  bentuknya (strip panel → satu baris; "Detail teknis" → dihapus dari UI bidan, lihat audit) bila tim menyetujui.
- Agen adalah back-office: menyusun daftar, menyiapkan konteks, mengingatkan; bidan memegang otoritas validasi — `fondasi-posyandu.md:28`. Inti pindaian deterministik (aturan, skor, SKDN), LLM hanya orkestrator — `fondasi-posyandu.md:221`. Ini penting
  untuk bahasa UI: yang dijelaskan ke bidan adalah **aturan yang memeriksa catatan**, bukan "AI yang memutuskan".

### Keadaan halaman saat ini (terverifikasi di kode)

Urutan tumpukan di `AgentTracePage.tsx:59-94`: paragraf intro (61-66) → `ImportStatusStrip` sebagai panel penuh dengan chip + tombol
(68) → `AgentBriefPanel` ringkasan siklus (70-72) → `AgentFlowPanel` alur 5 langkah + chip mode "Dibantu AI/Aturan tetap" + tombol
"Pindai ulang" + fakta chip per langkah + catatan agen + tombol "Detail teknis"/raw trace (74-84) → `split-2` breakdown alasan +
SKDN (86-93).

Detail yang memperberat clutter:

- Periode dan angka berulang di 4 tempat: strip impor (`ImportStatusStrip.tsx:50`), header brief (`AgentBriefPanel.tsx:34`), header
  alur (`AgentFlowPanel.tsx:39-42`), judul SKDN (`SkdnPanel.tsx:9-11`).
- Tombol utama "Pindai ulang" berada di panel ketiga, sejajar chip mode — `AgentFlowPanel.tsx:46-77`.
- Statistik brief memakai label internal: "anak terflag", "SKDN D/S …%" plus delta "sebelumnya … pada …" —
  `AgentBriefPanel.tsx:42-70`.
- Pembagian kader per RT dirender sebagai chip berwarna (`brief-chips`, `reason-chip rose`) plus kalimat saran beban —
  `AgentBriefPanel.tsx:88-104`.
- Fakta per langkah adalah chip teal (`AgentFlowPanel.tsx:118-128`); raw trace monospace `tool_name() · key: value` muncul di
  halaman yang sama saat toggle dibuka (`:129-142,178-186`).
- Baris rasio SKDN berbentuk deretan jargon dengan rujukan keluar: "D/S …% · D/K …% · N/D …% — artinya di Panduan → SKDN" —
  `SkdnPanel.tsx:46-49`.

### Batas bukti pengguna (jangan diklaim lebih)

- Belum ada bidan/kader yang menjalankan satu siklus penuh dengan data mereka sendiri — `validasi-pengguna.md:29-32`; wawancara dan
  observasi di HP mereka sendiri masih terbuka (`:47-56,70-72,99`).
- Feedback lapangan yang ada baru satu sumber (Mbak Tyas), dan isinya soal edit profil, kelengkapan profil anak, vaksinasi, dan UI
  mobile — bukan soal halaman Pindaian Agen: `validasi-pengguna.md:10-23`.
- Konteks perangkat bidan (tablet/desktop puskesmas) dalam brief riset ini adalah **asumsi kerja**, bukan temuan lapangan. Fondasi
  hanya menetapkan bidan lewat web dashboard dan kader lewat web mobile — `fondasi-posyandu.md:165-166`. Rekomendasi di bawah
  karena itu tidak bergantung pada hover: semua informasi penting harus terbaca tanpa hover/tooltip (aman untuk sentuh maupun
  mouse), dan layout harus tetap berfungsi sebagai satu kolom sempit.

## Temuan riset per pertanyaan

### 1. Pola "AI agent run + human approval": hasil vs proses vs teknis

**Dashboard menjawab satu tugas dengan cepat, bukan tempat eksplorasi.** NNGroup mendefinisikan dashboard sebagai tampilan satu
halaman yang menyampaikan informasi sepintas untuk ditindaklanjuti cepat, dengan "minimum of interaction or cognitive processing" —
dan menegaskan dashboard berfokus pada satu tugas: mengkomunikasikan informasi kritis ([Dashboards: Making Charts and Graphs Easier
to Understand](https://www.nngroup.com/articles/dashboards-preattentive/)). Untuk SigapBalita, "satu tugas" halaman ini adalah:
*data siap? hasilnya apa? apa langkah saya berikutnya?* — bukan *bagaimana agen bekerja langkah demi langkah*.

**Progressive disclosure: tampilkan sedikit yang terpenting, sisanya atas permintaan.** NNGroup: "Initially, show users only a few
of the most important options" lalu tawarkan pilihan khusus "upon request"; fakta bahwa sesuatu tampil di layar awal memberi sinyal
bahwa ia penting, dan penyembunyian fitur lanjutan membantu pengguna baru menghindari kesalahan ([Progressive
Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)). Dua syaratnya: (a) split awal/sekunder harus tepat — semua
yang sering dibutuhkan tampil di depan, daftar utama tidak boleh terlalu banyak; (b) cara menuju level sekunder harus jelas dan
berlabel dengan ekspektasi yang kuat (*information scent*). Desain lebih dari 2 level umumnya rendah usability-nya, dan bila fitur
begitu banyak hingga perlu 3+ level, pertimbangkan menyederhanakan desainnya — sumber yang sama.

**Aplikasi kompleks: kurangi clutter tanpa mengurangi kemampuan.** NNGroup menyarankan *staged disclosure* (pilihan hanya tampil
saat relevan dengan tugas/item yang sedang fokus) untuk mengurangi clutter, memudahkan transisi antara informasi primer dan sekunder
tanpa meninggalkan layar utama, dan membuat informasi penting menonjol — termasuk dengan **menghapus elemen non-esensial**, karena
menghapus grafis superfluous membuat data yang tersisa lebih salient ([8 Design Guidelines for Complex
Applications](https://www.nngroup.com/articles/complex-application-design/), butir 6–8). Ini persis arahan user: elemen sekunder
yang tidak mengubah keputusan **dihapus dari tampilan utama**, bukan dipindah.

**Apple HIG (versi yang difetch) mengatakan hal yang sama dengan bahasa lain.** Prinsip Simplicity: "A well-designed experience
removes the unnecessary, with every element earning its place" dan "Include just what's necessary… keeps the important things close
by and lets the others fall away", serta "Be concise… Choose exactly the words you need" ([Design
principles](https://developer.apple.com/design/human-interface-guidelines/design-principles.md)). Layout HIG: urutkan konten menurut
kepentingan relatif (paling penting di atas/depan), gunakan alignment/indentasi untuk hierarki, kelompokkan yang terkait dengan
*negative space*, container, atau separator line, dan "Use progressive disclosure to make layouts cleaner"
([Layout](https://developer.apple.com/design/human-interface-guidelines/layout.md)).

**Sintesis untuk halaman ini — aturan tampil/inline:**

| Jenis konten | Perlakuan | Alasan |
|---|---|---|
| Hasil agregat langsung (berapa anak, status keputusan, cakupan) | **Inline, di atas** | Menjawab tugas halaman; sering dibutuhkan |
| Status prasyarat yang memblokir aksi (impor belum terkonfirmasi/ditolak) | **Inline, 1 baris** | Mengubah ketersediaan tombol utama; tanpa ini bidan menebak |
| Penjelasan proses agen (5 langkah, catatan agen, mode) | **Popup atas klik** | Penjelasan sistem, bukan hasil; jarang dibuka; label tombol memberi ekspektasi |
| Raw trace / nama tool / output mentah | **Tidak tampil di UI bidan** | Teknis pengembang; tidak mengubah keputusan bidan; data tetap tersimpan untuk audit |
| Tren/delta periode lalu, rasio turunan SKDN | **Halaman Panduan/Evaluasi** | Analitis, bukan operasional siklus ini; sudah punya rumah |

Pengecualian masuk akal: **saat pindaian sedang berjalan**, status proses singkat inline ("Agen sedang memindai…") berguna — tetapi
itu status sesaat, bukan panel alur permanen. Setelah selesai, proses menyusut kembali menjadi tautan popup.

Hierarki halaman utama HIG juga sejalan: "Most important items near the top and leading side"
([Layout](https://developer.apple.com/design/human-interface-guidelines/layout.md)). Tombol "Pindai ulang" karena itu naik ke panel
hasil, bukan tinggal di panel alur.

### 2. Explainability untuk bidan non-teknis: "kenapa anak ini masuk daftar" dan "apa yang agen lakukan"

**Jelaskan secukupnya yang memengaruhi keputusan — bukan semuanya.** Google PAIR: "the best approach is not to attempt to explain
everything – just the aspects that impact user trust and decision-making"; pendekatan terbaik kemungkinan adalah *partial
explanation* yang sengaja meninggalkan bagian yang tidak berguna, dan progressive disclosure dapat dipakai bersama partial
explanation untuk pengguna yang ingin tahu lebih ([Explainability + Trust](https://pair.withgoogle.com/chapter/explainability-trust)). Microsoft HAX Guideline 11 sama hati-hatinya: sediakan akses penjelasan "as appropriate"; terapkan "judiciously" karena
kehadiran penjelasan saja terbukti menaikkan kepercayaan dan dapat memicu over-reliance/automation bias; penjelasan bisa global
(seluruh sistem) atau lokal (per output), dan konten/desainnya sangat memengaruhi apakah ia membantu atau mengganggu ([Guideline
11](https://www.microsoft.com/en-us/haxtoolkit/guideline/make-clear-why-the-system-did-what-it-did)).

**Dua level penjelasan yang dibutuhkan SigapBalita:**

1. **Lokal/per-anak (sudah punya rumah di halaman antrean, bukan di sini):** satu kalimat alasan per anak. PAIR menyebut specific
   output explanation menghubungkan penjelasan langsung ke tindakan pengguna ([Explainability +
   Trust](https://pair.withgoogle.com/chapter/explainability-trust)); HAX Pattern 11A adalah "local explanations" per output. Di
   halaman Pindaian Agen, level lokal cukup diwakili **breakdown agregat**: "5 anak belum ditimbang bulan ini · 3 beratnya tidak
   naik · …" — label alasan yang sudah manusiawi, terurut besar→kecil.
2. **Global/sistem (popup):** bagaimana agen bekerja secara umum. PAIR: general system explanations menjelaskan jenis data yang
   dipakai dan apa yang dioptimalkan; specific output explanations menjelaskan satu hasil ([Explainability +
   Trust](https://pair.withgoogle.com/chapter/explainability-trust)); HAX membedakan global vs local dan menganjurkan mix-and-match
   sesuai skenario ([Guideline 11](https://www.microsoft.com/en-us/haxtoolkit/guideline/make-clear-why-the-system-did-what-it-did)). Untuk bidan, global explanation 5 langkah berbahasa kerja bidan lebih tepat daripada daftar tool call.

**Bahasa mengikuti mental model bidan, bukan teknologi.** PAIR Mental Models: bangun dari model yang sudah ada (proses manual bidan
sekarang: memeriksa register), jelaskan manfaat bukan teknologi, dan "Don't emphasize the underlying technology"; detail teknologi
boleh tersedia lewat tooltip/progressive disclosure bagi yang tertarik ([Mental Models](https://pair.withgoogle.com/chapter/mental-models/)). Contoh terjemahan untuk popup SigapBalita:

- Bukan: "`scan_missing_services()` memanggil aturan …"
- Melainkan: "Agen memeriksa catatan yang sudah Ibu konfirmasi, lalu mencari anak yang layanan bulan ini terlewat: belum ditimbang,
  berat tidak naik dari penimbangan sebelumnya, atau imunisasi tertinggal."

**Sumber data wajib disebut, keterbatasan wajib diakui.** PAIR: setiap prediksi berbasis data, jadi sumber data harus menjadi bagian
explanation (scope/reach/removal); katakan juga saat kekurangan data berarti bidan perlu memakai penilaiannya sendiri
([Explainability + Trust](https://pair.withgoogle.com/chapter/explainability-trust)). HAX Guideline 1: buat jelas apa yang bisa
dilakukan sistem sejak awal; ekspektasi yang tidak jelas menyebabkan kekecewaan dan abandonment ([Guideline
1](https://www.microsoft.com/en-us/haxtoolkit/guideline/make-clear-what-the-system-can-do/)). Untuk SigapBalita itu berarti satu
kalimat batasan di popup dan satu baris status di hasil — bukan paragraf:

- Popup pembuka: "Agen hanya menyusun daftar. Agen tidak mengirim pesan ke kader/ibu dan tidak memutuskan rujukan — daftar ini
  menunggu keputusan Ibu per anak." (selaras `fondasi-posyandu.md:150-157`)
- Bila impor belum terkonfirmasi: "Data belum bisa dipindai — konfirmasi impor di halaman Impor Data dulu." (bukan chip merah tanpa
  kalimat).

**Jangan tampilkan skor kepercayaan/"confidence" numerik.** PAIR memperingatkan confidence numerik berisiko karena mengasumsikan
pengguna paham probabilitas; pengguna awam tidak tahu apakah 80% itu tinggi/rendah, dan granularitas berlebih membingungkan ("apa
yang harus saya lakukan bila 85,8% vs 87%?"), dan boleh tidak ditampilkan bila tidak berdampak pada keputusan ([Explainability +
Trust](https://pair.withgoogle.com/chapter/explainability-trust)). SigapBalita tidak punya confidence model probabilistik (aturan
deterministik) — jadi **tidak ada yang perlu ditampilkan**; label "Dibantu AI" sebagai chip juga tidak memberi bidan dasar
keputusan, sehingga detailnya cukup satu baris teks di footer popup memakai kalimat yang sudah ada di kode
(`AgentFlowPanel.tsx:48-52`: "data yang sama menghasilkan daftar yang sama" / "daftarnya tetap dari hitungan aturan dan tetap
menunggu persetujuan Bidan").

### 3. Modal vs halaman terpisah vs expandable untuk detail teknis

**Modal itu mahal: pakai hanya bila interupsinya sebanding.** NNGroup: modal mengharuskan perhatian segera, memotong alur, membuat
konteks terlupakan, menambah goal ekstra (menutup dialog), dan menutupi konten latar; karena itu modal bermasalah untuk aktivitas
non-kritis. Modal tepat untuk: (1) peringatan penting / mencegah error kritis, (2) meminta informasi kritis untuk melanjutkan proses
yang **diinisiasi user**, (3) memecah workflow kompleks jadi langkah sederhana, (4) informasi relevan yang mengurangi kerja user
saat itu; **jangan** untuk informasi non-esensial yang tidak terkait flow pengguna, dan hindari untuk pengambilan keputusan kompleks
yang membutuhkan sumber informasi lain yang terhalang modal ([Modal & Nonmodal Dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/)).

Menerapkan itu ke tiga kandidat:

| Mekanisme | Tepat bila | Tidak tepat bila | Untuk halaman ini |
|---|---|---|---|
| **Modal/popup atas klik** | Konten pendek, referensi linear, user mengklik untuk membukanya, keputusan tetap diambil di luar modal | Keputusan kompleks butuh melihat data latar bersamaan | **Dipilih untuk 5 langkah + catatan agen.** Pendek, linear, dibuka atas permintaan, keputusan approval di halaman lain sehingga modal tidak menghalangi sumber keputusan. Syarat: tidak pernah auto-open, label jelas, tutup mudah, fokus kembali |
| **Expandable inline (accordion)** | User perlu membandingkan detail dengan konten utama secara bergantian; konteks latar harus tetap terlihat | Konten panjang sehingga mendorong konten utama jauh | Alternatif sah (Opsi B). Apple Layout menyebut disclosure triangles/menus/nested views sebagai cara progressive disclosure ([Layout](https://developer.apple.com/design/human-interface-guidelines/layout.md)) |
| **Halaman terpisah** | Konten panjang/multistep, perlu dibagikan/dicetak, atau butuh sumber lain bersamaan | Pengguna harus bolak-balik hanya untuk satu penjelasan pendek | Tidak dipilih untuk langkah agen. Layak hanya bila kelak raw trace/audit pengembang butuh rumah permanen — dan rumahnya adalah konteks audit/pengembang, bukan halaman bidan |

Catatan kejujuran desain: remake yang berjalan sudah memilih popup; riset ini **mendukung pilihan itu dengan syarat-syarat di
atas**, bukan menganggap modal selalu lebih baik. Bila pengujian bidan menunjukkan bidan ingin membandingkan angka hasil sambil
membaca langkah, Opsi B (expandable) adalah fallback terpilih berikutnya — lihat Opsi layout.

### 4. KPI/statistik ringkas: berapa angka, label, format persen

**Tidak ada sumber primer yang difetch menetapkan angka universal "3 KPI".** Yang ditetapkan sumber adalah prinsipnya: dashboard
menyampaikan informasi kritis satu tugas untuk dibaca cepat ([Dashboards](https://www.nngroup.com/articles/dashboards-preattentive/)), layar awal hanya berisi yang paling penting (Progressive Disclosure, butir split awal/sekunder), dan elemen non-esensial dihapus agar yang penting salient ( [8 Design Guidelines](https://www.nngroup.com/articles/complex-application-design/),
butir 8). Angka 3 di bawah adalah **derivasi tugas SigapBalita**, bukan klaim kutipan:

| # | Pertanyaan bidan | Label manusia tunggal | Sumber data existing |
|---|---|---|---|
| 1 | Berapa kerja baru siklus ini? | **"anak perlu dikunjungi"** | `brief.tasks_total` (`AgentBriefPanel.tsx:42-44`) — ganti label "anak terflag" |
| 2 | Apa yang menunggu saya? | **"menunggu keputusan Anda"** | `brief.pending` (`:58-60`) — "Bidan" diganti "Anda" agar jelas ini pekerjaan pembaca |
| 3 | Seberapa luas layanan bulan ini? | **"datang ditimbang bulan ini"** + % | `brief.summary.dPerS` (`:62-69`) — ganti label "SKDN D/S" |

Kenapa tiga ini cukup: ketiganya menjawab tiga pertanyaan operasional pada satu layar; angka keempat apa pun (delta periode lalu,
N/D, D/K, jumlah langkah agen) tidak mengubah tindakan di halaman ini — perbandingan tren tinggal di Evaluasi/Panduan. Tiga kolom
tetap (dengan nilai 0 bila kosong) menjaga stabilitas layout dan tidak menggeser posisi saat data berubah.

**Label & format:**

- Hindari jargon internal di label utama: "terflag" → "perlu dikunjungi"; "SKDN D/S" → kalimat kerja di atas. Akronim SKDN tetap
  boleh tampil **di panel SKDN** karena itu kosakata profesional bidan (`fondasi-posyandu.md:34`), dengan satu kalimat gloss
  manusia.
- Persen format Indonesia: bulatkan ke **persen bilangan bulat** bila data sumbernya bilangan bulat/tidak presisi (`81%`); bila
  desimal memang bermakna, pakai **koma desimal** (`80,96%`), bukan titik. Jangan tampilkan desimal palsu — presisi yang tidak bisa
  ditindaklanjuti hanya menambah beban baca (sejalan kehati-hatian PAIR soal angka probabilitas granular, bukan sebagai aturan
  angka).
- Selalu sertakan penyebut kecil bila persen ditampilkan ("dari 48 anak terdaftar") dalam teks muted kecil — persen tanpa penyebut
  sulit ditafsirkan pada skala satu posyandu.
- Pada breakdown alasan: **panjang bar** adalah penyandi kuantitas yang diproses preatentif dengan cepat, terutama bila terurut
  menurun; warna tidak boleh menjadi penyandi besar-kecil, dan angka persis tetap ditulis di ujung baris
  ([Dashboards](https://www.nngroup.com/articles/dashboards-preattentive/)). Maka: urutkan alasan besar→kecil, bar proporsional
  terhadap count terbesar, count eksplisit di kanan, tanpa ikon per baris.

### 5. Konteks spesifik low-resource (bidan/kader, posyandu Indonesia)

- **Yang terverifikasi dari internal:** bidan bekerja lewat web dashboard, kader lewat web mobile — `fondasi-posyandu.md:165-166`.
  Beban kader nyata: tugas pasca-hari-buka sering tidak terlaksana, hambatan berulang adalah beban kerja, pencatatan ganda, literasi
  digital rendah — `fondasi-posyandu.md:64,76`. Karena itu halaman bidan harus menuntut **nol pemindaian visual untuk menemukan
  tombol utama dan nol interpretasi jargon untuk membaca hasil** — prinsip yang sama dengan NNGroup butir 8 (hapus yang non-esensial
  agar yang penting salient) dan Apple Simplicity (kata seperlunya).
- **DHIS2 / ePosyandu:** dalam riset ini **tidak ditemukan sumber primer yang dapat diverifikasi** yang menetapkan pola layout
  dashboard approval untuk konteks bidan posyandu Indonesia, sehingga tidak ada klaim pola DHIS2/ePosyandu yang dijadikan dasar
  rekomendasi di dokumen ini. Satu halaman DHIS2 Design Lab sempat difetch tetapi kontennya tidak cukup untuk menopang klaim pola
  apa pun, dan karena itu tidak dikutip. Bila tim kelak menemukan pedoman resmi DHIS2/ Kemenkes tentang layout tracker/dashboard
  approval, halaman ini layak direvisi — untuk sekarang rekomendasi bertumpu pada PAIR/HAX/NNGroup/Apple + dokumen internal
  SigapBalita.
- **Perangkat tablet/desktop puskesmas** adalah asumsi brief, belum teruji (`validasi-pengguna.md:71-72` mewajibkan observasi di HP
  mereka sendiri). Implikasi desain yang aman untuk semua perangkat: satu kolom yang menumpuk rapi di lebar sempit, dua kolom hanya
  di lebar cukup, target sentuh yang jelas, tanpa informasi yang hanya muncul saat hover, dan modal yang menjadi sheet penuh di
  layar kecil. Label "tablet/desktop" tidak perlu ditulis di UI.

### 6. Apple HIG sebagai kerangka minimalism (dan catatan istilah)

Catatan kejujuran sitasi: halaman HIG yang berhasil difetch untuk riset ini (`design-principles.md`, diakses 14 Des 2026) menamai
prinsipnya **Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity, Craft, Delight** — dengan Hierarchy/
Harmony/Consistency pada halaman HIG utama. Istilah lama Clarity/Deference/Depth **tidak muncul** pada halaman yang difetch,
sehingga dokumen ini tidak mengklaimnya sebagai kutipan HIG; "deference" di bawah dipakai hanya sebagai terjemahan desain (konten di
depan, chrome mundur), bukan istilah sitasi.

Yang dikutip langsung dari HIG:

- **Simplicity + Familiarity:** hapus yang tidak perlu, setiap elemen mendapatkan tempatnya, "Include just what's necessary", ringkas dalam kata label; pakai konsep yang sudah dikenal dan terapkan konsisten ([Design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles.md)) — untuk SigapBalita berarti kosakata SKDN/kunjungan bidan, bukan kosakata agen.
- **Hierarchy (Layout + Typography):** terpenting di atas; alignment/indentasi menyampaikan hierarki; kelompokkan dengan negative space/container/separator; progressive disclosure membersihkan layout ([Layout](https://developer.apple.com/design/human-interface-guidelines/layout.md)); sesuaikan weight/size/color, minimalkan typeface ([Typography](https://developer.apple.com/design/human-interface-guidelines/typography.md)).

**Terjemahan Apple-style tanpa mengubah identitas existing** (palet cream/emerald/terracotta; Plus Jakarta Sans + serif judul dari
arahan user):

1. **Whitespace + hierarki tipografi, bukan dekorasi.** Jarak antar-grup besar, dalam-grup kecil; "panel di dalam panel" diganti ruang + hairline 1px. Serif hanya judul/hasil besar, Plus Jakarta Sans untuk isi (maks. dua family); angka besar + label kecil muted, tanpa ikon di samping angka.
2. **Satu aksi utama, tanpa chip/badge/banner.** "Pindai ulang" = satu-satunya tombol solid emerald; "Cara agen menyusun daftar" tombol teks, "Impor Data" hanya tautan teks bila memblokir. Status dinyatakan dalam kalimat, bukan chip berwarna; terracotta hanya untuk yang memblokir, sisanya tinta netral hangat di cream.
3. **Depth hanya bila perlu + kata seperlunya.** Satu panel hasil hairline/radius existing; modal satu-satunya permukaan di atas konten, tanpa glass/blur baru. Label popup menyatakan isinya ("Cara agen menyusun daftar", bukan "Detail") — *information scent* NNGroup + HIG "choose exactly the words you need".

## Opsi layout A/B/C

### Opsi A — Popup-separated (pilihan remake berjalan) ★ direkomendasikan

Urutan atas→bawah: (1) satu baris status data; (2) panel hasil tunggal — kalimat hasil, 3 statistik, beban per RT sebagai daftar
teks, tombol utama + tombol teks popup; (3) dua kolom breakdown alasan + SKDN ringkas (menumpuk di layar sempit); (4) popup modal 5
langkah + catatan agen + baris mode.

- **Pro:** halaman utama bersih Apple-style; satu tugas terbaca; proses hanya atas permintaan; cocok satu kolom mobile/tablet;
  kembali dari popup mempertahankan konteks halaman; sesuai progressive disclosure 2 level.
- **Contra:** isi popup menghalangi latar (melanggar kebutuhan banding-bandingkan bila bidan ingin membaca angka sambil membaca
  langkah); ketergantungan pada label pemicu yang jelas; butuh implementasi fokus modal yang benar (trap, Esc, return focus).

### Opsi B — Expandable inline (accordion tertutup default)

Urutan sama dengan A, tetapi 5 langkah + catatan agen berada dalam satu seksi accordion tertutup "Cara agen menyusun daftar" di
bawah panel hasil; klik melebarkannya di tempat tanpa meninggalkan halaman.

- **Pro:** angka hasil tetap terlihat saat membaca langkah; tanpa mode/fokus modal; semantik dokumen sederhana; mudah dicetak.
- **Contra:** halaman utama tetap memiliki seksi sekunder yang bisa terbuka dan mendorong breakdown ke bawah; pada layar sempit
  ekspansi panjang mengaburkan posisi hasil; menyimpang dari pilihan popup-separated yang sudah berjalan — hanya dipilih bila uji
  bidan menunjukkan kebutuhan banding bersamaan.

### Opsi C — Halaman terpisah "Detail pindaian agen"

Halaman utama hanya: baris status + panel hasil + breakdown + SKDN. Seluruh alur langkah, catatan agen, dan (bila disimpan) raw
trace berpindah ke route sendiri yang dibuka lewat tautan.

- **Pro:** paling bersih; ruang tak terbatas untuk audit pengembang; dapat di-back/share; modal tidak perlu.
- **Contra:** bidan non-teknis harus berpindah halaman untuk satu penjelasan pendek; konteks hasil hilang saat membaca langkah
  (harus pakai back); menambah route/pemeliharaan; alur demo lomba menjadi lebih panjang. NNGroup pun menyatakan bila workflow
  membutuhkan banyak langkah hingga butuh halaman penuh, halamanlah yang terjustifikasi — di sini langkahnya hanya lima dan pendek,
  sehingga halaman penuh berlebihan ([Modal & Nonmodal Dialogs](https://www.nngroup.com/articles/modal-nonmodal-dialog/)).

## Rekomendasi final untuk SigapBalita (struktur popup-separated)

Struktur atas→bawah yang dipilih — dan alasan berbasis temuan:

1. **Baris status data (teks polos, bukan panel).** Satu baris: "Data Nov 2026 · sudah dikonfirmasi dan siap dipindai." atau varian
   memblokir satu kalimat + tautan teks "Ke Impor Data". *Alasan:* prasyarat harus terlihat (mengubah ketersediaan aksi), tetapi
   panel+chip+button adalah chrome berlebih (Apple Simplicity; NNGroup hapus non-esensial). Periode hanya muncul di sini — tidak
   diulang di header panel lain.
2. **Satu panel hasil.** - Kalimat hasil sebagai judul serif besar, mis. "12 anak perlu dikunjungi" (angka dari `tasks_total`, nol
   pun dinyatakan: "Belum ada anak yang perlu dikunjungi"). - Satu baris status keputusan di bawahnya: "Belum dikirim ke kader —
   menunggu keputusan Anda per anak." (batas agen, HAX G1 + PAIR kalibrasi kepercayaan; menggantikan paragraf intro). - **3
   statistik** berdampingan dengan label manusia §4. - **Beban kader per RT** sebagai baris teks polos ("RT 01 — 5 tugas · Kader
   Sari"), tanpa chip; saran overload **tidak dirender di halaman ini** (tidak ada aksi penugasan di halaman ini; penugasan diubah
   di Pengaturan, `feature-map.md:104`). - Aksi: tombol utama emerald "Pindai ulang" (label dinamis periode tetap boleh
   dipertahankan sebagai teks kecil di bawah / title, logika `scanLabel` existing) + tombol teks sekunder "Cara agen menyusun
   daftar" yang membuka popup. Bila impor belum terkonfirmasi/ditolak: tombol utama nonaktif **dengan alasan satu kalimat di baris
   status (1)** — bukan chip.
3. **Breakdown — "Kenapa anak-anak ini masuk daftar"** (judul manusia) kiri/atas, SKDN ringkas kanan/bawah. Bar terurut menurun,
   label alasan existing, count eksplisit, tanpa ikon per baris. Keadaan kosong = satu kalimat teks (tanpa maskot/gambar).
4. **SKDN ringkas** berjudul "SKDN" (kosakata bidan) + periode sudah ada di baris status sehingga tidak diulang; grid S/K/D/N empat
   angka; **satu kalimat gloss manusia** menggantikan deretan rasio (mis. "81 dari 100 anak terdaftar datang ditimbang; dari yang
   datang, 74 naik beratnya.") dan tautan teks kecil "Artinya di Panduan" dipertahankan.
5. **Popup "Cara agen menyusun daftar"** (hanya atas klik): satu kalimat pembuka global (data sumber + batas agen §2), lima langkah
   bernomor 1–5 berisi judul+deskripsi polos existing (fakta per langkah bila ada ditulis sebagai **kalimat teks**, bukan chip),
   "Catatan agen untuk bidan" sebagai paragraf penutup polos (bukan strip/banner), dan footer satu baris mode (kalimat existing
   `AgentFlowPanel.tsx:48-52`). Tanpa raw trace. Tutup: ×, Esc, klik latar; fokus kembali ke tombol pemicu; di layar kecil menjadi
   sheet hampir penuh dengan scroll dalam.

### Audit clutter per elemen (vonis wajib)

| Elemen saat ini | Vonis | Bentuk final & alasan berbasis temuan |
|---|---|---|
| Paragraf intro 3 baris (`AgentTracePage.tsx:61-66`) | **HAPUS** | Hapus dari halaman. Esensinya (agen tidak mengirim sendiri, menunggu persetujuan per anak) dipadatkan menjadi satu baris status keputusan di panel hasil + satu kalimat di awal popup. Paragraf mengulang invariant di setiap kunjungan (Apple: concise; NNGroup: layar awal hanya yang terpenting) |
| Panel status impor penuh + chip + tombol "Buka Impor Data" (`ImportStatusStrip.tsx:32-83`) | **HAPUS panelnya; TAMPIL 1 baris teks** | Baris status di atas panel hasil (lihat butir 1 rekomendasi). Panel/chip/button bersaing dengan hasil; maksud invariant `feature-map.md:92` (cukup strip status terakhir + tautan) terpenuhi bentuk ringkasnya. Tautan "Ke Impor Data" hanya bila memblokir |
| Statistik brief: "anak terflag", "SKDN D/S%", delta "sebelumnya…" (`AgentBriefPanel.tsx:40-71`) | **TAMPIL (3 saja, label diganti)** | Tiga angka §4 dengan label manusia. Label "terflag" dihapus; delta periode lalu dihapus dari halaman ini (analitis, rumahnya Evaluasi) |
| Pembagian kader per RT sebagai chip berwarna (`AgentBriefPanel.tsx:88-100`) | **TAMPIL sebagai daftar teks** | Baris polos "RT … — N tugas · Kader …" di panel hasil. Tetap berguna sebagai bukti pembagian kerja; chip warna (`rose` untuk saran) adalah dekorasi |
| Saran beban kader / kalimat rekomendasi (`AgentBriefPanel.tsx:101-103`) | **HAPUS dari halaman ini** | Nasihat tanpa aksi di halaman ini (penugasan diubah di Pengaturan, `feature-map.md:104`). Data/API tidak dihapus; hanya render-nya yang berhenti di halaman bidan ini. Bila kelak ada halaman penugasan, saran tinggal di sana |
| Peringatan penurunan cakupan per RT (`AgentBriefPanel.tsx:73-82`) | **TAMPIL bersyarat, 1 baris teks** | Hanya bila data memang menunjukkannya: "Cakupan timbang paling turun di RT 02: 70% → 55%." Teks polos muted/terracotta secukupnya, bukan banner. Mengubah perhatian bidan → lolos uji "mengubah keputusan" |
| Panel alur 5 langkah inline (`AgentFlowPanel.tsx:88-149`) | **PINDAH KE POPUP** | Judul+deskripsi polos per langkah dipertahankan persis sebagai isi popup. Inline permanen melanggar hierarki hasil>proses (§1) |
| Fakta chip per langkah (`AgentFlowPanel.tsx:118-128`) | **HAPUS format chipnya** | Isi fakta yang masih informatif boleh menjadi satu kalimat teks kecil di bawah langkahnya di popup; bentuk chip teal berulang adalah clutter visual (NNGroup butir 8). Bila fakta hanya mengulang judul, kalimatnya ikut hilang |
| Chip mode "Dibantu AI"/"Aturan tetap" (`AgentFlowPanel.tsx:46-57`) | **HAPUS dari halaman; PINDAH teksnya ke footer popup** | Chip tidak memberi dasar keputusan bidan. Kalimat penjelasan existing (`:48-52`) cukup sebagai satu baris muted di kaki popup |
| Catatan agen / agent narrative (`AgentFlowPanel.tsx:151-176`) | **PINDAH KE POPUP** | Paragraf polos "Catatan agen untuk bidan" di bagian akhir popup, tanpa strip/banner ikon. Berguna sebagai penjelasan global (HAX G11-B), sekunder terhadap hasil |
| Tombol "Detail teknis" + raw trace `tool_name()` (`AgentFlowPanel.tsx:129-142,178-186`) | **HAPUS dari UI bidan** | Tidak mengubah keputusan bidan, melanggar uji hapus Apple/NNGroup. Data `tool_calls` tetap tersimpan untuk audit (`fondasi-posyandu.md:251-257`) dan dapat dibaca di konteks pengembang/audit — bukan di halaman bidan. Konsekuensi: invariant `feature-map.md:94` perlu diubah sadar bila vonis ini diadopsi |
| Ikon node/bot per langkah + ikon flag per alasan + maskot empty-state | **HAPUS** | Dekorasi yang tidak menambah informasi; NNGroup butir 8: grafis superfluous mempersulit pencarian visual. Di popup cukup angka langkah 1–5; empty-state cukup kalimat |
| Panel breakdown alasan + bar (`FlagBreakdownPanel.tsx`) | **TAMPIL** | Inti penjelasan "kenapa masuk daftar" tingkat agregat (§2). Judul manusia + urutan menurun + count eksplisit (§4) |
| Panel SKDN + deretan rasio (`SkdnPanel.tsx`) | **TAMPIL ringkas** | Grid S/K/D/N tetap (konteks resmi bidan, fondasi §2A) tetapi deretan "D/S · D/K · N/D" diganti satu kalimat gloss manusia; tautan Panduan dipertahankan. Periode tidak diulang (sudah di baris status) |
| Tombol "Pindai ulang" di panel alur (`AgentFlowPanel.tsx:58-76`) | **TAMPIL — naik ke panel hasil** | Satu-satunya tombol utama halaman di tempat hasil dibaca (Apple Layout: terpenting di atas/depan). Logika POST/periode/busy tidak berubah, hanya pindah rumah |

### Analisis gambar referensi dashboard hijau modern (update 14 Des 2026)

Elemen dinilai dari deskripsi visual pada arahan update (tidak ada path file gambar referensi yang cocok di `design/exports/` — gambar remake existing di sana berbeda) dan **bukan untuk ditiru utuh**: struktur hero tunggalnya sejalan dengan rekomendasi di atas, tetapi sejumlah ornamen dan labelnya gagal uji Apple/NNGroup dan kejujuran data. Vonis: **ADOPSI** = ambil apa adanya, **ADAPTASI** = ambil maksudnya dengan bentuk SigapBalita, **HINDARI** = jangan dipakai di halaman ini.

| Elemen referensi | Vonis | Penilaian (Apple HIG / NNGroup / PAIR + kejujuran data) |
|---|---|---|
| Breadcrumb di atas judul | **HINDARI** | Redundan: menu samping sudah menunjukkan halaman aktif dan judul besar mengulanginya. Tiga isyarat orientasi (breadcrumb + judul + pill periode) untuk satu halaman datar melanggar Apple "include just what's necessary" dan menambah beban baca tanpa mengubah keputusan. Breadcrumb hanya berharga pada hierarki dalam (3+ level), yang tidak dimiliki nav bidan |
| Judul besar “Pindaian Agen” (serif) | **ADOPSI** | Hierarki teratas jelas (Apple Layout: terpenting di atas; Typography: serif hanya untuk judul). Ini sudah selaras identitas existing — pertahankan, tanpa breadcrumb/pill pendamping |
| Pill periode (“November 2026”) di kanan judul | **ADAPTASI** | Periode penting, tetapi pill adalah chip/badge dekoratif bila bukan kontrol pemilih periode. SigapBalita tidak punya pemilih periode di halaman ini (periode mengikuti impor terkonfirmasi, `AgentTracePage.tsx:44-57`). Bentuk final: teks muted inline pada baris status data — periode disebut sekali, tidak diulang di pill, hero, dan judul SKDN |
| Hero card hijau gelap “Hasil pindai terbaru” sebagai satu panel hasil | **ADAPTASI** | **Adopsi struktur, hindari kulitnya.** Satu hero hasil tunggal menguatkan rekomendasi “satu panel hasil, bukan empat panel” dan hierarki hasil>proses. Tetapi blok hijau gelap penuh membalik *deference*: chrome mendominasi konten, menekan bobot breakdown/SKDN, kontras/print lebih rapuh, dan terkesan template SaaS generik. Bentuk SigapBalita: permukaan cream existing + hairline + aksen emerald, hijau gelap hanya pada tombol utama/penanda kecil. Judul hero sebaiknya kalimat hasil (“12 anak perlu dikunjungi”), bukan label generik “Hasil pindai terbaru” |
| Maskot di dalam hero | **HINDARI** | Dekorasi murni di titik keputusan: tidak menyandi angka, memakan ruang hero, dan mendorong statistik menjadi tumpang-tindih. NNGroup (complex apps butir 8): grafis superfluous mempersulit pencarian visual; Apple: setiap elemen harus mendapatkan tempatnya. Maskot (bila tim ingin mempertahankan kehangatan brand) cukup di empty-state/landing, bukan pada kartu hasil yang dibaca bidan untuk bertindak |
| Tiga statistik tumpang-tindih (7 / 7 / 93,8%) menimpa tepi hero | **ADAPTASI isi, HINDARI bentuk overlap** | **Isi 3 angka: adopsi** (selaras §4, sudah diturunkan dari tugas). **Bentuk overlap kartu-di-atas-kartu: hindari** — alignment patah (Apple Layout), rawan terpotong/bergeser di lebar tablet sempit, dan menciptakan kesan kedalaman dekoratif baru (panel bertumpuk dalam baju baru). Angka identik 7/7 juga menuntut label pembeda yang sangat jelas (“perlu dikunjungi” vs “menunggu keputusan Anda”), bukan sekadar posisi. Angka 93,8%: hanya jujur bila labelnya cakupan + penyebut tampil bersamanya (mis. “45 dari 48 anak sasaran datang ditimbang — 93,8%”, koma desimal Indonesia); persen tanpa penyebut tidak boleh berdiri sendiri |
| Kolom kanan: kartu aksi berisi tombol-tombol | **ADAPTASI** | **Adopsi keberadaan aksi yang terlihat, hindari pemisahannya ke kartu kanan.** Aksi utama yang terpisah dari angka hasil di kolom lain memecah grouping terkait (Apple Layout: group related items) dan di layar sempit aksi jatuh jauh di bawah hasil. Bentuk final: satu aksi utama “Pindai ulang” di dalam panel hasil itu sendiri (grup yang sama dengan statistik), satu pemicu teks popup — bukan deretan tombol kotak yang bersaing |
| Kartu tren garis Jul–Nov di kolom kanan | **HINDARI di halaman ini** | **Masalah kejujuran data, bukan selera visual.** Garis tren mengimplikasikan deret waktu bulanan yang kontinu; data halaman ini hanya siklus berjalan + satu pembanding `previous` (`AgentBriefPanel.tsx:45-70`) — tidak ada deret Jul–Nov yang bisa digambar tanpa mengarang titik. Tren cakupan adalah dashboard analitis (NNGroup: analitis untuk pemikiran/penelitian lanjutan, rumahnya Evaluasi/Panduan), bukan operasional siklus ini. Bila kelak riwayat SKDN bulanan nyata tersedia dari impor, grafiknya lahir di halaman Evaluasi dengan sumbu + label eksplisit — bukan garis hiasan tanpa data di kolom kanan halaman hasil |
| Kartu SKDN di kolom kanan | **ADOPSI bentuk ringkas, ADAPTASI isi** | Kartu SKDN kecil berdampingan breakdown sudah rekomendasi final. Isi wajib jujur: grid S/K/D/N + gloss manusia. **Label “skor akurasi” untuk D/S: HINDARI mutlak** — D/S adalah *cakupan partisipasi* (D÷S, `fondasi-posyandu.md:34`), bukan akurasi model/daftar; label akurasi menggeser makna dari “berapa luas layanan” ke “seberapa benar agen”, mengembangkan kepercayaan berlebih (PAIR kalibrasi kepercayaan; HAX G11: kehadiran penjelasan/angka semu dapat memicu automation bias) padahal inti pindaian deterministik dan tidak probabilistik. Tulis apa adanya: “93,8% dari sasaran sudah ditimbang bulan ini” |
| Daftar penyebab di bawah-kiri dengan ikon berwarna per penyebab + bar | **ADAPTASI bar+label, HINDARI ikon kategorinya** | **Adopsi:** daftar penyebab terurut + panjang bar proporsional + count eksplisit (NNGroup: length diproses preatentif, warna tidak menyandi besaran). **Hindari ikon berwarna per baris:** ikon kategori (kalender/timbangan/suntik dsb.) mengarang taksonomi visual di luar data — `flag_breakdown` hanya memberi label+count per kode (`FlagBreakdownPanel.tsx:31-59`), dan ikon yang tidak terikat langsung pada kode terverifikasi akan menyiratkan sub-jenis penyebab yang tidak ada di data; warna-warni per baris juga bersaing dengan label teks dan gagal untuk sebagian pembaca buta warna. Label teks manusia adalah penyandi; bila aksen perlu, cukup satu penanda netral/terracotta untuk kategori penanda-sumber yang sudah ada, bukan ikon berbeda tiap baris |
| Dua kolom: kiri penyebab lebar, kanan tren+SKDN | **ADAPTASI** | Dua kolom desktop untuk breakdown+SKDN di bawah panel hasil sudah rekomendasi final (menumpuk di sempit). Kolom kanan referensi yang menampung aksi+tren+SKDN sekaligus membuat SKDN terdorong dan hasil terpecah tiga tempat — setelah tren dan kartu aksi ditolak, kolom kanan menyusut menjadi satu kartu SKDN saja, dan struktur kembali: hero hasil penuh → breakdown | SKDN |
| Bayangan/kartu bertumpuk & hijau generik template SaaS | **HINDARI** | Shadow berlapis + overlap + hijau gelap generik adalah “panel bertumpuk” versi existing dalam kemasan baru: melanggar Apple Simplicity/Craft (hairline, whitespace, maks. dua typeface, warna dipakai judiciously) dan mengaburkan identitas cream/emerald/terracotta + tipografi existing SigapBalita. Depth cukup satu: modal di atas halaman; sisanya permukaan datar ber-hairline |

**Sintesis:** referensi ini memvalidasi satu hal besar — **hero hasil tunggal dengan 3 statistik di puncak halaman** — dan rekomendasi final memang mengadopsinya. Semua yang membuatnya terlihat “dashboard modern” (maskot, overlap, tren tanpa data, “skor akurasi”, ikon kategori, breadcrumb+pill, hijau gelap penuh) adalah clutter atau ketidakjujuran data yang **ditolak**, bukan dipindah ke tempat lain di halaman.

## Pemetaan ke komponen existing

| Komponen | Berubah apa | Tetap apa |
|---|---|---|
| `AgentTracePage.tsx` | Susunan total: hapus paragraf intro (`:61-66`); `ImportStatusStrip` diganti baris status; `AgentBriefPanel` menjadi panel hasil tunggal; `AgentFlowPanel` diganti pemicu + modal; state `showRawTrace` (`:39`) dihapus; `onMount` fetch `agentTrace()` tetap memuat `toolCalls` untuk isi popup | Fetch trace (`:26-36`), logika periode `confirmedPeriod/scanPeriod/scanLabel` (`:44-57`), props `data/busy/act`, halaman approval terpisah tidak disentuh |
| `AgentBriefPanel.tsx` | Heading "Ringkasan siklus ini" → kalimat hasil; label statistik diganti manusia; delta sebelumnya & ikon bot dihapus; `brief-warn` menjadi satu baris teks; `brief-chips/reason-chip` → baris teks per RT; render `suggestions` dihapus dari halaman ini | Sumber data sama (`tasks_total`, `pending`, `dPerS`, `rt_load`, `rt_drop`); kondisi tampil hanya bila `agent_brief` ada (`AgentTracePage.tsx:70-72`) — keadaan kosong kini ditangani panel hasil dengan kalimat + tombol pindai |
| `agentTrace/AgentFlowPanel.tsx` → popup | Panel inline berubah menjadi modal "Cara agen menyusun daftar": header panel, chip mode, dan tombol pindai keluar dari komponen ini; langkah menjadi daftar bernomor 1–5; fakta chip dihapus (boleh jadi kalimat teks); catatan agen menjadi paragraf penutup tanpa strip; footer mode satu baris teks; raw trace & tombol "Detail teknis" dihapus | Isi langkah (`step.title/description`, `TOOL_NAME_LABEL` fallback `:107-117`), teks penjelasan mode (`:48-52`), dan `agent_narrative` (`:151-176`) dipakai ulang; aksi pindai POST hidup kembali sebagai tombol panel hasil dengan handler yang sama (`:63-73`) |
| `agentTrace/FlagBreakdownPanel.tsx` | Judul diganti manusia ("Kenapa anak-anak ini masuk daftar"); ikon `FlagIcon` per baris dihapus; urutan dijamin menurun; empty-state maskot → kalimat teks | Data `flag_breakdown`, proporsi bar terhadap count terbesar (`:51`), count eksplisit, warna aksen khusus penanda sumber bila dipertahankan sebagai penguat kategori (bukan penyandi kuantitas) |
| `agentTrace/SkdnPanel.tsx` | Judul tidak mengulang periode; deretan rasio `D/S · D/K · N/D` (`:46-49`) diganti satu kalimat gloss manusia yang dihitung dari `S/D/N`; angka sedikit diperkecil hierarkinya dibanding hasil | Grid S/K/D/N (`:17-22`), tautan "artinya di Panduan → SKDN", sumber `summary` yang sama |
| `agentTrace/ImportStatusStrip.tsx` | Panel + chip status + tombol outline berubah menjadi fungsi/komponen baris status satu kalimat (props `onDetail` existing dapat dipertahankan) | Fetch `latestImport()`, penentuan `confirmed/blocked` (`:27-29`), seluruh kalimat status existing (`:49-56`) dipakai ulang hampir utuh — hanya chrome-nya yang hilang |

Tidak berubah di luar halaman: endpoint (`api.agent.run`), invariant hasil selalu `PENDING_MIDWIFE_APPROVAL`, halaman Impor Data dan
Validasi Impor sebagai rumah urusan impor, halaman antrean sebagai rumah approval per anak, dan data audit `tool_calls` di server.

## Risiko & pertanyaan terbuka

1. **Belum teruji pada bidan/kader nyata (risiko utama).** Satu siklus penuh dengan data mereka sendiri belum pernah dijalankan
   (`validasi-pengguna.md:29-32`). Uji wajib: bidan membuka halaman ini di perangkatnya sendiri, picu utama ditemukan <5 detik tanpa
   diarahkan, label "Cara agen menyusun daftar" dipahami tanpa penjelasan, dan bidan dapat mengatakan kembali batas agen (tidak
   mengirim/mutuskan) dari satu baris status. Gagal pada satu titik → revisi label, bukan menambah paragraf.
2. **Modal menutupi angka hasil.** Bila bidan ingin memeriksa "12 anak" sambil membaca langkah, modal menghalangi sumber itu
   (kelemahan modal yang diakui NNGroup). Mitigasi bawaan: popup hanya berisi penjelasan, bukan data keputusan; bila uji menunjukkan
   kebutuhan membandingkan, fallback resmi adalah Opsi B expandable.
3. **Menghapus raw trace dari UI bidan mengubah invariant tercatat** `feature-map.md:94` ("nama tool teknis hanya tampil di balik
   'Detail teknis'") dan bisa mengurangi bahan cerita demo untuk juri lomba yang ingin melihat jejak agen. Keputusan sadar tim:
   jejak langkah polos di popup tetap menunjukkan cara kerja agen; raw trace tetap ada sebagai data audit server. Bila juri adalah
   audiens yang dilayani halaman ini pada demo, tim boleh memilih kompromi "raw trace collapsed di kaki popup khusus konteks demo" —
   tetapi itu menambah level ketiga dan harus diakui sebagai pengecualian demo, bukan desain bidan.
4. **Label manusia perlu uji kosakata.** "Perlu dikunjungi", "menunggu keputusan Anda", "datang ditimbang bulan ini" adalah usulan
   berdasar bahasa fondasi, belum ditanyakan ke bidan. Pertanyaan terbuka: apakah bidan lebih nyaman dengan "perlu dikunjungi" atau
   istilah posyandu setempat? Apakah "Anda" terasa tepat, atau nama peran ("Bidan") lebih jelas saat layar dibagikan ke kader?
5. **Pembulatan persen.** Pada satu posyandu (~48 anak), satu anak ≈ 2 poin persen; persen bilangan bulat + penyebut ("… dari 48
   anak") mengurangi false precision, tetapi perubahan kecil antarbulan bisa tak terlihat. Pertanyaan terbuka: tampilkan juga count
   mentah D dari S di kalimat gloss SKDN (sudah direncanakan) agar bidan tidak bergantung pada persen saja.
6. **Status memblokir harus tetap bersuara.** Baris status satu kalimat + tombol nonaktif adalah satu-satunya tempat UI boleh
   "berisik" (terracotta) di halaman ini. Pastikan keadaan ditolak-utuh tetap mengarahkan ke Validasi Impor/unggah ulang seperti
   kalimat existing `ImportStatusStrip.tsx:54`, bukan sekadar "belum dikonfirmasi".
7. **Aksesibilitas modal & bar.** Modal wajib `aria-labelledby` ke judulnya, fokus masuk ke modal dan kembali ke pemicu, urutan tab
   tidak bocor ke latar; bar alasan wajib membawa count teks (bukan warna saja) — kontras warna bukan satu-satunya penyandi (NNGroup
   dashboards soal *color blindness*). Uji dengan keyboard dan ukuran teks besar sebelum selesai.
8. **Asumsi perangkat belum teruji.** Layout dua kolom breakdown/SKDN diasumsikan desktop/tablet lebar dan menumpuk di sempit; observasi di perangkat bidan sendiri (`validasi-pengguna.md:71-72`) dapat membalik asumsi ini.

## Daftar sumber

Semua URL berikut benar-benar difetch/ditemukan via search dalam riset ini. Akses: **14 Desember 2026**. Catatan: URL lama `pair-code.github.io/guidelines` yang disebut brief tidak dipakai karena chapter PAIR ditemukan dan difetch pada domain resminya
`pair.withgoogle.com`.

1. Nielsen Norman Group — "Progressive Disclosure" (Jakob Nielsen, 3 Des 2006): https://www.nngroup.com/articles/progressive-disclosure/
2. Nielsen Norman Group — "Dashboards: Making Charts and Graphs Easier to Understand" (Page Laubheimer, 18 Jun 2017):
   https://www.nngroup.com/articles/dashboards-preattentive/
3. Nielsen Norman Group — "Modal & Nonmodal Dialogs: When (& When Not) to Use Them" (Therese Fessenden, 23 Apr 2017):
   https://www.nngroup.com/articles/modal-nonmodal-dialog/
4. Nielsen Norman Group — "8 Design Guidelines for Complex Applications" (Kate Kaplan, 8 Nov 2020):
   https://www.nngroup.com/articles/complex-application-design/
5. Google PAIR — People + AI Guidebook, "Explainability + Trust": https://pair.withgoogle.com/chapter/explainability-trust
6. Google PAIR — People + AI Guidebook, "Mental Models": https://pair.withgoogle.com/chapter/mental-models/
7. Microsoft HAX Toolkit — "Guidelines for Human-AI Interaction" (gambaran 18 pedoman): https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines
8. Microsoft HAX Toolkit — "Guideline 11: Make clear why the system did what it did": https://www.microsoft.com/en-us/haxtoolkit/guideline/make-clear-why-the-system-did-what-it-did
9. Microsoft HAX Toolkit — "Guideline 1: Make clear what the system can do": https://www.microsoft.com/en-us/haxtoolkit/guideline/make-clear-what-the-system-can-do/
10. Apple Developer — Human Interface Guidelines (fundamentals: Hierarchy, Harmony, Consistency; rujukan Layout/Typography):
    https://developer.apple.com/design/human-interface-guidelines
11. Apple Developer — HIG "Design principles" (Simplicity: "removes the unnecessary… Include just what's necessary"):
    https://developer.apple.com/design/human-interface-guidelines/design-principles.md
12. Apple Developer — HIG "Layout" (urutan kepentingan, negative space, progressive disclosure):
    https://developer.apple.com/design/human-interface-guidelines/layout.md
13. Apple Developer — HIG "Typography" (hierarki weight/size/color, minimalkan typeface): https://developer.apple.com/design/human-interface-guidelines/typography.md

Sumber internal yang dirujuk dengan file:baris (bukan URL): `fondasi-posyandu.md`, `validasi-pengguna.md`, `feature-map.md`,
`src/client/views/bidan/AgentTracePage.tsx`, `src/client/views/bidan/AgentBriefPanel.tsx`,
`src/client/views/bidan/agentTrace/AgentFlowPanel.tsx`, `src/client/views/bidan/agentTrace/FlagBreakdownPanel.tsx`,
`src/client/views/bidan/agentTrace/SkdnPanel.tsx`, `src/client/views/bidan/agentTrace/ImportStatusStrip.tsx`.
