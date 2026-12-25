# Berkontribusi ke SigapBalita

Diperbarui 24 Desember 2026. Panduan lengkap setup, aturan kode, cara kerja
lane, review, dan perintah cek ada di
[`docs/panduan-pengembangan.md`](docs/panduan-pengembangan.md).

Secara ringkas: jalankan `bun run check` sebelum membuka PR, sertakan alasan dan
tes untuk perubahan aturan pindaian, prioritas kunjungan, atau pesan ke ibu,
jangan pernah commit data pasien asli, NIK, nomor telepon asli, `.env`, atau
`baileys-auth/`, dan tulis klaim fitur apa adanya. WhatsApp di demo masih outbox
simulasi, belum terkirim nyata; data di `sample-data/` sintetis.

Kontribusi dilisensikan di bawah AGPL-3.0 (`LICENSE`) dengan syarat tambahan di
[`ADDITIONAL-TERMS.md`](docs/ADDITIONAL-TERMS.md).
