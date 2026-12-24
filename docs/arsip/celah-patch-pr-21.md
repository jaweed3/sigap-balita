# Celah PR #21 → daftar patch untuk sesi terpisah

Review PR [#21 `docs(submission): proposal teknis dan catatan uji demo juri`](https://github.com/jaweed3/sigap-balita/pull/21)
(base `main`, head `docs/proposal-teknis-19`, +382/−0, docs-only).
Status GitHub: `MERGEABLE` / `CLEAN`, tidak ketinggalan `main`, semua check CI hijau
(`check`, `Container smoke` ×2, `GitGuardian`), belum ada review.

Karena PR ini docs-only, "celah"-nya hampir semua berupa **klaim yang tidak cocok
dengan isi repo**, bukan bug kode. Semua temuan di bawah diverifikasi dengan
perintah yang dicantumkan, bukan dugaan.

Semua item berbentuk `[ ] C-xx` supaya bisa dicentang satu per satu di sesi patch.
`(pre-existing)` = masalah lama di `main`, bukan diperkenalkan PR ini, tapi ikut
terbawa/terungkap oleh dokumen yang baru ditambahkan.

## Ringkasan prioritas

| Prioritas | Jumlah | Arti                                                             |
| --------- | ------ | ---------------------------------------------------------------- |
| P0        | 4 terbuka (C-01 sebagian) | Klaim salah/berlawanan yang bisa dinilai juri atau merusak rujukan |
| P1        | 7      | Tidak konsisten, basi, atau kurang lengkap                         |
| P2        | 6      | Kosmetik, konvensi, dan pencegahan angka busuk                     |

## Status sesi patch

Dikerjakan 21 Des 2026. **Belum ada yang di-commit/di-push.**

| Item | Status | Bukti / catatan |
| ---- | ------ | --------------- |
| C-01 | selesai | `LICENSE` = AGPL-3.0 penuh + blok additional terms; `ADDITIONAL-TERMS.md`; README diperbarui; baris lisensi proposal ikut diubah di branch PR |
| C-02 | selesai | `prettier --check --end-of-line auto` → "All matched files use Prettier code style!" (proposal, uji-demo-juri, uji-pengguna/README) |
| C-03 | selesai | `docs/feature-map.md` → `feature-map.md` |
| C-04 | selesai | Akar masalah: reset menghapus sesi pemanggil sendiri → UI basi. `resetDemoWorkspace(exceptTokenHash)` + `resetAndSeed({ keepSessionToken })` + route mengirim token. Test baru di `tests/helpers/authScenario.ts` **gagal tanpa fix**, lulus dengan fix; e2e browser: reset → `Menunggu (7)`/`Terkirim (0)` tanpa reload |
| C-05 | selesai | `844` → `853` (output `check:casing` di head PR) |
| C-06 | sebagian | Angka di kedua dokumen diberi kualifikasi ("dari seed") + penjelasan kenapa instance publik bisa beda. Instance publiknya sendiri belum di-reset ke seed |
| C-07 | belum | Body PR masih basi. Perlu diubah **setelah** perubahan dokumen di-commit/di-push, kalau tidak klaimnya justru jadi bohong |
| C-08 | selesai | Screenshot `demo/` di-rename ke `01`–`05`, tautan diperbarui |
| C-09 | selesai | `docs/uji-pengguna/README.md` mencantumkan `screenshots/demo/` + tautan ke `../uji-demo-juri.md` |
| C-10 | selesai | README punya bagian "Submission & demo" (demo publik, proposal, catatan uji, feature-map) |
| C-11 | selesai | Baris versi Bun/agent-browser/Chrome dihapus, diganti satu baris "Lingkungan" yang tidak cepat basi |
| C-12 | sebagian | Ditambah baris "Sumber angka" yang menunjuk sitasi lengkap di `fondasi-posyandu.md` §Sumber. URL resmi per dokumen **belum** ditambahkan (butuh pencarian sumber satu per satu) |
| C-13 | selesai | `.gitattributes` baru (mp4/webm/m4a/mp3/png/jpg binary, svg text) |
| C-14 | belum | Butuh narasi manusia — tidak bisa dikerjakan agen |
| C-15 | selesai | Render `pandoc → weasyprint` (A4): **8 halaman** → masih di bawah batas 10 |
| C-16 | selesai | Judul → "Uji Demo sebagai Juri (lokal & tautan publik)" |
| C-17 | selesai | Keputusan: angka uji boleh ada **hanya** bila disertai tanggal verifikasi (bagian §6.4 memang sudah bertanggal), atau dihapus |
| C-18 | selesai | Ditambah catatan kenapa `PORT=4173` (hindari bentrok dengan dev server :3000) |

Lokasi kerja patch dokumen PR: worktree `/Users/wedjaw/project/sigap-balita-pr21-patch` (branch `docs/proposal-teknis-19`).

---

## P0

### [x] C-01 Lisensi bertentangan: proposal "AGPL v3", `LICENSE` "MIT", README "AGPL"

- **Status:** selesai untuk `main` (20 Des 2026) — `LICENSE` kini berisi teks AGPL-3.0
  lengkap (661 baris, dari gnu.org) + blok "Additional Terms" di akhirnya;
  `README.md` §Lisensi sudah diperbarui; batasan Anthropic ada di
  `ADDITIONAL-TERMS.md`. **Sisa pekerjaan:** baris `Lisensi` di
  `docs/proposal-teknis.md` (masih `AGPL v3 or newer`) harus ikut diubah di
  branch PR `docs/proposal-teknis-19`.
- **Lokasi:** `docs/proposal-teknis.md` (tabel identitas, baris `Lisensi`),
  `LICENSE`, `README.md` §Lisensi.
- **Bukti:**
  ```
  $ head -1 LICENSE
  MIT License
  $ grep -n "Lisensi" README.md
  180:## Lisensi
  182:AGPL v3 or newer — lihat [LICENSE](LICENSE).
  ```
  Proposal menulis `AGPL v3 or newer` (sejalan dengan README), tetapi file
  `LICENSE` di repo benar-benar berisi teks MIT.
- **Kenapa penting:** lisensi adalah salah satu field resmi submission. Kalau
  juri mengunduh repo dan membaca `LICENSE`, mereka melihat MIT sementara
  proposal/README menyebut AGPL. Ini dua klaim yang saling meniadakan.
- **Usulan patch:** putuskan satu lisensi (jika memang AGPL v3 untuk
  submission, ganti isi `LICENSE` dengan teks AGPL-3.0 resmi + perbarui README
  dan proposal; jika MIT, ubah README:182 dan proposal). Hapus keraguan, jangan
  tambahkan "atau" baru.
- **Kriteria selesai:** `head -1 LICENSE`, `README.md` §Lisensi, dan baris
  `Lisensi` di proposal menyebut lisensi yang sama; `grep -ri "agpl" .` (di luar
  node_modules) tidak menyisakan klaim lama.

### [x] C-02 Kedua dokumen baru tidak lolos Prettier, padahal PR mengklaim lolos

- **Lokasi:** `docs/proposal-teknis.md`, `docs/uji-demo-juri.md`.
- **Bukti** (worktree bersih dari head PR, memakai `.prettierrc` repo):
  ```
  $ npx prettier --check --end-of-line auto docs/proposal-teknis.md docs/uji-demo-juri.md
  [warn] docs/proposal-teknis.md
  [warn] docs/uji-demo-juri.md
  [warn] Code style issues found in 2 files.
  ```
  Penyebabnya tabel markdown yang kolomnya tidak diratakan (padding), mis. tabel
  identitas di awal proposal dan tabel lingkungan di uji-demo-juri.
- **Kenapa lolos dari CI:** `format:check` di `package.json` hanya mencakup
  `src`, `tests`, `scripts`, `api-collection`, dan beberapa file root — **`docs/`
  tidak pernah diperiksa**.
- **Usulan patch:** jalankan
  `npx prettier --write --end-of-line auto docs/proposal-teknis.md docs/uji-demo-juri.md`,
  commit, lalu perbaiki klaim di deskripsi PR (lihat C-11). Opsional: tambahkan
  `docs/**/*.md` ke `format:check` agar tidak terulang.
- **Kriteria selesai:** perintah `--check` di atas keluar 0.

### [x] C-03 Rujukan `docs/feature-map.md` menunjuk file yang tidak ada

- **Lokasi:** `docs/uji-demo-juri.md`, bagian "Cara mengulang":
  `# Disarankan DB disposable, bukan DB demo default (docs/feature-map.md §1)`
- **Bukti:**
  ```
  $ ls docs/feature-map.md
  ls: docs/feature-map.md: No such file or directory
  $ ls feature-map.md
  feature-map.md
  ```
  Isi yang dimaksud memang ada di `feature-map.md:24` ("### Setup disposable
  (selalu, jangan sentuh DB demo user)").
- **Usulan patch:** ganti menjadi `feature-map.md §1` (atau `../feature-map.md`
  bila ingin eksplisit relatif). Sekalian cek ulang seluruh rujukan gaya
  `docs/<file>.md` di kedua dokumen.
- **Kriteria selesai:** setiap path yang disebut di prosa maupun blok kode dapat
  di-`test -e`.

### [x] C-04 Bug UI Reset Demo dibingkai sebagai "bukan kegagalan"

- **Lokasi:** `docs/uji-demo-juri.md`, paragraf "Catatan kecil: setelah reset, UI
  sempat menampilkan angka lama sampai halaman dimuat ulang… Ini bukan kegagalan
  reset."
- **Masalah:** reset memang benar di sisi DB, tetapi **UI menampilkan data basi**
  sampai reload. Ini bug tampilan (state tidak di-refresh setelah mutasi), bukan
  sekadar catatan. Untuk demo lomba, juri yang melakukan reset dan melihat angka
  lama akan menganggap reset gagal.
- **Usulan patch:** (a) perbaiki di klien: setelah `POST /demo/reset` sukses,
  invalidate/refetch state antrean (atau reload data lewat store yang ada);
  (b) tambahkan test/agent-browser step "reset → UI langsung menunjukkan
  `Menunggu (7)` tanpa reload"; (c) baru setelah itu perbarui kalimat di dokumen.
- **Kriteria selesai:** e2e reset tanpa reload manual menampilkan angka seed, dan
  dokumen tidak lagi memuat catatan kompromi ini.

### [x] C-05 Angka `check:casing` di proposal sudah salah sejak commit-nya

- **Lokasi:** `docs/proposal-teknis.md` §6.4 ("`check:casing` 844 file, 0
  pelanggaran").
- **Bukti:** di head PR itu sendiri:
  ```
  $ bun run check:casing
  checked=853 offenders=0
  ```
  (di `main` hari ini: `checked=889`).
- **Usulan patch:** ganti dengan angka dari commit terakhir, atau lebih baik
  hilangkan angka mutlaknya dan tulis "`check:casing` bersih (0 pelanggaran)" —
  angka file berubah setiap commit (lihat C-17).
- **Kriteria selesai:** angka di dokumen sama dengan output perintah pada commit
  yang sama, atau angka mutlaknya dihapus.

---

## P1

### [ ] C-06 Data demo publik melenceng dari seed (8 tugas vs 7)

- **Lokasi:** `docs/proposal-teknis.md` §7 ("dashboard antrean (7 anak…)"),
  §7.1 ("dashboard 7 anak tampil"), vs `docs/uji-demo-juri.md` baris 8 ("dashboard
  Bidan terbuka (8 tugas)").
- **Masalah:** instance publik `https://sigap.wedjaw.my.id` punya 8 tugas,
  sedangkan seed lokal 7. Dua dokumen dalam satu PR menyebut angka berbeda untuk
  hal yang sama, dan yang lebih penting: **data demo publik tidak sama dengan
  seed**, sehingga panduan juri bisa tidak cocok dengan yang mereka lihat.
- **Usulan patch:** jalankan `Reset Demo` di instance publik (dengan
  `ENABLE_DEMO_RESET=1`) agar kembali ke seed, lalu samakan angkanya; tambahkan
  langkah verifikasi sebelum submission ("`curl` + cek jumlah tugas = 7").
- **Kriteria selesai:** kedua dokumen menyebut angka yang sama dan instance
  publik sudah seed.

### [ ] C-07 Deskripsi PR basi terhadap commit terakhir

- **Lokasi:** body PR #21 ("Rekaman draft golden path (`docs/demo-golden-path-draft.webm`,
  84 detik, tanpa narasi)").
- **Bukti:** file yang benar-benar ada di PR adalah `docs/demo-golden-path.mp4`
  (tidak ada `.webm`):
  ```
  $ ffprobe … docs/demo-golden-path.mp4
  codec_name=h264  width=930  height=918  r_frame_rate=30/1
  duration=164.166016
  ```
  (commit `b28e84a` "video golden path dengan caption" menggantikannya).
- **Usulan patch:** perbarui body PR: nama file, durasi 2 menit 44 detik, ada
  caption, belum ada narasi. Sekalian hapus klaim Prettier yang salah (C-02).
- **Kriteria selesai:** setiap nama file dan angka di body PR ada di diff.

### [x] C-08 Nomor screenshot `demo/` mulai dari 05, melanggar konvensi folder lain

- **Lokasi:** `docs/uji-pengguna/screenshots/demo/05-…png` … `09-…png`.
- **Bukti:** folder lain selalu mulai `01`:
  ```
  screenshots/bidan:  01-landing.png 02-early-access-popup.png 03-login.png …
  screenshots/kader:  01-landing-hp.png 02-popup-awal.png 03-login-hp.png …
  ```
- **Usulan patch:** rename menjadi `01-bidan-antrean.png` … `05-tautan-publik-bidan.png`
  dan perbarui tautan di `docs/uji-demo-juri.md`.
- **Kriteria selesai:** folder `demo/` berurutan dari `01` dan semua tautan
  screenshot di dokumen resolve.

### [x] C-09 Indeks screenshot di `docs/uji-pengguna/README.md` belum mencantumkan `demo/`

- **Lokasi:** `docs/uji-pengguna/README.md:66-68` (menyebut `screenshots/styled/`,
  `screenshots/bidan/` 55 file, `screenshots/kader/` 30 file).
- **Bukti:** hitungan lama masih benar (`ls | wc -l`: 55 dan 30), tetapi folder
  `demo/` (5 file baru) tidak disebut sama sekali.
- **Usulan patch:** tambahkan satu baris untuk `screenshots/demo/` beserta
  konteksnya (bukti uji demo juri) dan tautkan ke `../uji-demo-juri.md`.
- **Kriteria selesai:** README menyebut ketiga folder screenshot + demo.

### [x] C-10 `README.md` tidak menautkan dokumen submission baru

- **Lokasi:** `README.md`.
- **Bukti:** `grep -n "proposal-teknis\|uji-demo-juri" README.md` → kosong.
- **Masalah:** dokumen paling penting untuk juri hanya bisa ditemukan dengan
  menjelajah `docs/`. README juga tidak menyebut tautan demo publik di bagian
  pembuka (hanya di bagian deploy).
- **Usulan patch:** tambahkan bagian pendek "Submission & demo" berisi tautan
  `https://sigap.wedjaw.my.id`, `docs/proposal-teknis.md`, dan
  `docs/uji-demo-juri.md`.
- **Kriteria selesai:** README menautkan kedua dokumen dan tautan demo.

### [x] C-11 Klaim versi lingkungan tidak cocok dengan mesin ini / tidak terverifikasi

- **Lokasi:** `docs/uji-demo-juri.md`, tabel "Lingkungan uji".
- **Bukti:**
  ```
  Bun               : dokumen 1.5.0   → terpasang: 1.4.3
  Browser otomasi   : dokumen 0.45.1  → terpasang: agent-browser 0.39.1
  Chrome            : dokumen 159.0.8154.108 → tidak bisa diverifikasi dari Info.plist
  ```
- **Masalah:** angka versi ini tidak bisa direproduksi pembaca dan langsung basi.
- **Usulan patch:** pertahankan hanya yang relevan (mis. "agent-browser (Chromium
  headed)"), atau cantumkan sebagai "saat pengujian" dengan tanggal dan cara
  cek versi. Jangan biarkan tabel terbaca sebagai syarat.
- **Kriteria selesai:** tidak ada versi yang tidak bisa dicek ulang oleh pembaca.

### [ ] C-12 Tabel bukti publik (§2.2) tanpa tautan sumber

- **Lokasi:** `docs/proposal-teknis.md` §2.2 "Bukti publik".
- **Masalah:** semua angka (80,96%, 304.282 Posyandu, 1.415.919 kader, 63,69%,
  19,8% stunting, RR 1,22) hanya menyebut nama dokumen sumber tanpa URL/DOI atau
  tahun terbit lengkap, sehingga juri tidak bisa memverifikasi.
- **Usulan patch:** tambahkan kolom atau catatan kaki berisi tautan resmi
  (Profil Kesehatan Indonesia 2024, Renstra Kemenkes, Susenas Maret 2024, SSGI
  2024, Cochrane LHW / GMP 2023) beserta tanggal akses.
- **Kriteria selesai:** setiap baris tabel punya sumber yang bisa dibuka.

---

## P2

### [x] C-13 `demo-golden-path.mp4` 4,2 MB masuk git tanpa `.gitattributes`/LFS

- **Bukti:** `size=4421685`; `cat .gitattributes` → tidak ada.
- **Usulan patch:** minimal tambahkan `.gitattributes` (`*.mp4 binary`), atau
  pertimbangkan Git LFS bila akan ada lebih banyak video. Catat juga bahwa
  `docs/` dikecualikan dari image (`.containerignore:16`) sehingga tidak
  membebani build.

### [ ] C-14 Video tanpa trek audio sama sekali

- **Bukti:** `ffprobe` hanya menemukan satu stream (`0,h264,video`).
- **Status:** sudah diakui jujur di dokumen ("Belum ada voice-over"). Patch
  berikutnya: tambahkan narasi sebelum submission. Jangan hapus pengakuannya.

### [x] C-15 Klaim "maks 10 halaman isi" tidak terverifikasi

- **Lokasi:** `docs/proposal-teknis.md` penutup.
- **Bukti:** 2.240 kata (~5–6 halaman pada font normal) — kemungkinan aman, tapi
  tidak pernah dicek rendering-nya (PDF).
- **Usulan patch:** render ke PDF sekali (mis. `agent-browser pdf` atau pandoc),
  hitung halaman isi, lalu simpan PDF-nya bila panitia menerima PDF.

### [x] C-16 Judul `uji-demo-juri.md` hanya menyebut "Tautan Demo", isinya juga lokal

- **Lokasi:** `docs/uji-demo-juri.md` judul + tabel "Lingkungan uji" (aplikasi
  lokal `localhost:3000` vs tautan publik).
- **Usulan patch:** judul jadi "Uji Demo sebagai Juri (lokal & tautan publik)"
  agar pembaca tahu keduanya diuji.

### [x] C-17 Angka sensitif-waktu lain yang akan segera basi

- **Contoh:** `246 test (45 file, 930 assertion)` (benar hari ini, sudah
  diverifikasi ulang), `844 file` (salah, lihat C-05), jumlah tugas demo.
- **Usulan patch:** pilih satu gaya: (a) angka + tanggal verifikasi, atau
  (b) tanpa angka ("semua test lulus"). Lebih baik lagi: satu skrip kecil yang
  mengecek angka di dokumen terhadap output perintah (bisa masuk CI nanti).
- **Kriteria selesai:** keputusan gaya tercatat, dan angka yang tersisa adalah
  yang terakhir diverifikasi.

### [x] C-18 Port berbeda dalam satu dokumen (3000 vs 4173)

- **Lokasi:** tabel lingkungan `localhost:3000` vs blok "Cara mengulang"
  `PORT=4173`.
- **Masalah:** bukan salah, tapi tanpa penjelasan terlihat tidak konsisten.
- **Usulan patch:** tambahkan satu kalimat: port 4173 dipakai agar tidak bentrok
  dengan dev server 3000 saat uji disposable.

---

## Yang sudah benar (jangan "diperbaiki")

Supaya sesi patch tidak merusak yang sudah baik:

- Semua tautan markdown relatif di kedua dokumen resolve (dicek satu per satu di
  worktree head PR).
- `demo-golden-path.mp4` memang 2 menit 44 detik (164,17 dtk), 930×918, H.264,
  sesuai klaim dokumen.
- `bun test` **246 pass / 0 fail** (45 file, 930 expect) dan `tsc --noEmit`
  bersih di `main` maupun head PR.
- Tautan publik hidup: `curl https://sigap.wedjaw.my.id/health` → `200`,
  `{"ok":true}`.
- Klaim produk lain cocok dengan kode: throttle login (5 kegagalan / 10 menit,
  `LOGIN_MAX_FAILURES=5`, `LOGIN_WINDOW_MS=10*60*1000`, 429 + Retry-After),
  `ENABLE_DEMO_RESET` untuk reset demo di production, alias `BAL-xxx`,
  `client_mutation_id` untuk idempotensi offline, dan status
  `FALLBACK_COMPLETED` / `DETERMINISTIC_FALLBACK`.
- `docs/uji-pengguna/README.md` yang menyebut 55/30 file screenshot masih akurat.

## Perintah verifikasi ulang (copy-paste)

```bash
cd /path/ke/sigap-balita
head -1 LICENSE; grep -n "Lisensi" -A3 README.md
npx prettier --check --end-of-line auto docs/proposal-teknis.md docs/uji-demo-juri.md
test -e docs/feature-map.md || echo "C-03 masih rusak"
bun run check:casing            # bandingkan dengan C-05
curl -fsS https://sigap.wedjaw.my.id/health
agent-browser --version; bun --version
ffprobe -v error -show_entries stream=codec_type:format=duration -of default=nw=1 docs/demo-golden-path.mp4
```
