# Panduan Pengembangan

Sumber kebenaran untuk cara kerja kode, lane, dan review. Diperbarui 24 Desember 2026.
Menggabungkan aturan yang masih relevan dari `aturan-kode.md`, `KOORDINASI-AGEN.md`,
dan `CONTRIBUTING.md` yang kini dihapus dari root repo. Standar engineering umum
tetap ringkas di `AGENTS.md`; `biome.json` dan `tsconfig.json` adalah penegak otomatis.

## Setup lokal dan perintah cek

Prasyarat: Bun >= 1.1. Ikuti persis lockfile, jangan menjalankan `bun add` untuk
dependensi yang sudah ada.

```bash
bun install
cp .env.example .env  # opsional untuk lokal, tinjau semua variabel
bun run seed          # database demo sintetis dari sample-data/ (48 anak)
bun run build         # build frontend SolidJS ke dist/client
bun start             # API + frontend di http://localhost:3000
```

Mode pengembangan: `bun run dev` (server :3000) dan `bun run dev:web`
(Vite :5173) di terminal terpisah. Login Demo dipilih lewat tombol **Demo**
lalu pemilih peran, tanpa kata sandi; login production memakai akun asli yang
dibuat lewat `INITIAL_ADMIN_*` atau `bun run create-admin`.

Gerbang sebelum review:

```bash
bun run check         # lint + format:check + typecheck + check:casing + build:web + test
bun run lint          # Biome: 0 error wajib
bun run typecheck     # tsc strict + noUnusedLocals/Parameters, termasuk tests/
bun run check:casing  # guard tabrakan nama file beda kapitalisasi
bun test              # unit test domain, selector, service murni
bun run format        # Prettier seluruh file kode dan konfigurasi yang dicakup
```

Formatter repo adalah Prettier (`.prettierrc.json`: printWidth 80, 2 spasi,
LF, semikolon, double quote, trailing comma). Biome adalah linter saja
(`formatter.enabled: false`), dan `bun run check` memeriksa drift format.
Pemeriksaan tambahan yang dipakai saat perlu: `scripts/check-file-lines.py`
(pedoman view > ~350 baris atau service > ~400 baris wajib dipecah) dan
`scripts/agent-smoke.sh` (smoke browser terhadap server disposable). Data demo
harus sintetis; jangan pernah commit data pasien, NIK, nomor telepon asli,
`.env`, atau folder `baileys-auth/`. Perubahan env mengubah `.env.example`
dalam PR yang sama.

## Arsitektur kode dan aturan turunan

```
src/shared/     tipe dan fungsi murni bersama client dan server
src/server/
  domain/       logika murni yang bisa diuji unit (scanner, SKDN, agentTools)
  repositories/ satu-satunya tempat SQL bisnis; infrastructure hanya DB/sesi
  services/     orkestrasi workflow dan ringkasan; workflowInstance.ts = composition root
  ports/        kontrak murni: Notifier, AgentOrchestrator, Transcriber, RegisterExtractor
  adapters/     implementasi port, tidak mendefinisikan port
  http/         route Elysia per peran: validasi input, requireUser, delegasi service
  infrastructure/ koneksi DB, sesi, helper HTTP, header keamanan
src/client/
  views/        per peran, container tipis + halaman
  components/   komponen presentasi bersama
  lib/          helper format, audio, antrean offline
```

- **SQL hanya di `repositories/`.** Route dan service tidak menulis query domain;
  pengecualian sah hanya koneksi/sesi di `infrastructure/` dan seed demo.
- **Arah dependensi port dan adapter.** Service mengimpor `ports/`, `shared/`,
  dan `domain/`, tidak pernah folder `adapters/` konkret. Adapter dirangkai hanya
  di `services/workflowInstance.ts`.
- **Penilaian dihitung server/domain.** Frontend hanya me-render. View tidak
  menghitung skor, status gizi, atau transisi status sendiri.
- **Guardrail di server, bukan di promp atau UI.** Kepemilikan tugas, transisi
  status, dan syarat peran dicek di service/route. Menyembunyikan tombol bukan
  pengaman. Satu-satunya penulis `visit_outcomes` dan status tugas adalah
  workflow kader lewat jalur yang sah di `WorkflowService`.
- **Fitur baru mengikuti pola peran yang ada.** Halaman di `views/<peran>/`,
  data di `use<Peran>Data`, selector murni yang bisa ditest, DTO bersama di
  `shared/types.ts`. Status tugas, outcome, dan kode flag memakai konstanta
  bersama, bukan literal baru.

## Anti-pattern yang ditolak di review

1. `any` atau `as any` baru, terutama di batas API/DTO; DTO baru wajib bertipe di `shared/`.
2. SQL bisnis di luar `repositories/`.
3. Logika bisnis di view atau komponen.
4. File raksasa tanpa pemecahan per tanggung jawab.
5. `console.log` di kode aplikasi; jalur domain lewat audit/telemetri, bukan console.
6. `catch {}` tanpa alasan eksplisit; error tak terduga naik, jangan ditelan.
7. Balasan sukses palsu atau error generik yang menutupi kegagalan mutasi.
8. Duplikasi utilitas yang sudah ada; cari dulu di `shared/`, `domain/`, atau `lib/`.
9. Status dan kode berserakan sebagai string literal tanpa definisi bersama.
10. Komentar yang mengulang kode, menarasi langkah patch, atau membenarkan jalan pintas.
11. `TODO:` tanpa alasan dan arah.
12. Data sensitif (nomor WA, NIK, nama) di log, URL, atau payload yang tidak perlu;
    model LLM hanya menerima `child_alias` (lihat `docs/arsitektur.md`).
13. Logika murni baru tanpa tes unit.
14. Mengubah file yang sedang dikerjakan orang lain tanpa koordinasi.

Uji komentar: sebelum review, setiap komentar baru wajib menjawab ya untuk
ketiganya: menyebut invariant domain/keamanan yang ditegakkan kode di bawahnya,
membuat pembaca paham kenapa alternatif lain salah, dan tidak menggantikan
struktur kode yang seharusnya jelas dari nama fungsi atau state machine.

## Cara kerja lane dan review

Bekerja di satu working tree bersama dengan aturan berikut (dari buku koordinasi
4 agent, 15 Desember 2026):

1. **Baca dulu status lane** sebelum mulai: cek siapa mengerjakan apa dan file
   mana yang sedang disentuh. Umumkan lebih dulu sebelum mengedit file panas
   atau file yang sedang ditulis orang lain; jangan menimpa perubahan tanpa koordinasi.
2. **Satu lane, satu tanggung jawab.** Setiap pekerjaan mencatat status, tugas
   aktif, file yang disentuh, blocker, dan handoff. Bila ada keputusan yang
   mengubah arah, catat alasannya agar tidak diperdebatkan ulang.
3. **Pisahkan commit per scope.** Bila beberapa perubahan harus menyatu, satu
   commit gabungan dengan pesan yang menyebut semua scope lebih aman daripada
   commit parsial yang setengah jadi.
4. **Log hanya ditambah, tidak mengubah milik orang lain.** Handoff memuat
   status terakhir, daftar file yang berubah, perintah verifikasi beserta
   hasilnya, dan pekerjaan yang tersisa.
5. **Sebelum minta review:** jalankan `bun run check`, periksa ulang file yang
   diubah untuk duplikasi logika, tanggung jawab fungsi, serta import, variabel,
   atau kode mati yang tidak terpakai. Perbaiki masalah yang diperkenalkan
   sendiri. Jangan klaim selesai tanpa verifikasi.
6. **Definisi rapi:** orang baru bisa menjawab dalam lima menit lewat mana
   route memanggil service apa, service membaca repositori apa, aturan bisnisnya
   diuji di tes mana, dan linter melarang apa di file itu.

## Kontribusi dan lisensi

Dengan berkontribusi, kontribusi dilisensikan di bawah AGPL-3.0 (`LICENSE`)
beserta syarat tambahan di `ADDITIONAL-TERMS.md`. Perubahan yang menyentuh
aturan pindaian, prioritas kunjungan, atau pesan ke ibu wajib menyertakan
alasan dan tes, karena keputusan klinis tetap di tangan bidan. Status
WhatsApp di demo adalah outbox simulasi, dan data contoh seluruhnya sintetis;
klaim fitur tidak boleh melebihi keduanya.
