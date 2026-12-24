# Validasi Pengguna — Apakah Web Ini Perlu, dan untuk Siapa?

> Dokumen kerja (issue #5). Berisi: bukti yang **sudah masuk**, hipotesis yang
> **belum terbukti**, dan panduan wawancara untuk membuktikannya.
> Kesimpulan target pengguna ditulis di bagian bawah setelah wawancara dilakukan —
> bukan ditebak di awal.

## 1. Bukti yang sudah masuk (1 sumber nyata)

Satu-satunya data lapangan sejauh ini adalah umpan balik **Mbak Tyas**
(pernah membantu di posyandu), diteruskan via Si Ngok. Poin-poinnya:

| Temuan | Status di aplikasi |
|---|---|
| Data profil tidak bisa diedit bidan dari profil | → Issue #1 (edit profil) |
| Profil anak tidak menampilkan data yang cukup lengkap | → Issue #3 (profil lengkap) |
| Pencatatan vaksinasi hanya status; tidak ada tempat menambah data vaksin | → Issue #2 (vaksinasi lengkap) |
| Usul field riwayat penyakit, alergi, golongan darah "kalau memang ada pengecekannya" | → Issue #4 (opsional, syarat: memang tercatat) |
| UI mobile dinilai jelek | → Issue #7 (audit mobile) |
| Minta video cara edit + cara mengatur jenis vaksin + cek dosis | → Issue #6 (video, setelah #1/#2 jadi) |

Ini bukti kuat bahwa **masalah-masalah di atas nyata bagi setidaknya satu orang
berpengalaman posyandu** — bukan bukti bahwa keseluruhan alur produk sudah cocok.

## 2. Hipotesis yang belum terbukti

Dari diskusi yang sama muncul dua hipotesis berlawanan yang harus diuji, bukan diasumsikan:

1. **Posyandu adalah pengguna utama.** Alur inti aplikasi (impor register →
   pindai agen → bidan menyetujui antrean → kader kunjungan → evaluasi) seharusnya
   cocok dengan cara posyandu bekerja. Belum terbukti: belum ada bidan/kader yang
   menjalankan satu siklus penuh dengan data mereka sendiri.
2. **Praktik mandiri / caregiver adalah segmen yang lebih cocok** (hipotesis Si Ngok).
   Alasannya: RS dan klinik sudah punya sistem sendiri, sedangkan caregiver/praktik
   mandiri biasanya hanya punya data di WhatsApp + catatan manual/playsheet.
   Belum terbukti: belum ada caregiver yang diwawancarai; kebutuhan mereka
   (pasien umum? balita saja? kunjungan berbayar?) bisa sangat berbeda dari
   asumsi posyandu di aplikasi ini.

Pertanyaan penentu yang diajukan pemberi feedback dan **belum terjawab**:
*"Kalau sudah bisa diakses publik, bakal dipakai Mbak Tyas dan kawan-kawan
kebidanan nggak?"*

## 3. Panduan wawancara lanjutan (3–5 orang)

Target minimal: **1 bidan posyandu, 1 kader, 1 bidan lagi (posyandu berbeda),
1 caregiver/praktik mandiri**. Bawa aplikasi yang bisa dibuka di HP mereka.

### Untuk bidan posyandu
1. Ceritakan hari posyandu bulan lalu dari awal sampai selesai — data dicatat di mana saja?
2. Masalah terbesar soal data sekarang apa? (register kertas? dobel catat? lupa?)
3. Tunjukkan alur "impor → antrean kunjungan → setujui → kirim kader". Bagian mana yang masuk akal, mana yang tidak seperti cara kami bekerja?
4. Untuk edit data yang salah, Anda biasanya memperbaiki di mana? Apa yang terjadi kalau salah catat di register?
5. Vaksinasi: apa saja yang Anda catat setiap pemberian vaksin? Jenis vaksin apa yang dilayani posyandu Anda?
6. Kalau web ini bisa dibuka publik bulan depan, apa yang membuat Anda **tidak** akan memakainya? (HP/koneksi, waktu belajar, aturan puskesmas, data ganda dengan sistem lain?)
7. Apa satu hal yang harus ada supaya Anda mau mencobanya pada hari posyandu berikutnya?

### Untuk kader
1. Saat kunjungan rumah, Anda mencatat apa dan di mana? HP dipakai untuk apa sekarang?
2. Brief seperti apa yang paling membantu sebelum mengetuk pintu rumah warga?
3. Form hasil kunjungan di aplikasi ini: ada yang kurang/tidak relevan dengan yang Anda laporkan ke bidan?
4. Kendala HP di lapangan (sinyal, baterai, satu tangan)?

### Untuk caregiver / praktik mandiri
1. Data pasien Anda hari ini hidup di mana? (WA, buku, playsheet, spreadsheet?)
2. Apa yang paling melelahkan dari cara sekarang?
3. Konsep "daftar kunjungan terprioritas + brief per rumah" — relevan untuk pekerjaan Anda, atau kebutuhan Anda lebih ke pencatatan per pasien biasa?
4. Pasien Anda selain balita? Ada siklus/pengingat berulang?

### Observasi wajib (jangan hanya tanya)
- Minta mereka membuka aplikasi di HP **mereka sendiri**: catat bagian mana yang langsung dimengerti dan mana yang macet (lihat juga issue #7).
- Minta mereka menambahkan 1 data uji (profil anak + 1 catatan vaksin) tanpa diarahkan. Di titik mana mereka berhenti?

## 4. Template keputusan target pengguna

Keputusan scope lomba dicatat di sini secara eksplisit agar roadmap punya arah; bukti wawancara/observasi (Bagian 3) tetap melengkapi dan dapat merevisi keputusan ini:

```
Tanggal keputusan:     11 Desember 2026 (keputusan scope lomba oleh tim — bukan hasil wawancara)
Pengguna utama:        Bidan penanggung jawab Posyandu + kader Posyandu (siklus kunjungan rumah balita)
Bukan target (sengaja): Praktik mandiri/caregiver umum dan apotek/APJ — keduanya bukan target produk ini
Bukti pendukung:       Data publik resmi (Profil Kesehatan Indonesia 2024; SSGI 2024; Susenas Maret 2024;
                       Pedoman Kerja Puskesmas Klaster Manajemen/ILP Kemenkes) — lihat Bagian 2E
                       fondasi-posyandu.md. Umpan balik lapangan Mbak Tyas (Bagian 1) hanya bukti
                       pendukung parsial, bukan bukti kecocokan seluruh alur.
Konsekuensi ke produk: Fondasi aktif = fondasi-posyandu.md (SigapBalita). fondasi.md (apotek/APJ)
                       diarsipkan. Fitur di luar satu siklus Posyandu tidak dibangun untuk lomba.
Asumsi yang gugur:     Hipotesis "berlaku umum untuk caregiver/praktik mandiri" — ditolak untuk scope
                       lomba karena framework-nya (ILP/SKDN/Buku KIA) spesifik Posyandu. Asumsi
                       "satu siklus penuh sudah cocok dengan cara Posyandu bekerja" BELUM terbukti
                       dan tetap diuji lewat wawancara + observasi Bagian 3.
Langkah berikutnya:    Wawancara 1 bidan + 1 kader Posyandu dan observasi pemakaian di HP mereka;
                       isi kriteria gugur di fondasi-posyandu.md Bagian 8 sebelum klaim diperluas.
```

## 5. Status

- [x] 1 sumber feedback nyata terdokumentasi (Mbak Tyas via Si Ngok) → issue #1–#4, #6, #7
- [ ] Wawancara bidan/kader posyandu (di luar tim pengembang)
- [ ] Wawancara caregiver/praktik mandiri — **dibatalkan untuk scope lomba** (bukan target produk; lihat Bagian 4)
- [x] Keputusan target pengguna tertulis di bagian 4 dokumen ini (11 Desember 2026 — posyandu; bukti wawancara masih terbuka)
