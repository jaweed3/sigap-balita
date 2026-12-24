# Sample Data Sintetis: Co-Pilot Kunjungan Rumah Balita Posyandu

Diperbarui 24 Desember 2026. Seluruh nama, alamat, dan catatan di folder ini **fiktif** dan dibuat hanya untuk pengembangan/demo. Strukturnya meniru format resmi publik, bukan menyalin data siapa pun.

## Cara membuat ulang

```bash
python3 scripts/generate-sample-data.py
```

Generator deterministik (seed 42). Menghasilkan `children.csv` (48 anak), `measurements.csv` (penimbangan Jun–Nov 2026), `immunizations.csv`, `expected-flags.csv`, dan `design.json`.

## Pemetaan format resmi → file CSV

| Sumber resmi publik | Bentuk aslinya | Bentuk di sample-data |
| --- | --- | --- |
| Register bayi/balita Posyandu (Format 2, Pedoman Pencatatan dan Pelaporan Posyandu Kemenkes) | Kolom: nomor urut, nama bayi/balita, tanggal lahir, berat lahir, nama ayah, nama ibu, kelompok dasawisma, lalu berat bulanan Jan–Des dengan kode di bawahnya: **N** (naik), **T** (tetap/turun), **O** (tidak datang bulan lalu), **B** (baru), **Δ/BGM** (di bawah garis merah) | `children.csv`: `child_alias`, `child_name_synthetic`, `date_of_birth`, `birth_weight_kg`, `mother_name_synthetic`, `dasawisma`, `rt_rw`, `has_kia_book`. `measurements.csv` adalah versi *tidy* dari kolom bulanan yang lebar itu: satu baris per anak per bulan (`period`, `weight_kg`, `height_cm`, `status_marker_from_source`). Kode N/T/O/B **tidak disimpan**, kode itu diturunkan scanner deterministik dari riwayat, persis seperti kader menurunkannya dari register. |
| Register Kohort Anak Balita dan Prasekolah (Kemenkes 2015) | NIK, nama, tanggal lahir, jenis kelamin, nama ibu, alamat + telepon, kepemilikan Buku KIA, kolom imunisasi, kolom layanan bulanan (tanggal, tempat, kode, berat) | NIK sengaja **diganti alias** `BAL-xxx` untuk MVP (lihat guardrail dan privasi di [`docs/arsitektur.md`](../docs/arsitektur.md); catatan lama di `docs/arsip/fondasi-posyandu.md`). Jenis kelamin, kepemilikan Buku KIA, imunisasi per antigen, dan tempat layanan (`place`) dipertahankan. |
| e-PPGBM (Sigizi Terpadu) | Data individu: identitas, tanggal lahir, jenis kelamin, alamat, tanggal pengukuran, berat & tinggi; sistem mengolahnya menjadi status gizi dan daftar balita tidak naik/BB kurang/gizi kurang/gizi buruk | `children` + `measurements` meniru variabel individunya. Kolom `status_marker_from_source` (`NORMAL`/`BGM`) meniru **status yang sudah dihitung sistem sumber**, aplikasi kita tidak menghitung ulang klasifikasi gizi (Permenkes 2/2020 adalah milik sistem sumber/bidan). |
| ASIK / SSI Mobile (imunisasi) | Pencarian sasaran (NIK atau nama+tgl lahir), antigen yang muncul mengikuti umur, tanggal & pos imunisasi | `immunizations.csv`: `antigen`, `dose_status` (`GIVEN`/`MISSED`), `date_given`, `due_date`, `place`. Jadwal antigen disederhanakan mengikuti Buku KIA 2024 (HB0, BCG, OPV, DPT-HB-Hib, RV, PCV, IPV, MR); status di file adalah status *menurut sumber*, bukan hasil mesin jadwal klinis. |

## Template 1 file: register lebar gaya Format 2 (`public/template-register.csv`)

Satu CSV untuk seluruh data, mengikuti buku Register Posyandu (Format 2): satu baris per anak berisi identitas, lalu per bulan kolom `bb_YYYY_MM` (berat, kg), `tb_YYYY_MM` (tinggi, cm), `ket_YYYY_MM` (isi `BGM` bila di bawah garis merah menurut sumber, kode N/T/O/B tidak diisi, scanner yang menurunkannya), dan per antigen katalog kolom `<antigen>_status` (`GIVEN`/`DUE`/`MISSED`) + `<antigen>_date`. Impor Halaman Impor Data menerima file ini sebagai mode utama; server memecahnya menjadi tiga tabel tidy yang sama dengan jalur 3 file, validasi per baris, verdict, dan threshold-nya identik. File `contoh-validasi/template-register-contoh.csv` adalah contoh terisi (6 anak) untuk mencoba.

Tidak ada template CSV universal resmi dari Kemenkes/WHO untuk pencatatan posyandu yang tinggal diisi manusia: Format 2 adalah format buku register Kemenkes, dan standar interoperabilitas resminya adalah HL7 FHIR SatuSehat (resource `Observation` antropometri + `Immunization`) untuk integrasi antar-sistem, itu jalur adapter API pasca-lomba, bukan file isian bidan. Karena itu template ini disebut "mengikuti Format 2", bukan "format resmi CSV Kemenkes".

## Kasus yang sengaja ditanam (design.json / expected-flags.csv)

Periode demo: Juni–November 2026, "bulan berjalan" = November 2026. Dua RT (Melati 1 dan Melati 2) dengan kader sintetis berbeda.

| Kasus | Anak | Pola di data |
| --- | --- | --- |
| Absen 2 bulan beruntun | BAL-003, BAL-018, BAL-022 | Ada penimbangan Jun–Sep, kosong Okt–Nov |
| Berat tidak naik/turun 2 bulan | BAL-004, BAL-020 | Hadir, berat datar (Okt) lalu turun (Nov) dibanding Sep |
| Imunisasi MR1 terlewat | BAL-028, BAL-001 | Baris MR1 berstatus `MISSED` |
| Penanda sumber BGM | BAL-010 | Penimbangan Nov berstatus `BGM` dari sumber → wajib review bidan |
| Kasus tepi | BAL-047, BAL-048 | Lahir Sep/Okt 2026, BAL-048 baru 1 penimbangan (tidak boleh ditandai "tidak naik" dan tidak boleh dihitung absen sebelum lahir) |

## Keputusan onboarding data

1. **Jalur utama (MVP): wizard workspace + impor template.** Bidan membuat workspace posyandu (nama, kader + wilayah RT, template pesan) dalam hitungan menit, lalu mengimpor tiga CSV di atas. Pemetaan kolom disimpan sebagai template workspace. Ini mengikuti kenyataan bahwa data sudah dicatat di register/ASIK/e-PPGBM, tidak ada input ulang anak per anak.
2. **Input manual terbatas** hanya untuk anak baru yang belum ada di ekspor (formulir mengikuti kolom identitas register Format 2).
3. **OCR bukan jalur utama dan di luar scope lock sekarang.** Register kertas asli adalah grid lebar tulisan tangan dengan kode huruf dan variasi tinta, sehingga OCR handwriting pada foto register nyata tidak diandalkan. Bila kelak ditambahkan, posisinya adalah pembantu impor untuk register **cetak/ketik** dengan layar koreksi manusia per sel, dan kepercayaan diri OCR ditampilkan per baris. Tidak diklaim membaca tulisan tangan kader.
4. **STT untuk catatan outcome kader, bukan pendaftaran anak, dan di luar scope lock sekarang.** Nama anak, tanggal lahir, dan angka berat adalah field paling rawan salah dengar (termasuk dialek daerah). Outcome kunjungan berupa kalimat pendek ("anak ditemui, besok dibawa ke pustu, imunisasi ditunda karena demam") lebih masuk akal untuk transkrip yang dikonfirmasi kader, tetapi tidak termasuk pekerjaan P0 saat ini.
5. **Pasca lomba (roadmap, bukan scope sekarang):** integrasi API ASIK/SatuSehat menggantikan impor file, tanpa mengubah domain services (lihat [`docs/roadmap.md`](../docs/roadmap.md)).

## Catatan kejujuran data

- Distribusi umur dan pola kasus adalah rancangan demo, bukan representasi statistik posyandu mana pun.
- Kolom `status_marker_from_source` hanya `NORMAL`/`BGM` untuk kemudahan demo; sistem sumber nyata memakai kategori antropometri lengkap (Permenkes 2/2020) dan aplikasi tidak menghitung ulangnya.
- Jangan memakai file ini sebagai klaim "data ASIK asli" di proposal, sebut sebagai *format mengikuti register/e-PPGBM/ASIK publik, berisi data sintetis*.
- Belum ada validasi lapangan atau dampak terukur dari data ini.
