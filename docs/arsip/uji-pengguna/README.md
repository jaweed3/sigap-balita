# Uji Pengguna — Bidan & Kader (12 Desember 2026)

Uji end-to-end aplikasi sebagai pengguna non-teknis, bukan uji kode:
satu subagent berperan sebagai **bidan penanggung jawab** yang baru
pertama memakai aplikasi di laptop puskesmas, satu sebagai **kader**
dengan HP layar kecil dan sinyal naik-turun. Keduanya hanya memakai
browser + menulis catatan dengan bahasa awam; tidak membaca source code
dan tidak memperbaiki apa pun.

| Dokumen                        | Isi                                                                                                                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`bidan.md`](bidan.md)         | Catatan Bu Ratna (bidan): perjalanan impor→pindai→setujui→kirim→WA→profil→vaksin→rujukan→template→relogin; 14 temuan + yang sudah enak                                        |
| [`kader.md`](kader.md)         | Catatan Ibu Sari (kader): putaran 1 (Hari Ini kosong di siklus pending) + putaran 2 (4 kunjungan nyata: ditemui, tanda bahaya, rumah kosong, jadwal ulang; uji sinyal hilang) |
| [`perbaikan.md`](perbaikan.md) | **Daftar issue terprioritas (UJI-01…UJI-22)** dengan bukti, akar masalah di kode, usulan, dan acceptance                                                                      |

## Verdict singkat

- **Bidan:** semua tombol alur utama bisa dijalani sampai selesai dan
  kerjaan bertahan sesudah logout–login — **tetapi** "Pindai ulang"
  meng-yatimkan persetujuan/tundaan (dan tugas ter-dispatch di sisi
  kader), dan "Konfirmasi impor" menimpa catatan vaksin manual bidan,
  keduanya tanpa peringatan. Belum aman untuk hari kerja sungguhan
  sebelum 2 hal itu dibereskan.
- **Kader:** **online** kunjungan end-to-end dari HP **bisa**
  (4/4 jenis hasil terekam, tampil di Riwayat, persisten). **Offline
  tidak berfungsi** padahal dijanjikan tur — terbukti di kode:
  error jaringan dibungkus `unwrap()` menjadi pesan generik sehingga
  antrean offline tidak pernah terisi.
- **Teknis (parent):** `bun test` 185 pass/0 fail; build web sukses;
  lint 0 error (410 warning); `tsc` merah di refactor impor yang sedang
  berjalan; auth kokoh; 1 lubang role-guard baca untuk kader;
  endpoint balasan ibu berfungsi (UI-nya yang tidak ada tombol).

## Cara uji dijalankan (dapat diulang)

Instance terisolasi, server lama di :3000/:5173 **tidak disentuh**:

| Instance | Port | `DATABASE_PATH`                         | Peran                                                    |
| -------- | ---- | --------------------------------------- | -------------------------------------------------------- |
| bidan    | 3101 | `/tmp/opencode/sigap-uji/bidan/app.db`  | Subagent bidan (viewport 1366×768)                       |
| kader    | 3102 | `/tmp/opencode/sigap-uji/kader/app.db`  | Subagent kader (viewport 390×844, HP)                    |
| teknis   | 3103 | `/tmp/opencode/sigap-uji/teknis/app.db` | Probe API parent (role guard, dispatch, inbound, rescan) |

Semua instance: `WHATSAPP_PROVIDER=simulated`, `LLM_API_KEY=`
(dieksekplisitkan kosong — terverifikasi menang atas `.env` repo yang
berisi Baileys + LLM key asli, jadi **tidak ada WA sungguhan dan tidak
ada panggilan LLM berbayar**), `STT_PROVIDER=none`, frontend = build
produksi (`bun run build`) dari origin yang sama. Akun demo:
`bidan` / `kader1` / `kader2`, sandi `demo1234` (seed `sample-data/`).

Browser: `agent-browser` + Chromium, sesi bernama terpisah
(`sigap-bidan`, `sigap-kader`). Kader putaran 1 berhenti di Hari Ini
kosong karena siklus seed masih menunggu persetujuan bidan — parent
lalu mengirim 4 tugas ke kader1 di instance 3102 (approve+dispatch via
API) agar putaran 2 bisa mencatat kunjungan sungguhan.

### Artefak penting: screenshot persona tanpa CSS

Di mesin uji ini browser agent-browser **tidak memuat stylesheet
eksternal** (dibuktikan dengan halaman probe lokal: CSS tidak pernah
di-fetch, sedangkan `fetch()` manual dan Chromium CLI normal bisa).
Akibatnya screenshot persona tampil polos ala HTML mentah. Temuan
**teks/alur/data** tetap sah; temuan **rupa/layout** (khususnya Kader
P1-3) gugur sebagai artefak — lihat bagian akhir `perbaikan.md`.
Screenshot versi styled (CSS termuat, via driver CDP mentah + Chromium
CLI) ada di [`screenshots/styled/`](../../uji-pengguna/screenshots/styled/); screenshot
persona (bukti langkah, apa adanya) di `screenshots/bidan/` (55 file)
dan `screenshots/kader/` (30 file). Screenshot uji demo untuk juri
(bidan, kader, reset, tautan publik) ada di
[`screenshots/demo/`](screenshots/demo/) dan dijelaskan di
[`../uji-demo-juri.md`](../uji-demo-juri.md).

### Verifikasi teknis parent (di luar persona)

- Larangan akses: unauth → 401 konsisten; salah sandi/user tak ada/
  SQLi/kosong → pesan generik sama; cookie `HttpOnly; SameSite=Lax`.
- Role matrix semua endpoint (hasil: UJI-04).
- Rescan yatimkan siklus: direproduksi via API (UJI-01).
- Impor timpa edit manual: mekanisme diff di kode (UJI-02).
- Offline: probe Bun treaty→port mati membuktikan
  `isNetworkError(...) === false` untuk gagal jaringan (UJI-03).
- Inbound ibu: `"1"` → `VISIT_OK`; teks bahaya → `DANGER_SIGN` +
  kandidat rujukan (UJI-07 menegaskan backend sehat, UI yang kurang).
- Export CSV: hanya alias/RT/kader/alasan/status — tanpa NIK/nomor HP.

## Batasan

LLM asli, Baileys sungguhan, STT, dan Vite dev-mode sengaja tidak
diuji (detail di akhir `perbaikan.md`). Data seluruhnya sintetis dari
`sample-data/`; instance uji sudah dimatikan sesudah uji selesai,
database uji tertinggal di `/tmp/opencode/sigap-uji/` (di luar repo).
