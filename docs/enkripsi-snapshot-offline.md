# Enkripsi snapshot offline kader: evaluasi dan desain (UNIDA-513)

Diperbarui 24 Desember 2026. Status: **belum diimplementasikan, sengaja, dan di
luar scope lock sekarang.** Dokumen ini mencatat alasan
teknis dan desain yang dibutuhkan bila suatu saat dikerjakan sebagai PR
tersendiri. Perlindungan yang sudah jalan: minimisasi field sensitif
(`mother_phone`, `health_history`, `allergies`, `blood_type` dibuang dari
daftar tugas), kunci per user, purge saat logout/ganti akun, dan purge
otomatis snapshot > 7 hari (`src/client/lib/offline/snapshot.ts`).

## Kenapa tidak sekadar "enkripsi pakai WebCrypto"

1. **Kunci harus tersedia tanpa rahasia pengguna.** Kader membuka aplikasi
   luring tanpa memasukkan ulang kata sandi (cookie sesi HttpOnly, cache
   identitas hanya `PublicUser`). Pilihan kunci yang ada:
   - Kunci di `localStorage` di samping ciphertext: obfuskasi saja, nol
     perlindungan terhadap siapa pun yang bisa membaca `localStorage`.
   - Kunci AES-GCM non-extractable di IndexedDB: menghentikan dump kasual
     `localStorage` (ekspor DevTools, salinan satu store), tetapi **tidak**
     menghentikan XSS same-origin (skrip penyerang bisa memanggil dekripsi
     memakai handle kunci yang tersimpan), tidak menghentikan perangkat
     bersama/tidak terkunci (aplikasi sendiri mendekripsi dan menampilkan),
     dan tidak menghentikan salinan profil browser utuh (IndexedDB ikut
     tersalin). Gain-nya sempit.
   - Kunci turunan PIN/kata sandi kader: satu-satunya yang benar-benar
     melindungi data-at-rest, tetapi mengubah UX luring (PIN tiap buka
     aplikasi di lapangan) dan butuh keputusan produk, bukan patch.
2. **Snapshot bukan satu-satunya plaintext.** Antrean mutasi offline
   (`sigap_kader_queue_v1`) menyimpan payload outcome (catatan, mutasi
   nomor HP) juga plaintext. Mengenkripsi snapshot saja memberi rasa aman
   yang tidak konsisten; keduanya harus satu desain.
3. **API snapshot sinkron dan dipakai di jalur boot.** `readSnapshot`
   dipanggil saat setup halaman Hari Ini, `saveBriefSnapshot` di loop
   prefetch, `patchSnapshotTask` sesudah antre, `clearAllSnapshots`
   sinkron saat logout/ganti akun di `App.tsx`. WebCrypto itu async:
   semua titik itu berubah urutan/loading-state-nya, dan purge logout
   menjadi dua store (ciphertext + kunci) dengan mode gagal parsial.
   Mode gagal terburuknya adalah kader kehilangan data luring di lapangan,
   yang tidak tertangkap unit test dan butuh matriks perangkat nyata.
4. **Secure context.** `crypto.subtle` hanya ada di HTTPS/localhost.
   Produksi memang HTTPS, tetapi fallback untuk origin non-aman harus
   eksplisit: plaintext diam-diam mengkhianati tujuan, menolak menyimpan
   mematikan mode luring. Keputusan itu harus sadar, bukan efek samping.

## Desain bila dikerjakan

- Envelope berversi `v2`: `{ v: 2, iv, ciphertext }` AES-GCM 256, IV acak
  12 byte per tulis; kunci non-extractable per user di IndexedDB
  (`sigap-keys`), dibuat saat login online pertama.
- Migrasi: baca `v1` plaintext sekali, tulis ulang `v2`, hapus `v1`;
  snapshot yang gagal dekripsi diperlakukan seperti tidak ada (purge),
  bukan crash.
- Cakupan sekaligus: snapshot + antrean mutasi; cache identitas sesi
  tetap plaintext (tanpa token, memang dirancang begitu).
- API async eksplisit (`readSnapshot` → `Promise`), boot Hari Ini
  menampilkan state memuat sampai dekripsi selesai; purge logout
  menghapus ciphertext dan kunci, ditunggu (`await`) sebelum pindah akun.
- Fallback non-secure-context: tidak menyimpan snapshot sama sekali +
  penanda UI, bukan plaintext.
- Uji: unit round-trip/migrasi/purge dengan fake IndexedDB, plus uji
  perangkat nyata (Android Chrome kelas bawah) untuk boot luring,
  ganti akun, dan kuota, sebelum rilis.
- Pertimbangkan PIN kader sebagai fase dua bila ancaman perangkat bersama
  dinilai nyata; tanpa itu, enkripsi ini perlindungan terhadap dump
  kasual saja dan harus diklaim sejujur itu di dokumentasi keamanan.
