# Berkontribusi ke SigapBalita

Terima kasih sudah mau membantu. Proyek ini aplikasi pendamping kunjungan
rumah Posyandu; keputusan klinis selalu di tangan bidan, jadi perubahan
yang menyentuh aturan pindaian, prioritas kunjungan, atau pesan ke ibu
wajib menyertakan alasan dan test.

## Setup lokal

Prasyarat: [Bun](https://bun.sh) ≥ 1.1.

```bash
bun install          # persis lockfile; jangan bun add untuk dependensi yang sudah ada
cp .env.example .env # opsional untuk lokal; tinjau semua variabelnya
bun run seed         # database demo sintetis (48 anak)
bun run build
bun start            # http://localhost:3000
```

Mode pengembangan: `bun run dev` (server :3000) + `bun run dev:web`
(Vite :5173) di terminal terpisah.

## Sebelum membuka PR

```bash
bun run check   # lint + format:check + typecheck + casing + build web + test
```

- Ikuti `AGENTS.md` dan `aturan-kode.md` di root repo.
- Data contoh harus sintetis. Jangan pernah commit data pasien, NIK,
  nomor telepon asli, `.env`, atau folder `baileys-auth/`.
- Klaim fitur di README/poster harus jujur soal status demo: WhatsApp
  di demo adalah simulasi sampai adaptor Baileys benar-benar ter-pairing
  dan terbukti terkirim.
- Perubahan env: ubah `.env.example` dan tabel Environment di README
  dalam PR yang sama.

## Lisensi kontribusi

Dengan berkontribusi, kamu setuju kontribusimu dilisensikan di bawah
AGPL-3.0 (lihat `LICENSE`) beserta syarat tambahan di
`ADDITIONAL-TERMS.md` yang berlaku untuk proyek ini.
