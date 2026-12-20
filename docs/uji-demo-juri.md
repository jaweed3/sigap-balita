# Uji Demo sebagai Juri (lokal & tautan publik)

> Bukti untuk issue #19: login chip demo, reset demo, dan menjalankan demo
> **tanpa `LLM_API_KEY`**. Diuji 20 Desember 2026 pada instance lokal dan
> tautan demo publik.

## Lingkungan uji

| Item                | Nilai                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Aplikasi            | SigapBalita, `bun run dev` → `http://localhost:3000`                                                                                             |
| Tautan publik       | `https://sigap.wedjaw.my.id` (deploy PC Putih via Cloudflare Tunnel)                                                                             |
| Database            | SQLite `data/app.db`, workspace demo dari `bun run seed`                                                                                         |
| Lingkungan          | Bun + Chromium lewat agent-browser (headed); versi persisnya tercatat di mesin penguji saat itu, sengaja tidak ditulis di sini karena cepat basi |
| `LLM_API_KEY`       | **tidak diset**                                                                                                                                  |
| `WHATSAPP_PROVIDER` | default simulasi (tanpa socket WhatsApp sungguhan)                                                                                               |

Data yang dipakai seluruhnya sintetis (`sample-data/`).

## Cara masuk sebagai juri

1. Buka `http://localhost:3000`.
2. Klik **Coba Dulu** → dialog Early Access → **Lanjut ke Demo**.
3. Di form login, klik tombol kecil **Demo**.
4. Pilih peran **Bidan**, **Kader Sari**, atau **Kader Rina** — tanpa kata sandi.
5. Setelah login pertama, onboarding bisa dilewati dengan tombol **Lewati**.

## Hasil uji

| #   | Skenario            | Langkah yang dijalankan                                                                            | Hasil                                                                                                                                                                                                                                        |
| --- | ------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Server hidup        | `curl http://127.0.0.1:3000/health`                                                                | `200 {"ok":true,...}`                                                                                                                                                                                                                        |
| 2   | Login Demo Bidan    | Coba Dulu → Lanjut ke Demo → Demo → Bidan                                                          | Dashboard **Data Anak Perlu Kunjungan**, 7 tugas dengan alasan tampil                                                                                                                                                                        |
| 3   | Approval & dispatch | Setujui Citra N. → Setujui & Kirim ke Kader Sari                                                   | **Menunggu 7 → 6**, **Terkirim 0 → 1**                                                                                                                                                                                                       |
| 4   | Login Demo Kader    | Keluar → Demo → Kader Sari                                                                         | Halaman Hari Ini menampilkan tugas hasil approval                                                                                                                                                                                            |
| 5   | Kunjungan & outcome | Mulai Kunjungan → Ditemui — anak akan dibawa ke posyandu → catatan → Simpan Hasil                  | **1/1 selesai**, 0 perlu dikunjungi                                                                                                                                                                                                          |
| 6   | Reset Demo          | Evaluasi & WA → Siklus → Reset Demo → Konfirmasi Reset                                             | DB kembali ke seed: **7 tugas `PENDING_MIDWIFE_APPROVAL`**, UI Menunggu (7)                                                                                                                                                                  |
| 7   | Tanpa kunci LLM     | Seed + pindai deterministik saat server berjalan                                                   | `agent_runs`: 1 run `FALLBACK_COMPLETED` / `DETERMINISTIC_FALLBACK`                                                                                                                                                                          |
| 8   | Tautan demo publik  | `curl https://sigap.wedjaw.my.id/health` → buka tautan → Coba Dulu → Lanjut ke Demo → Demo → Bidan | `200 {"ok":true}`; landing dan pemilih peran tampil; dashboard Bidan terbuka (saat itu 8 tugas — instance publik bisa berbeda dari seed lokal karena ikut dipakai pengunjung lain). Hanya dilihat, tidak ada data diubah; logout setelahnya. |

Catatan reset: `Reset Demo` menghapus seluruh sesi demo, termasuk sesi yang
memerintahkannya, sehingga dashboard tetap menampilkan angka lama sampai
halaman dimuat ulang (isi database sendiri sudah kembali ke seed). Sudah
dilaporkan sebagai bug UX, bukan kegagalan reset data.

## Bukti database

Sesudah reset:

```
$ bun -e "import { Database } from 'bun:sqlite'; ..."
visit_tasks: [{ status: "PENDING_MIDWIFE_APPROVAL", n: 7 }]
agent_runs:  [{ status: "FALLBACK_COMPLETED", mode: "DETERMINISTIC_FALLBACK", n: 1 }]
posyandus:   [{ kind: "demo", n: 1 }]
```

## Bukti visual

- [Bidan — antrean awal](uji-pengguna/screenshots/demo/01-bidan-antrean.png)
- [Kader Sari — daftar tugas](uji-pengguna/screenshots/demo/02-kader-hari-ini.png)
- [Kader Sari — tugas selesai](uji-pengguna/screenshots/demo/03-kader-selesai.png)
- [Bidan — kembali ke seed setelah reset](uji-pengguna/screenshots/demo/04-reset-kembali-seed.png)
- [Tautan publik — dashboard Bidan](uji-pengguna/screenshots/demo/05-tautan-publik-bidan.png)

## Rekaman golden path

[`demo-golden-path.mp4`](demo-golden-path.mp4) — rekaman alur penuh dengan
agent-browser (2 menit 44 detik, 930×918, H.264, caption bahasa Indonesia
terbakar di video): landing → login demo Bidan → jejak agen → antrean →
setujui & kirim → login demo Kader Sari → brief → mulai kunjungan → outcome →
selesai.

Caption diturunkan dari timing rekaman yang sama, jadi sinkron dengan aksi.
Belum ada voice-over; narasi suara bisa ditambahkan di atas rekaman ini. Klik
pada rekaman dilakukan lewat DOM (bukan gerakan mouse), jadi kursor tidak
selalu terlihat bergerak.

## Batasan yang belum diuji

- **Reset Demo di tautan publik** tidak dijalankan (default production mematikannya; workspace demo yang dipakai juri jangan diubah). Reset diuji di instance lokal.
- **WhatsApp sungguhan** (Baileys) tidak diuji; provider simulasi yang dipakai.
- **Mode luring penuh** (service worker pada build produksi) belum dijalankan dalam sesi ini; protokolnya ada di `feature-map.md` (J-14).

## Cara mengulang

```bash
# Disarankan DB disposable, bukan DB demo default (feature-map.md §1)
# Port 4173 dipakai agar tidak bentrok dengan dev server di :3000.
DATABASE_PATH=/tmp/sigap-test.db WHATSAPP_PROVIDER=simulated bun run seed
DATABASE_PATH=/tmp/sigap-test.db WHATSAPP_PROVIDER=simulated PORT=4173 bun src/server/index.ts

# di terminal lain
agent-browser open http://localhost:4173 --headed
# lalu ikuti bagian "Cara masuk sebagai juri"
agent-browser close
```
