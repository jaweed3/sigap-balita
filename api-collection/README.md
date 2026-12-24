# SigapBalita API: Bruno OpenCollection

Diperbarui 24 Desember 2026. Koleksi Bruno (YAML/OpenCollection) untuk endpoint
di `src/server/modules/`. Buka folder ini di Bruno (3.0+) sebagai collection,
pilih environment **local**.

- Auth sesi cookie: jalankan request **Login** di folder yang sesuai peran
  (Bidan / Kader); cookie `sid` dari respons dipakai Bruno otomatis
  untuk request berikutnya. Semua request memakai `auth: inherit`.
- Akun demo masuk **tanpa kata sandi** lewat tombol **Demo** lalu pemilih peran
  (Bidan / Kader Sari / Kader Rina), atau `POST /api/auth/demo-login`.
  Login production memakai akun asli yang dibuat lewat `INITIAL_ADMIN_*` atau
  `bun run create-admin`. Data `sample-data/` sintetis; jalankan
  `bun run seed && bun start` dulu.
- Notifikasi WhatsApp pada koleksi ini adalah outbox simulasi, belum terkirim
  nyata.
- Id path memakai variabel environment (`{{taskId}}`, `{{childId}}`, …).
  isi dari respons summary/daftar tugas.
- Kontrak adalah request contoh yang bisa dijalankan, bukan skema terpisah:
  body mengikuti skema `t.Object` di route; field opsional yang tidak dikirim
  ditandai `disabled: true` pada query params.
