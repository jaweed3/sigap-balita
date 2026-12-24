# Mode Luring Lapangan (Kader)

Diperbarui 24 Desember 2026. Status jujur: mode luring tersedia pada build
produksi, belum ada uji lapangan dengan kader memakai data sendiri, dan belum
ada dampak terukur yang diklaim.

> Tujuan: kader tetap bisa membuka brief dan mencatat hasil kunjungan saat
> sinyal hilang, tanpa mengubah alur tiga ketukan dan tanpa menambah aplikasi.

## Yang terjadi

| Keadaan              | Perilaku                                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Online               | Sama seperti sebelumnya. Setelah daftar Hari Ini dimuat, brief tugas aktif disiapkan di latar belakang.                                 |
| Server/jaringan mati | App shell dibuka service worker; identitas sesi terakhir dan snapshot dipakai. Chip **“Luring · data HH.mm”** dan banner kuning tampil. |
| Menyimpan hasil      | Tetap lewat `client_mutation_id`; hasil masuk antrean lokal dan status tugas diperbarui optimistis.                                     |
| Online lagi          | Antrean dikirim otomatis saat event `online`, saat tab kembali fokus, atau lewat “Sinkronkan sekarang”. Server tetap kanonis.           |
| Logout / ganti akun  | Identitas cache dan semua snapshot kader dihapus. Antrean hasil yang belum terkirim tidak dihapus agar tidak hilang.                    |

## Batas yang dijaga

- **API tidak di-cache service worker.** Respons API ber-cookie dan sensitif;
  service worker hanya menyimpan app shell dan aset statis.
- **Snapshot per pengguna.** Kunci berisi `user_id`; kader lain di perangkat
  yang sama tidak membaca snapshot lama.
- **Data lama jujur.** Waktu data selalu terlihat saat luring; snapshot lebih
  dari 7 hari dihapus otomatis (`SNAPSHOT_MAX_AGE_MS` di
  `src/client/lib/offline/snapshot.ts`), bukan sekadar ditandai.
- **Bukan mode offline penuh.** Halaman Wilayah dan Riwayat tetap butuh
  jaringan; yang dijamin adalah Hari Ini + brief + hasil kunjungan.
- **Bukan push notification.** Pengingat tetap lewat template WA di outbox
  simulasi, belum terkirim nyata.

## Cara menguji

Service worker sengaja hanya aktif pada build produksi:

```bash
bun run seed
bun run build
bun start                     # http://localhost:3000
```

1. Masuk lewat tombol **Demo** lalu pilih **Kader Sari**, buka Hari Ini, klik
   satu tugas sampai brief tampil.
2. Hentikan server (atau matikan jaringan), lalu reload halaman.
3. Pastikan chip “Luring”, daftar tugas, dan brief tetap terbuka.
4. Mulai kunjungan + simpan hasil → badge antrean bertambah.
5. Hidupkan server → sinkronkan → cek bidan hanya melihat satu outcome
   (`GET /api/evaluation`).

## Batasan yang perlu disebut jujur

- iOS/Safari dapat membersihkan storage situs yang jarang dibuka. Sarankan
  “Tambahkan ke Layar Utama”; jangan menjanjikan data tersimpan selamanya.
- Service worker hanya aktif di secure context (HTTPS atau `localhost`); akses
  lewat `http://` alamat LAN tidak akan memasang mode luring.
- Perangkat hilang/terbuka tetap berisiko menampilkan snapshot terakhir. Kunci
  perangkat tetap lapisan keamanan utama; tombol Keluar menghapus cache.
- Tidak ada sinkronisasi konflik multi-perangkat. Satu tugas tetap milik satu
  kader; penolakan server (mis. tugas sudah ditutup bidan) ditampilkan apa adanya.
