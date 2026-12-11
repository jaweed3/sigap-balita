# SigapBalita API — Bruno OpenCollection

Koleksi Bruno (YAML/OpenCollection) untuk semua endpoint di `src/server/http/`.
Buka folder ini di Bruno (3.0+) sebagai collection, pilih environment **local**.

- Auth sesi cookie: jalankan request **Login** di folder yang sesuai peran
  (Bidan / Kader); cookie `sid` dari respons dipakai Bruno otomatis
  untuk request berikutnya. Semua request memakai `auth: inherit`.
- Kredensial demo seed: `bidan` / `kader1` / `kader2`, kata sandi `demo1234`
  (data `sample-data/` sintetis). Jalankan `bun run seed && bun start` dulu.
- Id path memakai variabel environment (`{{taskId}}`, `{{childId}}`, …) —
  isi dari respons summary/daftar tugas.
- Kontrak adalah request contoh yang bisa dijalankan, bukan skema terpisah:
  body mengikuti skema `t.Object` di route; field opsional yang tidak dikirim
  ditandai `disabled: true` pada query params.
