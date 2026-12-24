# Aturan Kode SigapBalita

> Kenapa dokumen ini ada: kode AI itu murah, kode yang bisa dipelihara itu mahal.
> Fondasinya bukan model baru — tapi **aturan yang jelas + linter yang menegakkannya +
> anti-pattern yang ditolak di review**. Dokumen ini titik awalnya (baseline terukur
> di §5), bukan daftar aspirasi.

Hierarki aturan: `AGENTS.md` (standar engineering proyek) → dokumen ini (aturan
khusus repo ini) → `biome.json` + `tsconfig.json` (penegak otomatis). Bila bertabrakan,
yang di atas menang; bila kode melanggar ketiganya, linter/tsc yang benar.

---

## 1. Arsitektur yang wajib dipertahankan

```
src/shared/     tipe & fungsi murni bersama client+server (tanpa dependensi runtime)
src/server/
  domain/       logika murni yang bisa diuji unit (scanner, growth, referral, phone…)
  repositories/ satu-satunya tempat SQL bisnis (infrastructure hanya DB/sesi)
  services/     orkestrasi workflow + summary; memanggil repo & domain
                (workflowInstance.ts = composition root, satu-satunya pemanggil factory adapter)
  ports/        kontrak murni saja: Notifier, AgentOrchestrator, Transcriber, RegisterExtractor
  adapters/     implementasi port (WA/Baileys, LLM parse, STT, simulasi) — tidak mendefinisikan port
  http/         route Elysia per peran — validasi input, requireUser, delegasi service
  infrastructure/ koneksi DB, sesi, helper HTTP
src/client/
  views/        per peran (bidan/, kader/, landing/) — container tipis + halaman
  components/   komponen presentasi bersama
  lib/          helper client (format, audio, antrian offline)
```

Aturan turunannya:

- **SQL hanya di `repositories/`**. Route/service tidak menulis query; service tidak
  tahu nama tabel.
- **Arah dependensi port/adapter**: service hanya mengimpor `ports/` (+ `shared/`,
  `domain/`); tidak pernah folder `adapters/` konkret. Adapter hanya dirangkai di
  composition root (`services/workflowInstance.ts`). Port didefinisikan di `ports/`,
  bukan di dalam file implementasi adapter. Tipe spesifik-adapter (mis. status
  koneksi Baileys) boleh tinggal bersama adapter-nya.
- **Penilaian dihitung backend/domain**, frontend hanya me-render
  (pola yang sudah ada: `assessMeasurements`, `attentionReasons`, `enrichReferral`).
  View tidak menghitung skor, status gizi, atau transisi status sendiri.
- **Guardrail di server, bukan di prompt/UI**: kepemilikan tugas, transisi status,
  dan syarat role dicek di service/route. UI menyembunyikan tombol bukan pengaman.
- **Fitur baru mengikuti pola peran yang ada**: halaman di `views/<peran>/`,
  data di `use<Peran>Data`, selector murni yang bisa ditest
  (pola `bidan/` dan `kader/`), DTO bersama di `shared/types.ts`.
- **Satu-satunya penulis `visit_outcomes`/status tugas adalah workflow kader**
  dari jalur yang sah — lihat guard di `WorkflowService`.

## 2. Anti-pattern yang dilarang (dan cara ketahuan)

| # | Anti-pattern | Penegak | Catatan repo ini |
| --- | --- | --- | --- |
| 1 | `any` / `as any` terbaru, terutama di batas API/DTO | Biome `noExplicitAny` (warn→ratchet) | Baseline masih besar (§5) — **tidak ada `any` baru di file yang disentuh**; DTO baru wajib tipe di `shared/` |
| 2 | SQL bisnis di luar `repositories/` | Review | Pengecualian yang sah hanya `infrastructure/` (koneksi DB & sesi) dan `seedService` demo. Route/service tidak menulis query domain |
| 3 | Logika bisnis di view/component | Review + struktur folder | View = render + state UI; hitungan masuk `domain/` atau selector murni |
| 4 | File raksasa / “god view” / “god service” | Review | Pedoman: view > ~350 baris atau service > ~400 baris wajib dipecah per tanggung jawab (bukti pola: `BidanView`/`KaderView` sekarang container tipis). Kandidat pecah berikutnya: `workflowService.ts` (515 baris: register WA) — `parentReplyService.ts` sudah dipecah (310 baris inti + `registerFlow.ts` 190 baris) |
| 5 | `console.log` di kode aplikasi | Biome `noConsole` (warn) | Boleh hanya di adapter infra (Baileys/server info boot) — sudah di-override per folder. Jalur domain harus lewat audit/telemetri, bukan console |
| 6 | Catch kosong / menelan error | Review | `catch {}` tanpa komentar alasan dilarang; yang sudah ada semuanya beralasan eksplisit (mis. socket sudah mati). Error tak terduga naik, jangan dibungkus diam-diam |
| 7 | Balasan sukses palsu / error generik | Review | Mutasi gagal harus tampil sebagai pesan spesifik (pola `DomainError` + `errorResponse`), tidak “berhasil” padahal antre |
| 8 | Duplikasi util/logic yang sudah ada | Review | Cari dulu di `shared/`, `domain/`, `lib/` sebelum menulis baru (mis. `taskContextLine`, `paginate`, `normalizePhone` tidak ditulis ulang) |
| 9 | Stringly-typed status/kode berserakan | Review | Status tugas, outcome, kode flag memakai konstanta/tipe bersama (`OutcomeCode`, grup status di `shared/kaderSummary.ts`), bukan literal liar baru tanpa definisi |
| 10 | Komentar yang mengulang kode / “slop comments” | Review | Komentar hanya untuk keputusan non-obvious dan domain (aturan posyandu, guardrail). Nama fungsi yang sudah jelas tidak perlu diulang |
| 11 | TODO tanpa konteks | Review | `TODO:` wajib menyebut alasan + arah; jumlahnya saat ini 0 — pertahankan |
| 12 | Data sensitif (nomor WA/NIK/nama) di log, URL, atau payload tak perlu | Review | Nomor WA di-mask di tampilan (`62•••1234`), audit hanya 4 digit terakhir; model LLM hanya menerima `child_alias` (pola guardrail agen yang ada) |
| 13 | Fitur tanpa tes untuk logika murni baru | `bun test` di `check` | Fungsi domain/selector/summary baru wajib tes unit seperti `tests/kaderSummary.test.ts` |
| 14 | Mengubah file yang sedang dikerjakan orang lain tanpa koordinasi | — | Working tree bersama: perubahan sekecil apa pun di file panas diumumkan dulu |
| 15 | Komentar yang menjustifikasi/menarasi patch, bukan invariant | Review (§2.1) | Komentar harus menyatakan aturan yang ditegakkan kode di bawahnya. Dilarang: narasi langkah (“lalu kita…”, “berikutnya…”), pembelaan jalan pintas (“fallback saja agar tidak macet”, `/* abaikan */`), dan esai arsitektur di atas file raksasa. Bila komentarnya perlu menjelaskan kenapa kode tidak dilakukan dengan benar, perbaiki kodenya — ekstrak fungsi/state machine — jangan tulis pembelaannya |

### 2.1 Uji komentar (wajib lulus sebelum review)

Setiap komentar baru harus menjawab **ya** untuk ketiganya:

1. **Invariant**: apakah ia menyebut aturan domain/keamanan yang *ditegakkan* kode
   di bawahnya (bukan menceritakan urutan langkah)? Contoh baik yang sudah ada:
   “Invariant: pendaftaran `submitted` menunggu bidan — pesan susulan tidak membuka
   klarifikasi ulang”, guardrail agen (“model hanya menerima `child_alias`”).
2. **Alternatif yang ditolak**: bisakah pembaca paham kenapa cara lain salah?
   Komentar tanpa penolakan alternatif biasanya hanya mengulang kode.
3. **Kode sebagai bukti**: bila komentar dihapus, apakah perilaku tetap jelas dari
   nama fungsi/struktur? Bila tidak — masalahnya di struktur (nama, ekstraksi,
   state machine), bukan di kurangnya komentar. Perbaiki strukturnya.

Contoh anti-pattern yang sudah pernah ada di repo ini dan sudah dibereskan:
payload draf register yang sama ditulis di 4 cabang dengan komentar naratif di
tiap cabang (kini satu builder payload di domain + alur register sebagai satu
fungsi `handleRegisterFlow`); `catch { /* abaikan */ }` (kini di-log atau
beralasan invariant); fallback outbox yang dilaporkan “terkirim” (kini
`delivered: false, queued: true`). Pola ini akan selalu muncul lagi dalam bentuk
baru — tugas reviewer adalah menolaknya di PR, bukan di audit berikutnya.

## 3. Perintah yang menjadi gerbang

```bash
bun run lint       # Biome: 0 error wajib; warning = utang terukur (§5), bukan untuk ditambah
bun run typecheck  # tsc strict + noUnusedLocals/Parameters, tests/ ikut diperiksa
bun run check:casing # guard tabrakan nama file beda kapitalisasi (.ts/.tsx sebidang)
bun run build:web  # build frontend sungguhan — typecheck saja tidak menangkap gagal bundling
bun test           # unit test domain/selector/service murni
bun run check      # semuanya sekaligus (lint+format+typecheck+casing+build+test) — jalankan sebelum minta review
bun run format       # Prettier seluruh repo (src/tests/scripts/api-collection/config)
```

Formatter repo adalah **Prettier** (`.prettierrc.json`: printWidth 80, 2 spasi,
LF, semikolon, double quote, trailing comma) — sengaja sama dengan
conform.nvim + Prettier default di Neovim editor, supaya format-on-save di
editor dan `bun run format` menghasilkan output identik. Biome di repo ini
**linter saja** (`formatter.enabled: false` di `biome.json`) agar tidak ada
dua formatter yang bertarung. `bun run check` menjalankan `format:check`,
jadi drift format gagal di gerbang.

## 4. Gaya yang disepakati

- Dua spasi, LF, semikolon selalu, double quote, trailing comma — ditegakkan
  Prettier (`.prettierrc.json`) + `.editorconfig`.
- Nama: variabel/fungsi menjelaskan intent (`startVisit`, `outcomeRequiresNotes`),
  bukan singkatan misterius; file mengikuti peran/domain (`KaderTaskDetail.tsx`,
  `kaderSummary.ts`).
- Fungsi satu tanggung jawab, kecil, tanpa parameter berlebihan — standar penuhnya
  di `AGENTS.md` §2.
- Import terurut mengikuti file sekelilingnya (Biome assist dapat menyerap ini
  bertahap saat file disentuh).

## 5. Baseline terukur (diukur ulang 14 Des 2026)

Angka lama di tabel ini sudah tidak cocok dengan HEAD saat audit
14 Des 2026 (total warning tercatat 356, aktual saat itu 596 dan kini
607 sesudah pekerjaan paralel) — tabel di bawah adalah hasil
pengukuran ulang pada tanggal tersebut, bukan target baru.
Baseline baru = angka ini; ratchet di §6 tetap berlaku dari titik ini.

| Metrik | Jumlah | Target |
| --- | --- | --- |
| Biome **error** | **0** | Tetap 0 — gerbang merge |
| Biome warning total | 607 (+16 info) | Turun bertahap; tidak boleh naik dari perubahan baru |
| — `noExplicitAny` | 435 | Utang terbesar: turunkan per file yang disentuh (DTO bertipe), target < 100 sebelum `warn`→`error` |
| — `noConsole` | 9 | Sisa di luar override adapter — bersihkan per sentuhan |
| — a11y | 94 | SVG ikon tanpa `title`/`aria-label`, klik tanpa keyboard — perbaiki set ikon dalam satu PR khusus |
| — `useTemplate` (10), `noCommaOperator` (7), `noNonNullAssertion` (50), dll | 67 untuk ketiganya | Safe-fix `bun run lint:fix` per file tersentuh |
| `any` (grep kasar `src/`) | 416 baris | Indikator kasar pendamping |
| LOC `src/` (ts/tsx/css) | 46.397 (server 18.233 + client 27.177 + shared 987) | — |
| File > 300 baris | 7 (`scripts/check-file-lines.py`: 497 file diperiksa; useKaderData/App.tsx/useKaderActions/KaderView/dashboard.css/kader.css/agent.css dari pekerjaan paralel) | Pecah saat disentuh berikutnya (lihat anti-pattern #4) |
| `tsconfig` | strict + `noUnused*` + `tests/` | Sudah aktif; jangan dilonggarkan |

Rule yang **error** sejak awal: `noUndeclaredVariables`, `noDoubleEquals`, `noVar`
(+ semua preset recommended di luar a11y yang sengaja `warn` sebagai baseline).

## 6. Ratchet — urutan beres-beres berikutnya

1. **Sentuh = bereskan file itu.** Setiap PR: `bun run format` bersih,
   tanpa `any` baru, tanpa warning baru di file yang disentuh.
2. **Fix batch anti-pattern murah**: `bun run lint:fix` per folder (safe fixes),
   satu folder per PR agar diff bisa direview mata manusia.
3. **Ikon & a11y**: beri `aria-label`/`title` terpusat di `svgProps`, naikkan `a11y`
   dari `warn` ke `error` setelahnya.
4. **Turunkan `any` per batas**: mulai dari `repositories/cycles.ts` dan
   view bidan/kader (`IbuMonitorView`, `useKaderData`) dengan DTO di `shared/`;
   setelah < 100, naikkan `noExplicitAny` ke `error` untuk folder yang sudah bersih
   (Biome `overrides`), sisanya menyusul.
5. **Pecah god-files**: `parentReplyService.ts` selesai dipecah (`registerFlow.ts`);
   berikutnya `workflowService.ts` → pisahkan register-WA. Tanpa mengubah perilaku (tes existing jadi pagar).
6. **CSS**: ikut Prettier sejak format global pertama (printWidth 80);
   perubahan CSS murni-formatting tidak dilakukan terpisah dari pekerjaan file itu.
7. **CI**: saat repo punya CI, `bun run check` adalah satu-satunya gerbang —
   jangan tambah gerbang kedua yang tumpang tindih.

## 7. Definisi “rapi” untuk repo ini

Kode dianggap rapi bila orang baru bisa menjawab dalam 5 menit: route ini memanggil
service apa, service ini membaca repo apa, aturan bisnisnya diuji di tes mana, dan
linter melarang apa di file ini. Bila jawabannya “cari sendiri di file 500 baris”,
berarti belum rapi — pecah.
