# Feature Map SigapBalita — Peta untuk Testing Agent

> Tujuan: agent (atau manusia) bisa menguji aplikasi **seperti user asli** tanpa
> membaca seluruh codebase. Dokumen ini memetakan fitur → halaman → endpoint →
> journey → invariant. Kontrak endpoint rinci ada di `api-collection/` (Bruno
> OpenCollection YAML); aturan kode di `aturan-kode.md`.

## 1. Cara agent menguji (protokol)

Tiga lapis, dari murah ke mahal — jalankan sesuai klaim yang mau dibuktikan:

| Lapis | Tool | Membuktikan | Perintah |
| --- | --- | --- | --- |
| Unit/domain | `bun test` | aturan murni (scanner, growth, selector, register parser) | `bun test` |
| API | Bruno collection + `bun run check` | kontrak HTTP, role guard, transisi status | buka `api-collection/` di Bruno; atau QA script in-process |
| Browser user asli | **agent-browser** (CLI) | alur UI nyata: klik, isi form, onboarding, screenshot | `scripts/agent-smoke.sh` (smoke) / perintah agent-browser ad-hoc |

Kenapa agent-browser untuk lapis browser: ia mengemudi Chromium via CDP dengan
snapshot accessibility-tree ber-ref (`@e1`…) plus `find text/role/label … click`.
Jauh lebih hemat token dan lebih cepat daripada Playwright MCP untuk kerja
interaktif agent; Playwright baru worth it bila nanti butuh test runner CI
dengan trace/video terstruktur — saat itu spec yang sama bisa di-port.

### Setup disposable (selalu, jangan sentuh DB demo user)

```bash
rm -f /tmp/sigap-test.db
DATABASE_PATH=/tmp/sigap-test.db WHATSAPP_PROVIDER=simulated bun run seed
DATABASE_PATH=/tmp/sigap-test.db WHATSAPP_PROVIDER=simulated PORT=4173 bun src/server/index.ts
# WAJIB WHATSAPP_PROVIDER=simulated: .env lokal bisa menunjuk Baileys sungguhan.
```

<<<<<<<< HEAD:docs/feature-map.md
Mode luring hanya aktif pada build produksi (`bun run build` lalu `bun start`), bukan Vite dev — service worker sengaja tidak didaftarkan saat HMR. Uji J-14 dengan membuka satu brief, menghentikan server, lalu reload halaman. Detail perilaku, batas, dan cara uji: [`docs/mode-luring-lapangan.md`](mode-luring-lapangan.md).
========
Mode luring hanya aktif pada build produksi (`bun run build` lalu `bun start`), bukan Vite dev — service worker sengaja tidak didaftarkan saat HMR. Uji J-14 dengan membuka satu brief, menghentikan server, lalu reload halaman. Detail perilaku, batas, dan cara uji: [`docs/mode-luring-lapangan.md`](../mode-luring-lapangan.md).
>>>>>>>> origin/docs/konsolidasi-scope:docs/arsip/feature-map.md

Akun demo seed (data sintetis `sample-data/`): `bidan` · `kader1` (Kader Sari) ·
`kader2` (Kader Rina) masuk **tanpa kata sandi** lewat tombol **Demo** di form
login production → pemilih peran ("Pilih peran demo") — jalur tercepat untuk
agent-browser. Login production (email/username + kata sandi) hanya untuk
akun asli; sandi seed lama `demo1234` tidak lagi membuka akun demo.

Reset antar-skenario: mulai ulang server dengan DB baru (paling bersih), atau
login bidan lalu `POST /api/demo/reset`. Jangan reset di tengah journey yang
sedang berjalan kecuali memang itu yang diuji.

### Pola agent-browser yang dipakai

```bash
export AGENT_BROWSER_SESSION="$(agent-browser session id --scope worktree --prefix sigap)"
agent-browser open http://localhost:4173
agent-browser snapshot -i                 # teks interaktif + ref
agent-browser find text "Coba Dulu" click # klik berdasar teks eksposur a11y
agent-browser fill @e40 bidan             # atau: find label "Email" fill ...
agent-browser wait --text "Data Anak Perlu Kunjungan"
agent-browser screenshot /tmp/bukti.png   # bukti visual tiap tahap penting
agent-browser close                       # selalu di akhir
```

Aturan main agent saat testing browser:

1. **Session bernama sendiri** (di atas) — jangan pakai session default yang dipakai user.
2. **Snapshot ulang setelah setiap perubahan halaman**; ref lama tidak dijamin valid.
3. **Screenshot = bukti.** Simpan tiap tahap kunci; laporkan path-nya di hasil.
4. **Jangan cukur lewat API untuk aksi yang sedang diuji.** Kalau yang diuji UI,
   klik beneran. API hanya untuk *setup* keadaan awal (mis. dispatch) bila
   journey-nya tentang kader — dan sebutkan itu di laporan.
5. **Onboarding**: setelah login pertama, tekan `ArrowRight` sampai habis
   (bidan 6 langkah, kader 7). Di browser yang sama, login berikutnya tidak
   memunculkannya lagi (localStorage).
6. **Keluar lewat tombol "Keluar"** antar-peran, bukan tutup tab.

Smoke yang sudah dibekukan: `scripts/agent-smoke.sh` menjalankan J-01…J-05 di
bawah ini terhadap server disposable dengan screenshot ke
`/tmp/sigap-agent-smoke/`. Exit code non-zero bila ada assertion gagal.

## 2. Peta fitur

### 2.1 Publik & sesi

| Fitur | Halaman/UI | Endpoint (Bruno) | Invariant |
| --- | --- | --- | --- |
| Landing + gerbang demo | `/` → dialog Early Access → "Lanjut ke Demo" | — | "Coba Dulu" **tidak** langsung ke login; wajib lewat dialog |
| Login | form username/kata sandi + chip demo | `POST /api/auth/login` | Salah sandi: pesan generik, sesi tidak dibuat |
| Sesi | cookie `sid` HttpOnly | `GET /api/auth/me`, `POST /api/auth/logout` | Tanpa cookie: 401 "Belum login" |
| Guard role | router per peran di App | semua route `requireUser` | Kader kena endpoint bidan: 403 (dan sebaliknya) |

### 2.2 Bidan — dashboard ko-pilot

Halaman: **Data Anak Perlu Kunjungan · Data Ibu & Balita · Vaksinasi · Rujukan ·
Evaluasi & WA · Impor Data · Pindaian Agen · Pengaturan** (`src/client/views/bidan/`),
plus section khusus **Panduan** (`src/client/views/panduan/`, `#/panduan`).

| Fitur | Endpoint kunci | Invariant |
| --- | --- | --- |
| Impor data (halaman sendiri, `#/import`) | `POST /api/imports` (1 file register lebar Format 2 **atau** 3 CSV tidy) → overlay validasi → halaman Validasi Impor | Semua baris divalidasi dulu; hanya baris lolos format yang dimasukkan ke data (lihat Validasi Impor); snapshot penuh boleh diimpor ulang sebagai **upsert-with-diff** — identik `UNCHANGED`, berubah `UPDATED` (koreksi profil/BB/status imunisasi), duplikat di file yang sama tetap ditolak; field opsional kosong tidak menghapus nilai lama (mis. nomor WA); halaman Pindaian Agen hanya menampilkan satu baris status impor terakhir (+ tautan ke sini bila memblokir pindaian) |
| Validasi Impor (`#/import-validation/<id>`) | `GET /api/imports/:id/rows`, `POST /api/imports/:id/confirm` | Verdict per baris (Diterima/Ditolak + alasan) tersimpan di `import_rows` untuk SEMUA baris; threshold tolak utuh: total ditolak >10%, atau satu file >20%, atau 0 anak diterima → konfirmasi 409 dan tidak ada satu pun baris masuk data; baris ditolak tidak pernah masuk tabel anak/timbang/imunisasi |
| Pindaian agen (ringkasan paling atas) | `POST /api/agent/run` | `agent/run` 409 bila impor terbaru belum dikonfirmasi bidan; hasil scan selalu `PENDING_MIDWIFE_APPROVAL`; nama tool teknis tidak ditampilkan di UI bidan (jejak langkah polos di popup cara kerja agen; raw trace tersimpan sebagai data audit server) |
| Antrean kunjungan | `POST /api/tasks/:id/approve` (APPROVE/POSTPONE+reason) | Tidak ada dispatch tanpa persetujuan bidan per anak |
| Dispatch | `POST /api/cycles/:id/dispatch` | Hanya APPROVED → ASSIGNED; WA ke kader+ibu; respons `delivered` vs `queued` jujur |
| Monitoring ibu/balita | `GET /api/children` | Penilaian dihitung server; BGM = penanda sumber, verifikasi bidan |
| Vaksinasi | `GET /api/vaccinations`, `POST …/immunizations/:id/status` | Update status hanya bidan |
| Rujukan 4 langkah | decide → send → resolve (`/api/referrals…`) | Transisi di luar urutan: 409; tujuan selalu puskesmas binaan |
| Evaluasi & WA | `GET /api/evaluation`, followup, whatsapp status/connect/disconnect | Pesan keluar hanya teks yang sudah diperiksa bidan; mode simulasi dilaporkan apa adanya. Evaluasi juga mengembalikan `absence_reasons` (agregat alasan absen), `aged_tasks` (tugas aktif lewat `promised_date` atau terbuka ≥7 hari, maks. 20), dan `realization` (outcome `COMPLETED` siklus sebelumnya diverifikasi dari impor siklus berjalan: penimbangan periode berjalan / imunisasi GIVEN setelah outcome) |
| Ekspor hasil kunjungan | `GET /api/cycles/:id/export.csv` | Alias anak saja (tanpa NIK/nomor telepon); isi deterministik per siklus (idempoten); siklus kosong = header saja; hanya BIDAN |
| Register WA | invite, draft, decide, tambah anak | Bot tidak membuat record; bidan yang menyimpan; perubahan WA menunggu keputusan |
| Pindaian agen (jejak langkah) | `GET /api/summary` (agentRun, toolCalls, agent_brief) | Tool LLM read-only; nama anak/NIK tidak dikirim ke model |
| Pengaturan | `GET /api/settings`, `PUT /api/settings/scan-config`, `PUT /api/settings/message-template`, `PUT /api/kader-assignments/:id`, koneksi WA, demo reset | Ambang/bobot divalidasi server (400 di luar rentang) dan berlaku pada run agen berikutnya; template wajib `{mother}`+`{kader}`; penugasan RT dipakai penugasan tugas run berikutnya; reset demo destruktif — hanya untuk data sintetis |
| Pengingat pra-hari-H | `POST /api/pre-reminders` (bidan: tanggal + offset 0/1/2) + scheduler harian `sendDuePreReminders` | Aturan jadwal terstruktur (`posyandu_schedule_rule`: tanggal tetap 1–28 atau minggu ke-n hari tertentu) di scan-config; template `PRE_REMINDER_PARENT` disetujui bidan. Idempoten per anak+tanggal+offset; anak tanpa nomor WA dilewati & dihitung; hanya balita aktif usia <60 bulan pada tanggal itu |

### 2.3 Kader — kunjungan lapangan

Halaman: **Hari Ini · Wilayah Saya · Riwayat · Pengaturan** (`src/client/views/kader/`).

| Fitur | Endpoint kunci | Invariant |
| --- | --- | --- |
| Hari Ini (ringkasan + daftar) | `GET /api/kader/summary`, `GET /api/tasks/mine` | Ter-scope `assigned_kader_id` + posyandu; hanya siklus terakhir (latest) |
| Brief tugas | `GET /api/kader/tasks/:id/brief` | Tugas orang lain: 403; riwayat BB/imunisasi = data sumber, bukan penilaian baru |
| Mulai kunjungan | `POST /api/tasks/:id/start` | Hanya dari ASSIGNED/RESCHEDULED; lain: 409 |
| Catat hasil | `POST /api/tasks/:id/outcome` | DANGER_SIGN→ESCALATED (+rujukan), HOUSE_EMPTY/CHILD_SICK/REFUSED→RESCHEDULED, lain→COMPLETED; `notes` wajib untuk DANGER_SIGN/REFUSED/MOVED/CHILD_SICK; `client_mutation_id` stabil saat retry (anti-dobel). Opsional: `absence_reason` (WORK/DISTANCE_NO_ESCORT/CHILD_SICK_OR_SLEEP/FORGOT_SCHEDULE/THOUGHT_COMPLETE/SERVICE_EXPERIENCE/OTHER — hanya outcome ditemui/jadwal-ulang) dan `promised_date` (tanggal nyata hari ini s.d. +90 hari; server menolak 400 di luar itu), ikut antrean offline |
| Kunjungan ulang | start pada RESCHEDULED | Outcome kedua tercatat sebagai upaya baru; yang pertama tetap di riwayat tugas |
| WA ke ibu (template) | `POST /api/kader/tasks/:id/parent-message` | Teks selalu dari server/template; tidak ada teks bebas dari kader; `delivered` vs `queued` jujur |
| Offline queue | localStorage (client) | Mutasi gagal jaringan antre & terkirim ulang tepat sekali (mutation id); penolakan server tidak diantrekan |
| Wilayah Saya | `GET /api/kader/children` | Read-only; hanya RT penugasan (`kader_assignments`) |
| Riwayat | `GET /api/tasks/mine?scope=history` | Semua siklus milik kader, termasuk yang sudah CLOSED |
| Simpan nomor WA ibu | `POST /api/children/:childId/phone` | Route bersama bidan+kader; nomor dinormalisasi 62…, audit 4 digit terakhir |
| Mode luring lapangan | `/sw.js` (aset), snapshot `sigap_kader_snapshot_v1:<user>` | Reload tanpa jaringan tetap menampilkan daftar tugas + brief terakhir dengan chip “Luring” dan waktu data; hasil kunjungan masuk antrean dan tersinkron tepat sekali; snapshot dihapus saat logout/ganti akun; respons API tidak di-cache service worker |

### 2.4 Ibu via WhatsApp (tanpa aplikasi)

Ibu hanya membalas WA. Bot (`ParentReplyService`) berperilaku deterministik:

| Balasan ibu | Efek | Invariant |
| --- | --- | --- |
| `1` | tugas tercatat VISIT_OK | Terikat ke tugas dari nomor pengirim |
| `2` | POSYANDU_OK | — |
| Minta jadwal ulang | tugas → RESCHEDULED | Muncul lagi di Hari Ini kader untuk dikunjungi ulang |
| "status anak" / "apakah normal?" | ringkasan faktual CHECK_STATUS (`TANYA_STATUS`) | Bot **tidak menilai normal/tidak/gizi**; hanya timbang terakhir (+ sebelumnya & tercatat/belum bulan ini), ringkasan imunisasi, jadwal, dan arahan verifikasi ke bidan. Sapaan memakai **nama anak** (mis. Adit), bukan alias `BAL-xxx` |
| Tanya data ke-4 dst. dalam 24 jam | stop sekali (`LIMIT`), lalu diam | Maks. 3 pertanyaan pull/nomor/24 jam (rolling, dihitung dari `wa_inbound`); tanda bahaya, `1`/`2`, & jadwal ulang **bypass** limit. Reset natural saat pertanyaan lama keluar jendela 24 jam |
| Nomor ambigus (2 ibu / 2 posyandu) | fail-closed `IDENTITY_AMBIGUOUS` | Tidak ada nama/data anak ditampilkan; task binding wajib cocok nomor pengirim. Tanda bahaya hanya arahan generik, tanpa rujukan terikat anak |
| Data record tidak wajar | ditahan dari jawaban | Umur ukur >72 bulan, BB di luar 0,5–40 kg, TB di luar 35–140 cm, tanggal tak nyata/masa depan, selisih >10 kg, atau imunisasi tak valid → tidak diecho; ibu diarahkan verifikasi ke bidan |
| Kata kunci bahaya | ESCALATED + kandidat rujukan | Klasifikasi bahaya **selalu pertama**, tidak tertelan alur lain; bot tidak memberi nasihat klinis |
| Data register (teks/voice) | klarifikasi ya/salah → antrean bidan | Tanpa ya: tidak ada yang disimpan; tahap `invited` bukan draf |
| Voice note tanpa sesi pendataan | diabaikan (hanya terlog) | Tidak ditranskrip, tidak dibalas |

Jalur uji tanpa socket sungguhan: `POST /api/whatsapp/inbound` (bidan) +
`register-invite*`. **Jangan pernah** menjalankan jalur Baileys sungguhan saat
testing — paksa `WHATSAPP_PROVIDER=simulated` (lihat §1).

## 3. Katalog journey

ID ini dipakai smoke script dan laporan agent. "Level" = cara termurah membuktikan.

| ID | Journey | Langkah inti (user asli) | Ekspektasi | Level |
| --- | --- | --- | --- | --- |
| J-01 | Login gagal | Landing → Coba Dulu → Lanjut ke Demo → isi sandi salah → Masuk | Pesan "Email/username atau kata sandi salah", tetap di form | Browser |
| J-02 | Bidan menyetujui & dispatch | Login bidan (tombol Demo → pemilih peran) → lewati onboarding → Setujui tugas pertama → "Kirim 1 tugas ke kader" | Tombol dispatch muncul sesudah approve; sesudah klik, antrean berkurang | Browser |
| J-03 | Kader menerima & mengerjakan | Login Kader Sari → onboarding → Hari Ini → tugas terlihat → Mulai Kunjungan → Simpan Hasil | Ringkasan berubah: perlu 1→0, selesai 0→1; feedback "tersimpan" | Browser |
| J-04 | Isolasi antar-kader | Login Kader Rina | "0 perlu dikunjungi" untuk tugas kader lain | Browser |
| J-05 | Logout → landing | Keluar | Kembali ke landing, sesi hilang | Browser |
| J-06 | Jadwal ulang dikunjungi lagi | Ibu balas minta jadwal ulang (inbound) ATAU kader catat HOUSE_EMPTY → kader mulai ulang tugas RESCHEDULED → outcome kedua | Tugas yang sama bisa dimulai lagi; riwayat menampilkan 2 upaya | API + Browser |
| J-07 | Tanda bahaya | Kader catat DANGER_SIGN tanpa catatan → ditolak; isi catatan → eskalasi | 400 tanpa catatan; sesudahnya status Eskalasi + rujukan terlihat bidan; WA followup template bisa dikirim kader | API + Browser |
| J-08 | Register anak existing via WA | Bidan invite → ibu kirim data cocok → balas "ya" → bidan approve di detail anak | `pending_register` terisi sebelum approve, record lama berubah sesudahnya | API |
| J-09 | Pendaftaran baru via WA | Invite nomor baru → data lengkap → "ya" → bidan baca draf → simpan anak | Draf submitted terbaca bidan; anak baru dibuat bidan, bukan bot | API |
| J-10 | Role guard | Kader panggil endpoint bidan (mis. agent/run), bidan panggil kader summary | 403 | API |
| J-11 | Offline outcome | Matikan jaringan → simpan outcome → nyalakan lagi → sync | Outcome terkirim tepat sekali (tidak dobel) | Browser |
| J-12 | Rujukan 4 langkah | Kandidat → keputusan bidan → kirim → selesai | Transisi di luar urutan 409; stepper kader read-only bergerak | API + Browser |
| J-13 | Reset demo | Bidan POST demo/reset | Data seed kembali; sesi login tetap berlaku | API |
| J-14 | Buka ulang tanpa jaringan | Login kader → buka Hari Ini + satu brief → hentikan server → reload halaman → buka tugas → simpan hasil | App shell + snapshot tampil dengan chip “Luring” dan waktu data; brief terbuka; hasil masuk antrean; setelah server hidup tersinkron tepat sekali | Browser (build produksi) |

## 4. Yang tidak boleh dilakukan agent saat testing

- Jangan memakai DB demo user (`data/app.db` default) sebagai arena uji — selalu disposable.
- Jangan biarkan `WHATSAPP_PROVIDER=baileys` dari `.env` lokal saat smoke — selalu `simulated`.
- Jangan mengubah data seed di `sample-data/` untuk membuat skenario; buat skenario
  lewat API/UI di atas DB disposable.
- Jangan melaporkan "terkirim" untuk pesan outbox simulasi — bedakan
  `delivered` vs `queued` sesuai respons API.
- Screenshot yang berisi data pribadi asli tidak boleh dibuat — semua data di
  sini sintetis (`sample-data/`), dan nomor WA ditampilkan ter-mask di UI.
