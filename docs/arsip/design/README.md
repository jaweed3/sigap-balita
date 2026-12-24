# Desain Remake SigapBalita (FigCraft)

Remake UI/UX halaman bidan **Data Anak Perlu Kunjungan** dan
**Pindaian Agen** — dikerjakan di FigCraft lewat MCP, lalu
diimplementasikan di SolidJS. Prinsip: clean, simple, tidak
menyusahkan user; inspirasi Apple HIG (minimalis — clutter yang tidak
mengubah keputusan tidak ditampilkan).

## File desain

`design/desain-sigap-balita.figcraft` (buka di FigCraft app/desktop):

| Page           | Frame                            | Isi                                                                                                                                                                                                                                                                                                         |
| -------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remake Bidan   | Perlu Kunjungan — remake         | Strip pengingat 1 baris + antrean bersih                                                                                                                                                                                                                                                                    |
| Remake Bidan   | Pindaian Agen — remake           | Panel hasil tunggal + breakdown + SKDN                                                                                                                                                                                                                                                                      |
| Remake Bidan   | Popup — Kirim manual             | Modal kirim pengingat manual sekali                                                                                                                                                                                                                                                                         |
| Remake Bidan   | Popup — Cara agen bekerja        | Modal 5 langkah agen + catatan + mode                                                                                                                                                                                                                                                                       |
| Catatan remake | Catatan remake                   | Keputusan desain + token                                                                                                                                                                                                                                                                                    |
| Remake Bidan   | Pindaian Agen — referensi layout | Specimen dari gambar referensi user, ditaruh side-by-side di kanan frame "Pindaian Agen — remake" (x3120) untuk dibandingkan; sidebar dibuat sama, fokus ke halaman. PNG gabungan: `exports/perbandingan-pindaian-agen.png`                                                                                 |
| Remake Bidan   | Evaluasi & WA — remake           | Remake halaman Evaluasi & WA mengikuti gambar referensi user (rail sidebar terlipat, hero Hasil Kunjungan + maskot, 5 seksi accordion, kartu Siklus di kanan) — **sudah diimplementasikan** (seksi WA sebagai popup, lihat bawah)                                                                           |
| Remake Bidan   | Impor Data — remake              | Remake halaman Impor Data mengikuti gambar referensi user (periode, dropzone putus-putus + maskot melambai di pojok kanan-bawahnya, mode register/terpisah + slot file, Alur Impor stepper, Riwayat Impor Terakhir) — **sudah diimplementasikan** termasuk popup Riwayat (endpoint baru `GET /api/imports`) |
| Remake Bidan   | Evaluasi & WA — seksi terbuka    | Varian frame di atas (x3120,y1780) dengan seksi Komunikasi WhatsApp terbuka: saringan Semua/Perlu perhatian/Belum dibalas/Sudah dibalas + cari, label hari, 3 pesan (balasan tanda bahaya, isi pesan terbuka, balasan posyandu) persis struktur `WaLogPanel`                                                |
| Remake Bidan   | Popup — Komunikasi WhatsApp      | Alternatif popup untuk seksi WA (halaman tetap pendek, klik baris WA membuka modal ini) — isi sama dengan seksi terbuka di atas, dibungkus kartu modal                                                                                                                                                      |

> **Peringatan tab FigCraft:** tab lama bertanda titik `•` punya
> perubahan yang belum disimpan (layer screenshot referensi yang
> ditempel manual) — tab seperti itu TIDAK reload dari disk.
> Jangan `Cmd+S` tab itu (menimpa file disk). Tutup tabnya dengan
> Discard/Don't Save, lalu buka lagi
> `design/desain-sigap-balita.figcraft` dari Recent. Salinan
> `/tmp/desain-sigap-balita-terbaru.figcraft` hanya snapshot sekali
> buka dan tidak akan ikut terupdate oleh save MCP berikutnya.

## MCP FigCraft (sudah terpasang)

- FigCraft app 0.20.0 di `/Applications/FigCraft.app` membawa CLI di
  `Contents/MacOS/figcraft-cli` (symlink: `~/.local/bin/figcraft-cli`).
- Terdaftar global di OpenCode (`~/.config/opencode/opencode.json`,
  (backup: `opencode.json.bak-before-figcraft`):

```jsonc
"figcraft": {
  "type": "local",
  "command": [
    "/Applications/FigCraft.app/Contents/MacOS/figcraft-cli",
    "mcp", "--headless",
    "--automation-read-root", "/Users/wedjaw/project",
    "--automation-write-root", "/Users/wedjaw/project/sigap-balita/design"
  ]
}
```

Headless = engine tanpa window; hasil muncul di app setelah
`save_file` (tab yang bersih reload sendiri). Mode live di window:
buka **Preferences › AI agents… › Let AI agents use this window**
di FigCraft (hanya user yang bisa mengaktifkan), lalu hapus
`"--headless"` dari command di atas dan reconnect MCP (`/mcps`).

## Yang berubah di kode

Halaman Perlu Kunjungan (`VisitsPage`, `PreReminderPanel`,
`VisitTaskRow`, `BidanPageHeader`):

- Banner pengingat besar → strip satu baris (status + Atur di
  Pengaturan + Kirim manual sekali); manual sekarang **popup modal**,
  tertutup secara default.
- Baris tugas: tanpa latar pink, meter skor, pill "Prioritas
  tertinggi", dan chip alasan yang menduplikasi kalimat alasan.
  Tersisa aksen tipis terracotta + label PRIORITAS (teks
  `terracotta-deep`, lolos kontras), teks "Skor N" kecil, chip status.
- Periode manusiawi (`periodLabelHuman` di `lib/format.ts`):
  "November 2026", bukan "2026-11".

Halaman Pindaian Agen (`AgentTracePage`, `AgentBriefPanel`,
`agentTrace/*`, `BidanPageHeader`) — layout referensi pilihan user
(specimen frame "Pindaian Agen — referensi layout" di FigCraft;
riset pembandingnya di
[`research-layout-pindaian-agen.md`](research-layout-pindaian-agen.md)):

- Kepala halaman ala referensi: breadcrumb, ikon ✦ + judul serif,
  subjudul, pill periode (hanya di halaman ini `subtitle` diisi).
- Hero hijau "Hasil pindai terbaru — {periode}" + maskot Melati,
  statistik tumpang-tindih (perlu kunjungan / menunggu keputusan /
  SKDN D/S). Kolom kanan: kartu aksi (Lihat cara agen bekerja →
  popup, Impor Data, Pindai ulang) + kartu SKDN (ubin bertitik
  warna, bar D/S, gloss hitungan nyata, ikon (i) ke Panduan).
  Kiri bawah: penyebab dengan titik warna + bar terurut.
- Baris status impor hanya tampil bila memblokir pindaian (tautan
  "Ke Impor Data", tombol Pindai ulang nonaktif saat itu).
  Beban/saran kader per RT tidak dirender di layout ini.
- Alur 5 langkah + catatan agen + baris mode → **popup modal**
  "Cara agen menyusun daftar" (Esc/klik latar/Tutup, fokus kembali
  ke pemicu). Raw trace / nama tool teknis **tidak tampil di UI
  bidan** (data audit tetap di server; invariant di
  `feature-map.md` diperbarui).
- File `ImportStatusStrip.tsx` dihapus (diganti baris status di
  `AgentTracePage`).

Dari gambar referensi asli, yang **tidak** diimplementasikan
karena tidak ada datanya/fiturnya: grafik tren Jul–Nov (tidak ada
data historisnya) dan tombol Rekomendasi. Label "skor akurasi"
dibetulkan menjadi SKDN D/S (cakupan, bukan akurasi agen), label
ubin SKDN memakai label asli (Buku KIA/Ditimbang/Naik), dan pill
periode adalah label statis (dropdown periode belum tersedia di API).

Sidebar (bidan & kader) sekarang **default terlipat** (icon rail,
`createSignal(true)` di `BidanView`/`KaderView`) supaya konten
clean di depan; tombol nav terlipat kini punya `aria-label`
(sebelumnya hanya `title`, tidak terbaca screen reader).

Halaman Evaluasi & WA (implementasi layout referensi + popup WA
yang disetujui user):

- Hero Hasil Kunjungan (kartu hijau pucat, ikon orang, chip status
  counts, maskot tired saat kosong, daftar outcome bila ada).
- Aged/absence/realization/follow-up menjadi accordion tertutup
  default (`evalPage/AccordionSection`) — isi panel lama tetap,
  ringkasan satu kalimat di kepala baris.
- Komunikasi WhatsApp: baris seksi membuka **popup modal**
  (`evalPage/WaLogModal` membungkus `WaLogPanel` tanpa kepala
  panelnya); saringan, pencarian, grup hari, balasan, dan buka-tutup
  isi pesan tetap seperti sebelumnya di dalam popup.
- Kartu Siklus: ikon daftar + tombol ▶ Tutup Siklus. Header eval
  mendapat breadcrumb/ikon ▥/subjudul via `BidanPageHeader`.

Halaman Impor Data (implementasi layout referensi + popup riwayat):

- Layout dua kolom: kartu unggah kiri (periode, dropzone putus-putus
  dengan ikon awan + maskot melambai di pojok kanan-bawah, mode
  register/terpisah + slot file, baris aksi Panduan/Unggah &
  validasi) dan kolom kanan Alur Impor (stepper mengikuti status
  impor terakhir) + Riwayat Impor Terakhir.
- **Popup Riwayat Impor** dari tombol "Lihat Semua" didukung
  endpoint baru `GET /api/imports` (repository `listImportRuns` →
  service `listImportDetails` → route bidan + client
  `importHistory()`, teruji di `tests/importHistory.test.ts`).
  Popup memuat semua impor terbaru dulu, per file, dengan aksi
  Lihat hasil validasi / Konfirmasi impor per run.
- Detail impor terakhir kini dimiliki `ImportPage` (dioper ke
  `ImportPanel`) supaya kartu kanan selalu sinkron sesudah
  unggah/konfirmasi; ringkasan status di kartu kiri tidak lagi
  menduplikasi baris per file (sudah ada di kartu Riwayat).
- Tombol "Lihat Panduan" menaut ke halaman Panduan yang ada
  (belum ada topik format impor khusus).

Token global: `--muted` `#7a7f78` → `#656a62` (kontras AA ≥4.5:1
pada cream/putih; audit FigCraft sebelumnya 23 temuan high
kontras, 0 setelah perbaikan).

## Audit & bukti

- FigCraft `design.audit` (preset recommended, grid 2): skor 85,
  **high 0**. Sisa temuan disengaja mengikuti kode: border solid
  (bukan opacity 8%), trailing period pada nama anak asli dari data
  ("Citra N."), glyph ✓/✦ sebagai ikon, dan skala type size yang
  mencerminkan kode existing.
- `design/exports/`: `sebelum-*.png`, `*-remake.png` (desain),
  `pindaian-agen-referensi.png`, `popup-*.png`,
  `impl-*.png` (screenshot aplikasi hasil implementasi, browser
  disposable + seed sintetis).
- Verifikasi kode: `bun test` 224 pass/0 fail, `typecheck` bersih,
  Biome 0 error (warning existing), screenshot browser untuk
  kedua halaman + popup.
- Catatan: format tanggal pada input native mengikuti locale
  browser (`lang="id-ID"` dipasang; browser en-US tetap menampilkan
  MM/DD/YYYY di mesin uji).

Riset layout lengkap (Apple HIG, NNGroup, Google PAIR, Microsoft
HAX + audit clutter per elemen): `research-layout-pindaian-agen.md`.
Layout halaman ini belum teruji pada bidan/kader nyata — uji
lapangan tetap pekerjaan terbuka (lihat Risiko di dokumen riset).
