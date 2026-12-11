# Fondasi Masalah & Cetak Biru Proyek: Co-Pilot Pengadaan APJ Apotek Mandiri

> **Status — DIARSIPKAN 11 Desember 2026:** Dokumen ini **tidak lagi dipakai**. Fondasi aktif proyek adalah [`fondasi-posyandu.md`](fondasi-posyandu.md) (SigapBalita — bidan penanggung jawab + kader Posyandu). Isi di bawah dipertahankan hanya sebagai arsip arah ide lama (pengadaan APJ) dan tidak menjadi dasar scope, proposal, atau klaim lomba.

Dokumen ini membedah akar masalah operasional, ekonomi, dan regulasi di balik pengadaan obat pada apotek mandiri di Indonesia sebagai dasar kajian tim serta fondasi arsitektur proyek Software Development — Tech League GDGoC IPB 2026 (Agentic Era: Human-AI Collaboration in the Digital Economy).

## Daftar Isi

1. [Definisi Fokus Tunggal](#1-definisi-fokus-tunggal-syarat-inti-lomba)
2. [Anatomi Masalah Fundamental di Lapangan](#2-anatomi-masalah-fundamental-di-lapangan)
3. [Peta Kompetitor & Celah Diferensiasi](#3-peta-kompetitor--celah-diferensiasi)
4. [Arsitektur Solusi: Mengapa Harus AI Agent + HITL?](#4-arsitektur-solusi-mengapa-harus-ai-agent--hitl)
5. [Fondasi Skema Data MVP](#5-fondasi-skema-data-mvp-minimal--cukup-untuk-demo)
6. [Checklist Validasi Lapangan Sebelum Ngoding Penuh](#6-checklist-validasi-lapangan-sebelum-ngoding-penuh)
7. [Referensi Regulasi & Sumber Pasar](#7-referensi-regulasi--sumber-pasar)

---

## 1. Definisi Fokus Tunggal (Syarat Inti Lomba)

- **Pelanggan Utama:** Apoteker Penanggung Jawab (APJ) yang mengelola operasional pengadaan di apotek mandiri skala UMKM.
- **Masalah Utama:** Pengadaan obat lintas Pedagang Besar Farmasi (PBF) dan penanganan stok mendekati kedaluwarsa (near-expired) masih dilakukan secara manual lintas kanal (buku defekta, WhatsApp sales, Excel), yang memicu kebocoran margin sekaligus risiko pelanggaran kepatuhan dokumen legal Surat Pesanan (SP).

> **Analogi Sistemik (DNA PMO di DOTS TBC):** Sama seperti Pengawas Menelan Obat (PMO) yang perannya secara protokol wajib dipegang manusia sementara pemantauan rutin bisa diotomatisasi, APJ secara hukum wajib memegang otoritas akhir atas Surat Pesanan dan retur obat. AI berperan sebagai *autonomous back-office worker* yang mengerjakan analisis berat, sementara APJ memegang gerbang persetujuan (Human-in-the-Loop).

## 2. Anatomi Masalah Fundamental di Lapangan

Masalah pengadaan apotek mandiri bukan sekadar "kurang rapi mencatat stok". Ada empat lapisan friksi struktural yang saling mengunci:

### A. Fragmentasi Multi-PBF dan Kalkulasi Harga yang Tidak Transparan

Apotek mandiri jarang bergantung pada satu distributor saja karena faktor ketersediaan barang, kuota principal, dan selisih margin. Dalam praktiknya, APJ harus membandingkan penawaran dari 5 hingga 15 PBF lokal setiap minggu yang datang dalam format tidak seragam (PDF daftar harga, file Excel, atau pesan broadcast WhatsApp sales).

Keputusan beli yang optimal tidak ditentukan oleh harga dasar saja, melainkan kombinasi empat variabel (Apotek Digital, 2025):

| Variabel Harga | Makna Operasional | Dampak ke Arus Kas Apotek |
| --- | --- | --- |
| HNA (Harga Nett Apotek) | Harga beli dasar dari PBF per kemasan sebelum diskon dan PPN | Basis utama pembentuk Harga Jual Apotek (HJA) |
| Diskon Faktur & Cashback | Potongan persen bertingkat (sering bersyarat minimal qty) | Selisih diskon 2%–5% antar-PBF langsung menentukan margin bersih |
| PPN (11%) | Pajak pertambahan nilai di atas harga neto pasca-diskon | Mempengaruhi harga modal riil sebelum dibandingkan ke HET |
| TOP (Term of Payment) | Tempo kredit pembayaran (misalnya 14, 21, atau 30 hari) | PBF dengan harga sedikit lebih tinggi tapi TOP 30 hari sering lebih aman bagi likuiditas |

Karena membandingkan variabel ini secara manual untuk puluhan item defekta memakan waktu berjam-jam, banyak APJ akhirnya memesan ke PBF yang paling cepat membalas WhatsApp — bukan yang paling efisien secara margin.

### B. Perencanaan Stok Masih Intuitif, Belum Berbasis Data

Sesuai Permenkes No. 73 Tahun 2016 tentang Standar Pelayanan Kefarmasian di Apotek, pengelolaan sediaan farmasi mencakup perencanaan, pengadaan jalur resmi, penerimaan, penyimpanan berbasis FEFO (*First Expire First Out*) dan FIFO, hingga pengendalian dan pemusnahan.

Namun, studi lapangan pada apotek swasta mandiri menunjukkan bahwa perencanaan obat di praktik sehari-hari umumnya masih dilakukan secara informal melalui buku defekta dan intuisi perputaran barang — tanpa perhitungan terukur untuk *safety stock*, *reorder point* (ROP), maupun klasifikasi prioritas ABC/VEN (Asian Publisher, Studi Kasus Apotek X Sumenep).

Akibatnya, apotek mengalami dua kebocoran sekaligus: kekosongan obat laku (*stockout*) yang menghilangkan omzet dan kelebihan beli (*overstock*) yang berujung kedaluwarsa.

### C. Kebocoran Margin Akibat Obat Near-Expired yang Terlambat Diretur

Salah satu kebocoran terbesar pada apotek mandiri adalah obat yang melewati masa berlaku (Apotek Digital, September 2026). Secara prosedural, obat mendekati kedaluwarsa dapat diajukan kembali (*retur*) ke PBF asal — tetapi retur **bukan hak hukum yang dijamin peraturan**. Menurut CDOB (PerBPOM No. 20/2025 butir 6.15 dan 6.17), penerimaan obat kembalian mengikuti persyaratan produsen/fasilitas distribusi lain serta syarat dan perjanjian antar para pihak, sehingga syaratnya berbeda antar-PBF/principal. Dalam praktik (panduan praktisi dan studi instalasi farmasi), syarat yang berulang antara lain:

- **Jendela waktu yang berbeda tiap PBF:** ada PBF yang menerima retur di bulan ED, 1, 3, atau 6 bulan sebelum ED, bahkan ada yang tidak menerima retur near-ED sama sekali. Angka 3–6 bulan di regulasi adalah ambang *penandaan* obat mendekati kedaluwarsa (PerBPOM No. 5/2026 Lampiran butir 2.34 huruf k), bukan jendela retur — jadwal deteksi internal karena itu harus dibuat sebelum jendela retur terdekat dari kebijakan tiap PBF.
- **Syarat dokumen:** pengajuan lazimnya memerlukan TTRB (Tanda Terima Retur Barang) yang ditandatangani APJ serta salinan faktur pembelian asli agar PBF dapat memverifikasi kecocokan nomor batch.
- **Pengecualian kategori:** sejumlah panduan praktisi melaporkan obat yang dibeli dengan diskon maksimal, produk generik tertentu, OTC, atau prekursor sering dikecualikan dari kebijakan retur PBF. Rincian ini wajib dikonfirmasi per PBF, bukan dikutip dari satu sumber.

**Konsekuensi gagal retur:** Barang kedaluwarsa yang tidak bisa diretur menjadi kerugian penuh (*dead loss*) dan wajib dimusnahkan dengan inventarisasi produk serta Berita Acara Pemusnahan yang didokumentasikan (PerBPOM No. 5/2026 butir 2.97); khusus Narkotika, Psikotropika, dan Prekursor Farmasi, pemusnahan wajib disaksikan petugas Dinas Kesehatan dan/atau UPT BPOM setempat dengan Berita Acara Pemusnahan (Permenkes No. 5/2023 Pasal 63–65).

### D. Beban Kepatuhan Hukum Surat Pesanan (SP)

Pengadaan obat ke PBF bukan transaksi PO bisnis biasa. Dasar hukum yang berlaku saat ini adalah PerBPOM No. 5/2026 (berlaku 6 April 2026, mencabut PerBPOM No. 24/2021), Permenkes No. 5/2023 untuk Narkotika/Psikotropika/Prekursor Farmasi, PerBPOM No. 20/2025 (CDOB), dan PerBPOM No. 12/2025 untuk Obat-Obat Tertentu — semuanya berlandaskan UU No. 17/2023 tentang Kesehatan. (PerBPOM No. 40/2013 tentang prekursor sudah dicabut.) Setiap golongan obat memiliki aturan Surat Pesanan yang terpisah:

| Jenis Surat Pesanan | Cakupan Obat | Aturan Kritis yang Harus Ditegakkan Sistem |
| --- | --- | --- |
| SP Reguler (Umum) | Obat bebas, bebas terbatas, obat keras non-khusus | Bisa berisi beberapa item dalam satu SP ke PBF yang sama |
| SP Prekursor Farmasi | Obat mengandung zat prekursor (misalnya pseudoefedrin, efedrin, fenilpropanolamin) | SP hanya berlaku untuk prekursor dan terpisah dari pesanan obat lain (Permenkes No. 5/2023 Pasal 34); boleh memuat satu/beberapa jenis prekursor. SP manual wajib memuat nama jelas & nomor izin/SIPA APJ serta jumlah dalam angka dan huruf (PerBPOM No. 5/2026 butir 3.9) |
| SP OOT (Obat-Obat Tertentu) | Obat/bahan obat yang mengandung tramadol, triheksifenidil, klorpromazin, amitriptilin, haloperidol, ketamin, dan/atau dekstrometorfan — termasuk produk kombinasi (PerBPOM No. 12/2025 Pasal 2) | Pengadaan dan penyaluran wajib berdasarkan SP sesuai CDOB (PerBPOM No. 20/2025 butir 12.15); sistem menandai status OOT dari zat aktif dan memisahkan dokumennya untuk pengawasan |
| SP Psikotropika & Narkotika | Golongan psikotropika dan narkotika | Terpisah dari pesanan obat lain; psikotropika boleh beberapa jenis dalam satu SP, sedangkan **SP Narkotika hanya untuk 1 jenis narkotika** (Permenkes No. 5/2023 Pasal 34 ayat (3)) dan hanya dari PBF berizin khusus penyaluran narkotika (PerBPOM No. 5/2026 butir 3.1) |

Selain pemisahan golongan, syarat Surat Pesanan elektronik ditetapkan dalam Lampiran PerBPOM No. 5/2026 butir 2.9 (umum) dan 3.8 (NPP):

- Sistem elektronik wajib menjamin otoritas penerbitan SP hanya dapat dilakukan oleh **penanggung jawab fasilitas pelayanan kefarmasian** dan memfasilitasi kajian legalitas/kualifikasi pemasok serta kewajaran pesanan. APJ yang berhalangan dapat mendelegasikan kepada apoteker lain ber-SIPA maksimal 3 bulan, dengan pelaporan ke Dinas Kesehatan/UPT BPOM dan pemberitahuan ke pemasok (butir 2.14–2.16).
- SP elektronik wajib mencantumkan nama fasilitas sesuai izin + nomor izin, alamat dan kontak fasilitas; nama jelas, kontak, dan nomor izin penanggung jawab; nama pemasok terkualifikasi beserta alamat dan kontak; nama obat, bentuk dan kekuatan sediaan, jumlah, dan isi kemasan penyaluran terkecil; nomor urut SP, kota, dan tanggal. (Kewajiban jumlah dalam angka dan huruf serta stempel sarana berlaku untuk SP manual — butir 2.10.)
- Sistem wajib menjamin ketertelusuran produk minimal 5 tahun terakhir, dapat menunjukkan dan memfasilitasi evaluasi/tarik data saat pemeriksaan, menyediakan backup elektronik, dan **memastikan pesanan elektronik terbukti diterima pemasok melalui pemberitahuan elektronik** (butir 2.9 huruf h–l). Arsip SP — beserta faktur pembelian/SPB yang disimpan bersatu — disimpan sekurang-kurangnya 5 tahun (butir 2.17 dan 2.19).

## 3. Peta Kompetitor & Celah Diferensiasi

Ekosistem software farmasi Indonesia saat ini terbelah menjadi dua kutub yang menyisakan celah besar di tengah:

| Kelompok Pemain | Contoh Eksisting | Kekuatan Utama | Celah yang Kita Isi |
| --- | --- | --- | --- |
| Marketplace B2B PBF | GPOS B2B (sudah punya SP Digital Prekursor), SwipeRx Belanja, Farmacare Order | Katalog dan perbandingan harga/diskon/ketersediaan lintas PBF partner dalam satu platform; SP digital dengan persetujuan APJ (GPOS) | Perbandingan terbatas pada PBF yang terdaftar di platform masing-masing; penawaran langsung dari PBF lokal/sales di luar platform (WA, PDF, Excel) tidak masuk ke perbandingan |
| POS & ERP Apotek | Vmedis, Farmacare, Apotek Digital | Pencatatan kasir; kartu stok per batch & ED; defekta dengan forecasting/Pareto dan rekomendasi jumlah pesan (Vmedis, Farmacare); SP otomatis/cetak SP dari defekta; peringatan ED; input faktur AI (Farmacare, Apotek Digital) | Data hanya berasal dari transaksi/katalog internal platform; belum ditemukan optimasi lintas pricelist eksternal, pemecahan SP per golongan otomatis, dan draf retur near-ED dengan pencocokan batch–faktur |
| **Co-Pilot Pengadaan APJ (Proyek Kita)** | Agentic Procurement Layer | Vendor-agnostic & otonom: memindai stok + ED, membandingkan katalog multi-PBF lintas format, memecah SP sesuai golongan hukum, menyiapkan draf retur near-ED, dan mengunci eksekusi di gerbang HITL APJ | Menjembatani data inventaris internal dengan realitas belanja multi-PBF secara legal dan teraudit |

## 4. Arsitektur Solusi: Mengapa Harus AI Agent + HITL?

Agar proyek tidak jatuh ke perangkap "sekadar chatbot", setiap komponen sistem harus memisahkan tugas Agen Otonom dan Otoritas Manusia (APJ) secara tegas.

### Peran Agen Otonom (Multi-Step Tool Calling)

- **`scan_inventory_risks()`** — Membaca stok aktual, rata-rata penjualan harian (*burn rate*), dan lead time PBF untuk menghasilkan daftar obat di bawah Reorder Point, sekaligus mendeteksi batch yang mendekati ED (sesuai kebijakan retur tiap PBF, lebih awal dari jendela retur terdekat agar draf retur masih sempat diajukan).
- **`parse_pbf_pricelist(file_or_text)`** — Mengubah katalog harga tidak terstruktur dari berbagai PBF (PDF, CSV, atau copy-paste pesan WhatsApp sales) menjadi tabel harga terstandar (HNA, diskon, PPN, harga neto per kemasan terkecil, minimal qty, dan TOP).
- **`optimize_procurement_plan()`** — Membandingkan seluruh PBF yang tersedia untuk tiap item defekta, menghitung split order paling hemat tanpa melanggar batas TOP, dan secara otomatis mengelompokkan item ke keranjang terpisah: SP Reguler, SP Prekursor, SP OOT, serta Draf Retur Near-ED (lengkap dengan tautan nomor batch dan nomor faktur pembelian asal).
- **`request_apj_approval(draft_bundle_id)`** — Mengunci seluruh draf pada status `PENDING_APJ_APPROVAL`, menghitung skor risiko & anomali (misalnya harga naik >15% dari pembelian terakhir, ada item Prekursor/OOT, atau pergantian PBF baru), lalu mengirimkannya ke Approval Queue APJ.
- **`dispatch_approved_po(sp_id)`** — Hanya dapat dieksekusi jika status dokumen sudah `APPROVED_BY_APJ`. Tool ini menerbitkan Surat Pesanan (isi sesuai syarat SP elektronik/manual PerBPOM No. 5/2026, termasuk nomor urut, kota/tanggal, dan identitas penanggung jawab), mengirimkannya ke email/webhook PBF tujuan, menunggu bukti penerimaan elektronik dari pemasok, dan menyimpan immutable audit log untuk ketertelusuran 5 tahun.

### Gerbang Human-in-the-Loop (Aturan Guardrail Mutlak)

Agen dilarang keras mengirim PO atau retur secara otomatis. Eksekusi wajib berhenti menunggu persetujuan APJ pada 4 kondisi pemicu (HITL triggers):

1. **Otoritas Hukum SP:** Setiap penerbitan Surat Pesanan (khususnya SP Prekursor dan OOT) wajib melalui otorisasi APJ dengan verifikasi SIPA/PIN.
2. **Anomali Harga / Margin:** Harga neto PBF termurah naik di atas ambang batas (misalnya >10%–15%) dibanding faktur pembelian terakhir.
3. **Perubahan Pemasok:** Agen merekomendasikan pemindahan pembelian ke PBF baru yang belum pernah memasok item tersebut.
4. **Pengajuan Retur Near-ED:** APJ wajib memverifikasi kondisi fisik kemasan (masih utuh/layak retur) sebelum draf TTRB dikirim ke sales PBF.

## 5. Fondasi Skema Data MVP (Minimal & Cukup untuk Demo)

| Tabel / Entitas | Kolom Kunci yang Wajib Ada | Fungsi dalam Alur Agen |
| --- | --- | --- |
| `medicines` | `id`, `name`, `active_ingredient`, `dosage_form`, `strength`, `unit_pack`, `regulatory_class` (`REGULER`, `PREKURSOR`, `OOT`, `PSIKOTROPIKA`, `NARKOTIKA`), `reorder_point`, `avg_daily_sales` | Dasar deteksi defekta dan aturan pemisahan jenis SP |
| `inventory_batches` | `id`, `medicine_id`, `batch_number`, `expiry_date`, `qty_remaining`, `source_pbf_id`, `purchase_invoice_no`, `purchase_price_net` | Dasar deteksi near-ED dan pencocokan faktur asli untuk retur |
| `pbf_suppliers` | `id`, `name`, `address`, `email`, `whatsapp`, `return_window_days` (mis. 90 atau 120), `default_top_days` | Referensi tujuan SP, kebijakan retur, dan kanal pengiriman PO |
| `pbf_offers` | `id`, `pbf_id`, `medicine_id`, `hna`, `discount_pct`, `ppn_pct`, `net_price`, `min_qty`, `top_days`, `raw_source_file` | Hasil ekstraksi tool `parse_pbf_pricelist` untuk komparasi |
| `purchase_orders_drafts` | `id`, `sp_number`, `sp_type`, `pbf_id`, `status` (`DRAFT`, `PENDING_APJ_APPROVAL`, `APPROVED`, `REJECTED`, `DISPATCHED`), `risk_flags_json`, `total_estimated_savings`, `approved_by_sipa`, `approved_at` | Inti dari alur HITL dan generator PDF Surat Pesanan |
| `audit_logs` | `id`, `actor_type` (`AI_AGENT` / `APJ_HUMAN`), `action`, `tool_name`, `payload_snapshot`, `decision_reason`, `created_at` | Bukti ketertelusuran 5 tahun (PerBPOM No. 5/2026 butir 2.17) dan live trace saat demo juri |

## 6. Checklist Validasi Lapangan Sebelum Ngoding Penuh

Panduan wawancara lapangan lengkap (termasuk klinik kampus) ada di [`panduan-wawancara-klinik-kampus.md`](panduan-wawancara-klinik-kampus.md). Gunakan hasil wawancara singkat ke 1–2 APJ apotek mandiri untuk memvalidasi asumsi berikut sebelum menyusun proposal final:

1. Berapa jumlah rata-rata PBF aktif yang dipakai apotek dalam satu bulan, dan dalam format apa daftar harga/promo biasanya masuk?
2. Berapa lama waktu yang dihabiskan APJ per minggu untuk menyusun defekta, membandingkan PBF, dan menulis/memisahkan SP Reguler vs. Prekursor/OOT?
3. Berapa rata-rata batas waktu retur near-ED dari PBF langganan mereka (3 bulan atau 6 bulan sebelum ED), dan apakah pernah ada obat gagal retur karena lupa cek batch atau faktur?
4. Bagian mana dari draf SP yang paling ingin dicek ulang oleh APJ sebelum klik Approve (jumlah, harga neto, PBF tujuan, atau kategori prekursor)?

## 7. Referensi Regulasi & Sumber Pasar

Hasil verifikasi sumber primer dan kompetitor (status berlaku/dicabut, koreksi klaim, dan batas bukti) tersedia di [`verifikasi-regulasi-kompetitor.md`](verifikasi-regulasi-kompetitor.md). Regulasi yang berlaku per Desember 2026:

- BPOM RI — PerBPOM No. 5 Tahun 2026 tentang Pengawasan Pengelolaan Obat dan Bahan Obat di Fasilitas Pelayanan Kefarmasian dan Fasilitas Lain (berlaku 6 April 2026; mencabut PerBPOM No. 24/2021)
- Kementerian Kesehatan RI — Permenkes No. 5 Tahun 2023 tentang Narkotika, Psikotropika, dan Prekursor Farmasi (SP per golongan, Pasal 34; pemusnahan NPP, Pasal 63–65)
- BPOM RI — PerBPOM No. 20 Tahun 2025 tentang Standar Cara Distribusi Obat yang Baik (menggantikan PerBPOM No. 9/2019)
- BPOM RI — PerBPOM No. 12 Tahun 2025 tentang Obat-Obat Tertentu yang Sering Disalahgunakan (menggantikan PerBPOM No. 10/2019)
- Kementerian Kesehatan RI — Permenkes No. 73 Tahun 2016 tentang Standar Pelayanan Kefarmasian di Apotek (masih berlaku; ruang lingkup apotek)
- Asian Publisher (Journal of Health and Nursing) — Perencanaan dan Pengadaan Obat di Apotek X Sumenep Berdasarkan Permenkes No. 73 Tahun 2016
- GPOS.ID — GPOS B2B: E-Commerce Farmasi, SP Digital Prekursor, dan E-Invoice
- SwipeRx — SwipeRx Belanja: Marketplace Pengadaan Apotek
- Farmacare — Farmacare Order (perbandingan harga lintas PBF dalam platform) dan alur retur produk ke PBF
- Vmedis — Software Apotek (kartu stok batch/ED, *smart forecasting*, cetak SP)
- Apotek Digital — Software Apotek (fitur AI faktur, rekomendasi pembelian, Pareto); artikel blognya dipakai hanya sebagai rujukan praktik, bukan dasar pasal
