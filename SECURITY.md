# Kebijakan Keamanan

Diperbarui 24 Desember 2026. SigapBalita menangani data kesehatan balita dan nomor WhatsApp ibu,
jadi laporan keamanan ditangani serius.

## Melaporkan kerentanan

Jangan membuka issue publik untuk kerentanan. Gunakan
**GitHub Private Vulnerability Reporting** di repo ini
(tab Security → Report a vulnerability) supaya laporan hanya terlihat
maintainer sampai perbaikan rilis.

Sertakan: langkah reproduksi, dampak yang kamu perkirakan, dan versi/
commit yang terdampak. Jangan sertakan data pasien asli; data demo
sintetis cukup untuk reproduksi.

## Ruang lingkup

- Aplikasi web/API di repo ini dan konfigurasi deployment bawaannya.
- Di luar ruang lingkup: instance demo publik dengan data sintetis
  (mode demo memang terbuka tanpa kata sandi, tetapi terisolasi dari
  workspace asli), dan layanan pihak ketiga (WhatsApp/Baileys, provider
  LLM/STT).

## Praktik operator

- Matikan mode demo (`DEMO_ENABLED=false`) dan reset demo di production
  yang dipakai pengguna nyata.
- Simpan `.env` dengan `chmod 600`; folder `baileys-auth/` setara
  kata sandi WhatsApp.
- Terminasi TLS di reverse proxy/tunnel; cookie sesi production
  berflag `Secure`.
- WhatsApp pada scope lomba berupa outbox simulasi, belum terkirim nyata;
  data demo sintetis.
