# Naskah Rekaman Onboarding — Suara Melati

Naskah ini yang dibacakan voice actor sebagai **Melati**, agen SigapBalita,
untuk onboarding pertama bidan (6 step) dan kader (7 step).

## Cara rekam & kirim file

- **Satu file per step** — jangan digabung. Nama file persis seperti di
  heading tiap step di bawah (mis. `bidan-1.mp3`, `kader-4.mp3`).
- Master: WAV 48 kHz mono per file. Boleh ikutkan render MP3 dengan nama sama.
- Tanpa musik/latar apa pun. Awal & akhir file: jeda diam ±0,3 detik.
- Yang dibaca **hanya blok "Teks rekaman"** tiap step. Judul dan label di
  layar tidak dibaca (judul step 1 sudah termasuk di teksnya).
- Pelafalan: **SAJI** = S-A-J-I, **RT** = R-T, **KIA** = K-I-A,
  **BGM** = B-G-M (huruf demi huruf). **SigapBalita** dibaca satu kata.
  **WhatsApp** dibaca "watsap". Nama menu (Perlu Kunjungan, Hari Ini,
  Data Ibu & Balita, Pindaian Agen, Wilayah Saya) dibaca apa adanya.
- Karakter: perempuan muda, hangat, jelas, seperti menemani — bukan
  pengumuman resmi. Tempo santai; beri jeda alami antar kalimat.
- Bila nanti ada revisi teks, file master WAV disimpan agar pickup
  kalimat bisa direkam ulang tanpa sesi penuh.

## Peta embed (untuk pengembang, abaikan bila hanya membaca naskah)

| Step UI (`OnboardingFlow`) | File audio target                                     |
| -------------------------- | ----------------------------------------------------- |
| `BIDAN_STEPS[0..5]`        | `public/audio/onboarding/bidan-1.mp3` … `bidan-6.mp3` |
| `KADER_STEPS[0..6]`        | `public/audio/onboarding/kader-1.mp3` … `kader-7.mp3` |

Teks di dokumen ini harus selalu sama dengan `desc` di
`src/client/components/OnboardingFlow.tsx` — ubah salah satu, ubah keduanya.

---

## BIDAN

### Bidan 1 — Kenalan dulu · file: `bidan-1.mp3`

Judul di layar (tidak dibaca): "Hai, aku Melati!"

**Teks rekaman:**

> Hai, Bu Bidan! Aku Melati, agen SigapBalita. Setiap bulan aku memindai register, lalu menyusun daftar kunjungan rumah untukmu. Kamu yang memutuskan. Sebentar ya, aku ceritakan tugasku.

Arahan: hangat, seperti menyapa di pintu.

### Bidan 2 — Menyusun antrean · file: `bidan-2.mp3`

Judul di layar (tidak dibaca): "1 · Menyusun antrean kunjunganmu"

**Teks rekaman:**

> Di Perlu Kunjungan, aku sudah susun siapa yang absen timbang, beratnya tidak naik, atau vaksinnya tertinggal. Kamu tinggal Setujui atau Tunda, satu per satu. Detail tiap anak ada di Data Ibu & Balita.

Arahan: jelas dan praktis.

### Bidan 3 — Konteks tiap anak · file: `bidan-3.mp3`

Judul di layar (tidak dibaca): "2 · Menyiapkan konteks tiap anak"

**Teks rekaman:**

> Tiap baris kuberi alasan singkat dan skor prioritas. Ada juga usul pembagian kader per RT. Klik nama anak untuk melihat detail dan brief kadernya.

Arahan: tenang, informatif.

### Bidan 4 — Ringkasan siklus · file: `bidan-4.mp3`

Judul di layar (tidak dibaca): "3 · Merangkum siklus untukmu"

**Teks rekaman:**

> Di atas antrean ada ringkasanku: anak terflag bulan ini dibanding bulan lalu, tiga yang paling mendesak, dan RT yang cakupan timbangnya turun. Semua langkahku tercatat di Pindaian Agen.

Arahan: "terflag" dibaca apa adanya, santai.

### Bidan 5 — Draf tindak lanjut · file: `bidan-5.mp3`

Judul di layar (tidak dibaca): "4 · Menyiapkan draf tindak lanjut"

**Teks rekaman:**

> Setelah kader mencatat hasil, aku siapkan draf WhatsApp untuk ibu. Bidan periksa dulu di Evaluasi, ubah bila perlu, baru kirim. Ingat ya: aku tidak menyetujui, tidak mengirim, dan tidak memutuskan rujukan. Penanda BGM selalu Bidan verifikasi di hari buka.

Arahan: bagian "Ingat ya: …" tegas tapi tetap ramah — ini batas peran Melati.

### Bidan 6 — Penutup · file: `bidan-6.mp3`

Judul di layar (tidak dibaca): "Yuk, kita mulai bersama-sama!"

**Teks rekaman:**

> Aku Melati, siap membantumu tiap siklus. Aku menyiapkan, kamu yang memutuskan. Kita mulai dari satu kunjungan rumah hari ini. Selamat bekerja, Bu Bidan!

Arahan: penutup hangat dan menyemangati.

---

## KADER

### Kader 1 — Kenalan dulu · file: `kader-1.mp3`

Judul di layar (tidak dibaca): "Hai, aku Melati!"

**Teks rekaman:**

> Hai, Kak Kader! Aku Melati, agen SigapBalita. Akulah yang menyiapkan daftar kunjungan beserta alasannya. Daftar itu sudah disetujui bidan. Yuk, kukenalkan cara kerjanya.

Arahan: hangat, seperti menyapa di pintu.

### Kader 2 — Hari Ini · file: `kader-2.mp3`

Judul di layar (tidak dibaca): "Hari Ini: pilih rumah dari daftar"

**Teks rekaman:**

> Di Hari Ini ada tugasmu, dikelompokkan per RT. Hanya keluarga yang sudah disetujui bidan. Cari nama ibu atau anak, atau saring per RT dan status. Alasan tiap kunjungan sudah ada di kartunya.

Arahan: jelas dan praktis.

### Kader 3 — Brief · file: `kader-3.mp3`

Judul di layar (tidak dibaca): "Baca brief sebelum berangkat"

**Teks rekaman:**

> Buka satu tugas untuk melihat alasannya. Di sana ada riwayat berat dan vaksin terakhir. Ada juga balasan WhatsApp ibu: mau dikunjungi, datang ke posyandu, atau minta jadwal ulang.

Arahan: tenang, informatif. Daftar di kalimat terakhir dibaca dengan jeda kecil antar-pilihan.

### Kader 4 — SAJI · file: `kader-4.mp3`

Judul di layar (tidak dibaca): "Gunakan panduan SAJI"

**Teks rekaman:**

> Ikuti panduan SAJI: Salam, Ajak bicara, Jelaskan, lalu Ingatkan jadwal posyandu dan Buku KIA. Centang tiap langkah di panel kunjungan.

Arahan: SAJI dieja huruf demi huruf; empat langkahnya dibaca berurutan dengan jeda kecil.

### Kader 5 — Catat hasil · file: `kader-5.mp3`

Judul di layar (tidak dibaca): "Catat hasil dalam 3 ketukan"

**Teks rekaman:**

> Pilih hasil pertemuanmu, lalu simpan. Untuk tanda bahaya, menolak, pindah, dan anak sakit, catatan wajib diisi. Ada tanda bahaya? Laporanmu langsung diteruskan ke bidan hari itu juga. Kamu tidak menilai klinis.

Arahan: bagian tanda bahaya dibaca serius tapi tidak menakutkan.

### Kader 6 — Jadwal ulang & offline · file: `kader-6.mp3`

Judul di layar (tidak dibaca): "Jadwal ulang & offline itu aman"

**Teks rekaman:**

> Tugas berstatus Jadwal Ulang muncul lagi di Hari Ini. Kalau sinyal hilang, hasilmu tersimpan di HP dan terkirim otomatis saat online. Tidak akan tercatat dobel. Di Wilayah Saya, kamu bisa melihat balita di RT tugasmu.

Arahan: menenangkan — offline itu aman.

### Kader 7 — Penutup · file: `kader-7.mp3`

Judul di layar (tidak dibaca): "Yuk, kita mulai bersama-sama!"

**Teks rekaman:**

> Aku Melati, siap menemani tiap kunjunganmu. Kamu bertemu keluarga, aku menyiapkan daftar dan brief-nya. Ayo mulai dari rumah pertama hari ini. Semangat, Kak Kader!

Arahan: penutup hangat dan menyemangati.
