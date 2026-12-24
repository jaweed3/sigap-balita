# Laporan Hardening Security — SigapBalita (pra-produksi publik)

- **Tanggal:** 15 Desember 2026
- **Basis kode:** `main` @ `a795bb3` ("ci: tambah smoke build & run container ke workflow check"), working tree bersih saat audit.
- **Status:** eksplorasi + bukti runtime. **Fase 0 selesai dikerjakan** (15 Des 2026, keputusan pemilik proyek tercatat di bagian akhir): demo/reset mati di production, password seed per-akun + paksa-ganti, token sesi ter-hash SHA-256 + cookie `__Host-`, bind container loopback. Verifikasi: `bun run check` hijau (**230 pass**, +5 test baru `tests/securityHardening.test.ts`), probe HTTP production terbalik hasilnya (login `__Host-sid … Secure`, cookie rusak → 401, demo/reset → 404, token DB = hash), migrasi DB lama terverifikasi (sesi lama sengaja di-invalidate → login ulang sekali). **Fase 1 selesai juga** (15 Des 2026): idle timeout 48 jam + sliding touch ter-throttle, cap 5 sesi aktif per pengguna (tertua tergusur), purge terjadwal tiap jam, rotasi token saat ganti sandi (token lama dicabut, cookie baru diterbitkan) — terverifikasi skenario production + migrasi `last_seen_at` DB lama (backfill dari `created_at`), `bun run check` tetap hijau 230 pass. **Fase 2 selesai juga** (15 Des 2026) **beserta sebagian Fase 3 yang ditarik ke depan**: dummy-verify argon2 menutup enumerasi timing (terukur: user asli 60–67 ms vs hantu 59–60 ms), throttle persisten di DB per-(identifier+IP) + IP global, throttle ganti sandi (429 sesudah 5 salah) + blocklist, audit LOGIN_*/PASSWORD_*/LOGOUT, security header menyeluruh dengan **CSP Report-Only** (keputusan pemilik proyek; naik ke enforce setelah satu siklus bersih), guard CSRF Origin/Fetch-Metadata khusus production, error handler 500 generik (validasi/parse tetap default), dan batas panjang body auth. Terverifikasi: `bun run check` hijau (**233 pass**, termasuk agent-1 yang menambah test demo-accounts) + smoke agent-browser atas server production-mode (login asli jalan, header terlihat dari fetch browser). **Fase 4 selesai juga** (15 Des 2026): batas file impor 10 MB di skema route (`t.File maxSize`, terverifikasi HTTP 422) + guard service 413; cap dekompresi XLSX per entri 25 MB/total 50 MB, maks 64 entri, 100rb baris, 16.384 kolom — zip-bomb fixture terbukti ditolak sebagai error pengguna; entitas XML di luar rentang Unicode tidak lagi melempar RangeError; CSV anti-formula-injection di kedua jalur ekspor (siklus & baris-ditolak); `maxLength` menyeluruh di field teks bebas tersisa. File impor contoh tetap lolos HTTP 200 (1.220 baris diterima). Terverifikasi `bun run check` hijau (**238 pass**). Fase 5–6 belum dikerjakan.
- **Konteks:** aplikasi sedang disiapkan naik ke produksi publik (`https://sigap.wedjaw.my.id` via Cloudflare Tunnel → container Podman di PC Putih, lihat `README.md` §Deployment). Data yang dilindungi: data kesehatan balita, nama ibu, nomor WA ibu (`children.mother_phone`), catatan kunjungan — data pribadi sensitif kategori anak.
- **Metode:**
  1. Knowledge graph codebase-memory (project `Users-wedjaw-project-sigap-balita`, 3.569 node / 10.983 edge, di-index sesi ini) + baca source langsung untuk semua klaim material (`check_index_coverage` bersih untuk 11 file kunci).
  2. Probe runtime di DB temp terisolasi dengan `NODE_ENV=production` + `WHATSAPP_PROVIDER=simulated` (script di luar repo, tidak menyentuh data asli): login/cookie, timing login, cookie rusak, traversal statis lewat `app.handle` **dan** HTTP mentah, CSRF-header, role-matrix kader, demo/reset, token di DB.
  3. Baseline test yang sudah ada: `bun test` → **225 pass / 0 fail** (42 file), `bun run typecheck` → **hijau**. Fondasi test-nya sehat; masalah di bawah adalah celah yang memang belum diuji, bukan regresi.

## Verdict singkat

Fondasinya lebih baik dari rata-rata aplikasi demo: password argon2id, cookie `HttpOnly`, lockout login, scoping per-posyandu & per-kader yang konsisten, SQL terparameterisasi, dan 225 test hijau. **Tapi belum layak dibuka ke publik apa adanya.** Ada 4 hal kelas *stop-ship* (P0):

1. **Endpoint `POST /api/demo/reset` hidup di production dan menghapus seluruh data** — terverifikasi 200 sebagai bidan di mode production, dan sesi lama bahkan tidak ikut mati.
2. **Satu password seed yang sama untuk bidan + kader1 + kader2** — kader yang terkompromi = bidan terkompromi (eskalasi privilege instan), password plaintext ditulis ke log, dan tidak ada paksa-ganti-sandi pertama.
3. **Token sesi disimpan plaintext di DB** — bocor file `app.db` (backup, volume, salinan) = sesi semua pengguna aktif bisa dibajak tanpa memecahkan password.
4. **Tidak ada satu pun security header** (CSP, `X-Content-Type-Options`, anti-frame, `Referrer-Policy`, HSTS) di respons origin — terverifikasi `null` di semua endpoint yang diprobe.

Di bawah itu ada daftar P1/P2 yang murah dikerjakan dan tidak perlu bongkar arsitektur. Rencana bertahap + rencana test ada di §5–§6.

---

## 1. Peta codebase (yang relevan untuk security)

| Aspek | Isi |
|---|---|
| Stack | Bun + Elysia 1.4 (`src/server`), SolidJS SPA (`src/client`), SQLite (`bun:sqlite`), Treaty/Eden untuk client API. Satu proses penulis, satu container (`Containerfile`, `compose.yaml`). |
| Entry server | `src/server/index.ts` → `createApp()` di `src/server/app.ts` (API + sajian statis `dist/client` di origin yang sama). |
| Auth | `POST /api/auth/login` → sesi DB → cookie `sid`. Route: `src/server/http/auth.routes.ts`; logika: `src/server/services/authService.ts`; sesi: `src/server/infrastructure/session.ts`; guard: `requireUser()` di `src/server/infrastructure/http.ts`. |
| Model sesi | Tabel `sessions(token, user_id, created_at, expires_at)` (`src/server/infrastructure/schema/00-workspace.sql`), TTL 7 hari, token = `crypto.randomUUID()`. |
| Password | `Bun.password` — terverifikasi di DB: `$argon2id$v=19$m=65536,t=2,p=1$…` (melebihi minimum OWASP untuk argon2id). |
| Otorisasi | Dua lapis: `requireUser(headers, role)` di route (401/403) + scoping `posyandu_id` milik aktor di service/repository. Kader juga dicek kepemilikan tugas (`assigned_kader_id === actor.id`). |
| Permukaan lain | Impor file CSV/XLSX (bidan), ekspor CSV, WA Baileys (opsional) + outbox, LLM/STT eksternal (opsional, opt-in env), service worker + snapshot offline kader di `localStorage`, audit log workflow (`audit_logs`, append-only di level aplikasi). |
| Deploy publik | Cloudflare Tunnel `sigap.wedjaw.my.id` → `http://localhost:3000` di PC Putih; container `restart: always`, `read_only: true`, user non-root `bun`, volume `sigap-data:/data`. |

Alur sesi saat ini:

```
login → Bun.password.verify (argon2id) → createSession(): token UUID plaintext INSERT sessions
     → Set-Cookie: sid=<uuid>; HttpOnly; Path=/; SameSite=Lax; Secure(hanya NODE_ENV=production)
request → tokenFrom(Cookie) → SELECT sessions WHERE token=? → cek expires_at → findUserById (is_active=1)
logout → DELETE sesi + cookie di-clear (tanpa Secure/SameSite — lihat F-06)
ganti sandi → verify sandi lama → hash baru → destroyOtherSessions (sesi peminta tetap hidup)
```

---

## 2. Yang sudah baik (terverifikasi, jangan sampai rusak saat hardening)

- **Hashing password benar:** argon2id `m=65536, t=2, p=1` terverifikasi dari DB; pesan error login generik ("Username atau kata sandi salah") untuk user salah maupun password salah.
- **Cookie sesi dasar benar:** `HttpOnly` + `SameSite=Lax` selalu; `Secure` menyala di production; tidak ada atribut `Domain` (cookie host-only secara default).
- **Sesi di DB, bukan in-memory:** tahan multi-proses/reusePort; logout dan ganti-sandi benar-benar memutus sesi di server (`destroyOtherSessions` — sesi lain mati, sesi peminta hidup; teruji di `tests/helpers/authScenario.ts`).
- **Lockout login ada:** 5 gagal / 10 menit → 429 + `Retry-After` (teruji).
- **Role & tenant scoping konsisten:** probe ulang role-matrix kader ke endpoint bidan (`/api/summary`, `/api/evaluation`, `/api/settings`, `/api/whatsapp/status`, `/api/imports/latest`, `/api/audit-trail`, `POST /api/agent/run`, `POST /api/demo/reset`) → semua **403**. Temuan lama UJI-04 sudah tertutup. Scoping `posyandu_id` dari sesi aktor (bukan dari input client) di service workflow, dan kader tidak bisa menyentuh tugas kader lain.
- **SQL terparameterisasi:** query dinamis hanya dari daftar kolom allowlist di kode (`childUpdates.ts`, `kaderTasks.ts`); tidak ada interpolasi input pengguna ke SQL yang ditemukan.
- **Client tidak punya sink XSS:** tidak ada `innerHTML`/`document.write`/`eval` di `src/client`; SolidJS meng-escape teks secara default. Token sesi tidak pernah masuk `localStorage` (hanya cookie HttpOnly).
- **Cache API ber-auth aman:** `cachedJson` memakai `Cache-Control: private, max-age=0, must-revalidate` + `Vary: Cookie` + ETag ter-scope per-user — cache bersama/CDN tidak bisa menelan respons ber-cookie.
- **Service worker tidak men-cache API** (hanya shell statis); snapshot offline kader ter-key per-user dan dibersihkan saat logout/ganti akun (`clearAllSnapshots` di `App.tsx`).
- **Container posture bagus:** `read_only`, user `bun`, `tmpfs /tmp`, healthcheck, provider WA default `simulated` (tidak ada WA sungguhan tanpa opt-in eksplisit).
- **Secret tidak ada di git:** `.env`/`data/*.db`/`data/baileys-auth/` ter-gitignore dan tidak pernah ter-track (`git log --all -- .env data/app.db` kosong). `.env.example` hanya placeholder.
- **Traversal statis TIDAK tembus:** 11 varian path (`/assets/../../package.json`, `%2e%2e%2f`, `..%2f`, `%252e…`, backslash, `.env.example`) via `app.handle` dan HTTP mentah (`--path-as-is` setara): hasilnya 404 atau fallback SPA (200 HTML shell), tidak ada isi file di luar `dist/client` yang bocor. Bun menormalisasi dot-segment dan path ter-encode tetap literal. Pola `join("dist/client", path)` tanpa cek containment tetap rapuh secara prinsip (F-12), tapi bukan lubang aktif hari ini.

---

## 3. Temuan

Rating: **P0** = stop-ship untuk publik · **P1** = perbaiki sebelum / segera sesudah go-live · **P2** = hardening defense-in-depth.

### P0

#### F-01 — `POST /api/demo/reset` menghapus semua data dan tetap aktif di production
- **Bukti:** `src/server/http/bidan/demo.routes.ts` mendaftarkan reset tanpa gate environment apa pun (selain role BIDAN). Probe: sebagai bidan di `NODE_ENV=production` → **200**. Menghapus posyandu, users, children, tasks, outcomes, audit (`resetTables()` di `seedService.ts:18-47`).
- **Diperparah:** `resetTables()` sengaja **tidak** menghapus tabel `sessions` (komentar di kode: sesi yang sedang login tetap berlaku supaya demo tidak terlempar ke login). Probe: sesi lama sesudah reset → tetap **200**. Artinya satu sesi bidan (atau hasil hijack/CSRF/XSS apa pun) bisa memusnahkan basis data produksi kapan saja, dan sesi-sesi lama tetap hidup sesudahnya.
- **Perbaikan:** jangan daftarkan route di production (gate `NODE_ENV !== "production"` saat `createApp` merakit route, atau env `ENABLE_DEMO_RESET=1` eksplisit non-production). Reset juga harus menghapus `sessions`.

#### F-02 — Satu password seed untuk semua akun, termasuk bidan; plaintext di log; tanpa paksa ganti
- **Bukti:** `seedService.ts:83-126` — satu nilai `resolveSeedPassword()` di-hash untuk bidan dan dipakai ulang untuk kader1+kader2 (di DB probe: kader1/kader2 hash-nya identik persis). `demoPassword.ts`: env `DEMO_PASSWORD` dipakai apa adanya **tanpa validasi panjang/kompleksitas**; tanpa env di production → generate acak (bagus), tetapi **satu nilai yang sama untuk ketiga akun** dan ditulis plaintext sekali ke log container (`seedService.ts:88-90`) — log Podman bisa tersimpan lama dan terbaca siapa pun yang punya akses host/`podman logs`.
- **Dampak:** kredensial kader mana pun yang bocor/tertebak = password bidan (privilege escalation penuh: settings, impor, WA connect/disconnect, demo/reset). Tidak ada flag "wajib ganti sandi pertama", jadi password hasil generate/env bisa hidup selamanya. `DEMO_PASSWORD` lemah dari operator (mis. `ci-smoke` di smoke CI, 8 karakter) diterima mentah di production.
- **Perbaikan:** password per-akun berbeda (env per akun atau generate terpisah per akun), validasi panjang minimum di production, kolom `must_change_password` yang memblokir mutasi sampai diganti (kecuali `me`/`change-password`/`logout`), dan noise log dikurangi (atau tetap sekali tetapi dengan checklist runbook "login → ganti → rotasi log").

#### F-03 — Token sesi plaintext di DB
- **Bukti:** `session.ts:18-27` — `INSERT INTO sessions (token, …)` menyimpan UUID cookie apa adanya; PK tabel adalah token itu sendiri (`00-workspace.sql:30-35`). Probe: token di DB **identik** dengan `sid` di cookie.
- **Dampak:** siapa pun yang membaca file `app.db` (backup volume, salinan untuk troubleshooting, akses host PC Putih) mendapatkan sesi hidup semua pengguna tanpa perlu password. DB ini juga berisi data kesehatan anak — satu kebocoran file = dua kebocoran sekaligus, dan sesi tidak bisa dicabut kecuali satu-satu manual.
- **Perbaikan:** simpan hanya `SHA-256(token)` (atau HMAC) di DB, lookup dengan hash; token baru dari `crypto.randomBytes(32)`; migrasi `token_hash` + invalidate sesi lama saat deploy pertama (re-login massal sekali, momennya diatur bersama deploy).

#### F-04 — Tidak ada security header sama sekali
- **Bukti:** probe `content-security-policy`, `x-content-type-options`, `x-frame-options`, `referrer-policy`, `strict-transport-security`, `permissions-policy` → `null` di login, `/`, `/health`, `/api/auth/me` 401. `app.ts` hanya menyetel `content-type` + `cache-control`. (Sudah pernah dicatat sebagai UJI-21 di `docs/uji-pengguna/perbaikan.md:311-314` — belum dikerjakan.)
- **Dampak:** tanpa CSP, satu XSS kelak langsung bebas; tanpa `frame-ancestors`/`X-Frame-Options`, origin bisa di-iframe situs lain (clickjacking — relevan karena aksi destruktif seperti demo/reset & dispatch hanya butuh klik); tanpa `nosniff`, browser lama bisa menebak tipe konten aset statis; tanpa HSTS, kunjungan pertama HTTP bisa downgrade (mitigasi sebagian oleh tunnel).
- **Perbaikan:** middleware header di level app (lihat rencana §5.3 untuk nilai CSP yang disesuaikan dengan Google Fonts + inline `style` di `index.html`).

### P1

#### F-05 — User enumeration via timing login (54 ms vs 0 ms)
- **Bukti:** `authService.ts:87-90` — user tidak ada → `Bun.password.verify` dilewati. Probe: password salah untuk user yang ada **53–54 ms**, untuk user hantu **0 ms**. Pesan error-nya sudah generik, tapi timing-nya membocorkan keberadaan akun (berguna untuk spray/lockout terarah terhadap `bidan`).
- **Perbaikan:** user tidak ada tetap diverifikasi terhadap satu hash argon2id dummy yang valid formatnya (precompute satu konstanta), hasil dibuang.

#### F-06 — Cookie sesi: atribut belum lengkap & tidak konsisten
- **Bukti (probe login production):** `sid=…; HttpOnly; Path=/; SameSite=Lax; Secure` — kurang `Max-Age`/`Expires`, padahal sesi server berumur 7 hari; cookie-nya sendiri adalah *session cookie* yang mati saat browser ditutup, tidak sinkron dengan TTL server. Cookie logout (`auth.routes.ts:51`): `sid=; HttpOnly; Path=/; Max-Age=0` — **tanpa** `Secure`/`SameSite`, tidak mencerminkan atribut cookie aslinya. Tidak ada prefix `__Host-`.
- **Perbaikan:** satu fungsi pembuat cookie untuk set & clear (atribut identik), `Max-Age=604800` menyamai TTL, pertimbangkan `__Host-sid` di production (wajib `Secure` + `Path=/` + tanpa `Domain` — di dev HTTP perlu nama polos sebagai pengecualian).

#### F-07 — Cookie rusak → HTTP 500 "URI error" (tanpa login)
- **Bukti:** `session.ts:67` `decodeURIComponent(m[1])` melempar `URIError` untuk `Cookie: sid=%E0%A4%A`. Probe via `app.handle` dan HTTP mentah: **500**, body `"URI error"`. Siapa pun tanpa kredensial bisa memicu 500 di semua route ber-`requireUser`; pesan error mentah juga bocor ke client.
- **Perbaikan:** jangan decode sama sekali (token kita karakter aman), atau `try/catch → null`; sekalian tambah error handler global 500 generik (F-15).

#### F-08 — Throttle login hanya per-username, di memori, tidak terbatas ukurannya
- **Bukti:** `authService.ts:35` — `Map` in-memory per proses: (a) restart mereset counter (disadari di komentar kode, tapi tetap celah di deploy yang sering restart); (b) kunci hanya per-username — spray ke banyak username tidak terhambat laju per-IP/global; (c) key tidak pernah dibersihkan kecuali username yang sama mencoba lagi → attacker bisa menumbuhkan Map tanpa batas dengan username acak; (d) sisi lain koin: 5 gagal dari mana pun mengunci akun asli 10 menit (lockout-DoS terhadap bidan).
- **Perbaikan:** pindahkan percobaan ke tabel DB (single-writer SQLite sudah jadi alasan arsitektur), kunci per-(username+IP) plus ambang global per-IP yang lebih longgar; di belakang Cloudflare Tunnel IP client adalah `CF-Connecting-IP` (header ini hanya boleh dipercaya karena origin hanya bisa dicapai lewat tunnel — lihat catatan bind `127.0.0.1` di §5.1).

#### F-09 — Ganti kata sandi tanpa throttle (dan password baru minimum 8 karakter saja)
- **Bukti:** `changePassword()` (`authService.ts:109-143`) tidak memakai counter percobaan sama sekali. Probe: 9× sandi-saat-ini salah berturut-turut → semua 401, tidak ada 429. Sesi yang terlanjur terbajak bisa menebak sandi saat ini secara online (argon2 memperlambat, tapi tidak ada rem). Panjang minimum 8 karakter tanpa blocklist (mis. `demo1234` sendiri lolos sebagai sandi baru).
- **Perbaikan:** throttle per-user untuk kegagalan verifikasi sandi saat ini (pola sama seperti login), pertahankan minimum 8 karakter (**keputusan pemilik proyek, 15 Des 2026** — bukan 12) + tolak blocklist pendek berisi sandi umum, `demo1234`-family, & sama dengan username, audit event (F-10).

#### F-10 — Event auth tidak diaudit
- **Bukti:** tidak ada `audit()` di `authService.ts`/`auth.routes.ts`, tidak ada action `LOGIN_*`/`LOGOUT`/`PASSWORD_CHANGED` di server. `audit_logs` hanya mencatat event workflow. Kegagalan login beruntun, login sukses dari IP baru, ganti sandi — tidak ada jejaknya di Jejak Agen/audit-trail.
- **Perbaikan:** catat login sukses/gagal/terkunci, logout, ganti sandi (`actor_id` bila ada, IP dari header tunnel, tanpa password/token); username percobaan disimpan terpotong/hash bila user tidak ada agar tidak menimbun sampah spray.

#### F-11 — CSRF hanya tertolong secara insidental, tidak ada cek Origin
- **Bukti:** tidak ada pembacaan header `Origin`/`Sec-Fetch-Site` di server. Probe POST cross-origin `text/plain` ke change-password → 422 (parser JSON Elysia menolak), dan cookie `SameSite=Lax` memblokir cookie pada POST lintas-situs di browser modern — jadi praktiknya hari ini tertahan. Tapi pertahanannya numpang pada tiga insiden (SameSite, content-type JSON, tidak adanya CORS), bukan desain eksplisit. Catatan konteks: `sigap.wedjaw.my.id` berbagi registrable domain dengan situs lain di apex `wedjaw.my.id` (`README.md:143`) — aplikasi lain di subdomain saudara bersifat *same-site* terhadap kita, jadi skenario "subdomain jahat/terkompromi" tidak bisa disingkirkan hanya dengan SameSite.
- **Perbaikan:** guard murah untuk semua mutasi `/api/*`: bila header `Origin` ada dan host-nya ≠ `Host` → 403; bila `Sec-Fetch-Site: cross-site` pada mutasi → 403. Client non-browser (Bruno/test) tidak mengirim Origin → tetap jalan. Tidak perlu token CSRF penuh untuk SPA same-origin ber-JSON.

### P2

#### F-12 — `join("dist/client", path)` untuk aset statis tanpa cek containment
- **Status:** tidak tereksploitasi hari ini (bukti negatif §2), tetapi pola `src/server/app.ts:43-53` dan `:77-93` membaca file dari path URL tanpa verifikasi hasil resolve masih berada di dalam `dist/client`. Bila perilaku normalisasi framework berubah, ini langsung jadi path traversal. Perbaikan 5 baris: resolve + prefix-check, di luar root → 404.

#### F-13 — Tidak ada batas ukuran upload / body / dekompresi XLSX (zip-bomb)
- **Bukti:** route impor memakai `t.File()` tanpa `maxSize` (`imports.routes.ts:48-51`); parser XLSX `inflateRawSync(data)` tanpa `maxOutputLength`, tanpa batas jumlah entri/ukuran XML (`spreadsheet.ts:78-93`); body login/register memakai `t.String()` tanpa `maxLength` (probe: password 200 KB diterima & diverifikasi, 58 ms — bukan DoS besar sendirian, tapi username raksasa menempel di Map lockout F-08). Semua butuh sesi BIDAN (F-02/F-01 relevan), tetapi file impor berasal dari register puskesmas — file tidak tepercaya adalah vektor realistis ke laptop bidan/server posyandu.
- **Perbaikan:** `maxSize` per file (usulan awal 10 MB), `inflateRawSync(…, { maxOutputLength })` per entri + total, batas baris/sel; `maxLength` wajar pada username/password/notes/question (agent/ask sudah 300). Juga `decodeXmlEntities` (`spreadsheet.ts:95-119`) memanggil `String.fromCodePoint` tanpa guard rentang — entitas `&#x110000;` melempar `RangeError` → 500; tangkap menjadi error pengguna yang rapi.

#### F-14 — CSV formula injection pada ekspor
- **Bukti:** `csvEscape` (`domain/cycleExport.ts:66-69`) hanya RFC4180; `exportRejectedRowsCsv` memakai `Papa.unparse` payload impor mentah (`exportCsv.ts:66`). Sel yang diawali `=`, `+`, `-`, `@` (mis. dari `referral_reason`/notes kader atau baris impor) akan dieksekusi sebagai formula saat bidan membuka CSV di Excel/Sheets.
- **Perbaikan:** satu helper sel-aman bersama (prefix `'` untuk sel berawalan karakter formula/`\t`/`\r`) dipakai kedua jalur ekspor.

#### F-15 — Error tak tertangani bocor sebagai pesan mentah & tanpa logging konsisten
- **Bukti:** selain F-07, tidak ada `onError` global di `createApp()`; error non-domain jatuh ke handler default Elysia (500 + teks error mentah, mis. `"URI error"`). `handle()`/`handleAsync()` hanya menerjemahkan `DomainError`.
- **Perbaikan:** `onError` global: log terstruktur di server (pino, `err` + path + status), respons client selalu generik; pertahankan 400 validasi yang sekarang sudah generik.

#### F-16 — Residual data perangkat & supply chain (catatan terima-risiko / ops)
- Snapshot offline kader di `localStorage` berisi ringkasan tugas+brief anak, plaintext, umur baca 7 hari — sudah ter-key per-user dan dibersihkan saat logout (§2), tetapi antrean offline kader lama (isi notes kunjungan) tidak ikut dibersihkan saat logout; di perangkat dipakai bergantian ini data-at-rest yang tertinggal. Keputusan produk: terima (ketahanan offline adalah fitur) atau purge per-user saat logout — perlu keputusan eksplisit.
- Payload ke LLM eksternal (bila `LLM_API_KEY` diset) berpotensi membawa nama anak dari tool `get_child_history` — perlu audit isi payload saat hardening Fase 5; mode default deterministik (tanpa key) adalah pilihan aman saat ini.
- CI (`check.yml`) tidak punya langkah `bun audit`/scan dependency; base image `oven/bun:1-slim` memakai tag floating. Pin digest + audit berkala = pekerjaan deploy (koordinasi agent-1), bukan kode aplikasi.
- Username case-sensitive di pencarian (`BIDAN` → 401, probe) sementara kunci throttle di-lowercase — inkonsistensi kecil, dampaknya usability + lockout bisa dipicu varian huruf. Samakan normalisasi (trim+lowercase) di login.

---

## 4. Yang sudah dicoba dan hasilnya aman

| Dugaan | Cara uji | Hasil |
|---|---|---|
| Path traversal baca file luar `dist/client` | 11 varian path via `app.handle` + HTTP mentah di server asli (production) | **Tidak bocor.** 404 / fallback SPA. Sisa risiko pola kode → F-12 |
| Kader membaca/mengubah data bidan | Probe matrix 8 endpoint sebagai kader1 | Semua **403** (UJI-04 lama sudah tertutup) |
| SQL injection via login/parameter | Baca kode + parameter binding di semua repository | Terparameterisasi; SQL dinamis hanya allowlist kolom |
| CSRF cross-origin dari browser | Probe `Origin: evil` + `text/plain`; telaah SameSite/preflight | Tertahan hari ini (422 + Lax), tapi insidental → F-11 |
| Token sesi di `localStorage`/JS | Grep client + telaah transport | Tidak ada; cookie HttpOnly saja |
| Secret ter-commit | `git log --all`, `git ls-files`, `.gitignore` | Bersih |
| Password lemah hashing-nya | Baca `password_hash` di DB probe | argon2id `m=65536,t=2,p=1` — kuat |

---

## 5. Rencana hardening

Prinsip urutan: **stop-ship dulu (Fase 0), sesi & auth berikutnya (Fase 1–2), header/CSRF (Fase 3), input & DoS (Fase 4), data/ops (Fase 5).** Semua fase berakhir di gerbang yang sama: `bun run check` hijau + probe §3 diulang dan berbalik hasil.

### Fase 0 — Stop-ship (sebelum publik, bisa < 1 hari)

1. **Matikan demo/reset di production** (F-01): route hanya terdaftar bila `NODE_ENV !== "production"`; `resetTables()` ikut menghapus `sessions`. Acceptance: probe bidan production → **404**; test non-production tetap bisa reset.
2. **Password seed per-akun + paksa ganti** (F-02): generate terpisah per akun (atau env per akun `BIDAN_PASSWORD`/`KADER1_PASSWORD`/`KADER2_PASSWORD`); production menolak password env < 8 karakter atau masuk blocklist (keputusan: minimum sandi 8 karakter untuk semua role; password generate tetap acak panjang); kolom `must_change_password` khusus akun password hasil-generate — sesi dari akun ber-flag hanya boleh `GET /me`, `POST /change-password`, `POST /logout`; UI diarahkan ke form ganti sandi.
3. **Token sesi di-hash di DB + cookie diperbaiki** (F-03, F-06, F-07): `token_hash = SHA-256(token)`; token baru `randomBytes(32)` base64url; satu builder cookie untuk set/clear dengan `Max-Age` = TTL; `tokenFrom` tanpa `decodeURIComponent`. Deploy pertama meng-invalidate semua sesi lama (sekali re-login massal — wajar saat go-live).
4. **Bind container hanya ke loopback** (koordinasi deploy): `127.0.0.1:3000:3000` di `compose.yaml` karena satu-satunya pintu publik adalah tunnel ke `localhost:3000`. Menutup akses LAN langsung yang melewati Cloudflare (dan membuat `CF-Connecting-IP` dapat dipercaya untuk F-08).

### Fase 1 — Sesi yang rapi (umur & lifecycle)

5. Umur sesi eksplisit: absolute 7 hari (**dipertahankan, keputusan final**) **dan** idle timeout **48 jam (keputusan final)**, diperpanjang saat aktivitas — tulis DB ter-throttle per menit. Batas sesi aktif per user (usulan 5, tertua digusur). Index `(user_id, expires_at)`; purge terjadwal tidak lagi hanya saat login.
6. Rotasi token saat ganti sandi: sesi peminta menerima token baru (cookie di-set ulang), token lama dicabut — sesi yang dicuri tidak ikut diperpanjang oleh korban yang mengganti sandi.

### Fase 2 — Auth: enumerasi, throttle, audit

7. Dummy-verify untuk user tidak ada (F-05) — timing login user-hantu ≈ user-asli-salah-sandi.
8. Throttle persisten di DB per-(username+IP) + ambang per-IP global; pembersihan berkala (F-08). IP: `CF-Connecting-IP` bila ada, fallback `x-forwarded-for` pertama hanya bila header CF tidak ada (origin sudah loopback-only setelah Fase 0.4).
9. Throttle kegagalan sandi-saat-ini di change-password (F-09) + minimum **8 karakter (keputusan final)** + blocklist kecil (umum, sama dengan username, `demo1234`-family); normalisasi username trim+lowercase di login & seed. Sandi hasil-generate dan sandi dari env production tetap jauh lebih panjang dari minimum ini.
10. Audit auth (F-10): `LOGIN_OK/LOGIN_FAIL/LOGIN_LOCKED/LOGOUT/PASSWORD_CHANGED/SESSIONS_REVOKED` ke `audit_logs` (payload tanpa secret; IP + UA terpotong).

### Fase 3 — Header & CSRF

11. Security header untuk **semua** respons (API, statis, error) — dipasang sebagai mapResponse yang menghormati kerja compression yang sudah ada:
    - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (hanya `NODE_ENV=production`)
    - `X-Content-Type-Options: nosniff`
    - `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'`
    - `Referrer-Policy: strict-origin-when-cross-origin`
    - `Permissions-Policy: camera=(), microphone=(), geolocation=()` (terverifikasi tidak ada pemakaian `getUserMedia`/geo di client)
    - CSP (disesuaikan isi app saat ini): `default-src 'self'`, `script-src 'self'`, `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` (inline `<style>` + atribut style Solid), `font-src https://fonts.gstatic.com`, `img-src 'self' data:` (QR Baileys), `media-src 'self' blob:`, `connect-src 'self'`, `worker-src 'self'`, `form-action 'self'`, `base-uri 'none'`, `object-src 'none'`, `upgrade-insecure-requests` (production). Rilis sebagai Report-Only satu siklus bila ingin aman, lalu enforce sesudah smoke browser.
12. Guard Origin/Fetch-Metadata untuk mutasi `/api/*` (F-11).

### Fase 4 — Input, upload, error

13. Batas ukuran: `t.File({ maxSize })` impor (usulan 10 MB/file), `maxOutputLength` + batas entri/total dekompresi XLSX, batas baris; `maxLength` pada body auth (username ≤64, password ≤256) dan notes; guard rentang `String.fromCodePoint` → error pengguna berbahasa Indonesia, bukan 500 (F-13).
14. Error handler global generik + log server (F-15); helper sel CSV anti-formula di semua ekspor (F-14).

### Fase 5 — Data at-rest, privasi, ops

15. Audit payload LLM: pastikan yang keluar ke provider eksternal hanya alias/kode agregat, bukan nama anak/nomor ibu; bila tidak bisa, produksi tetap deterministik (tanpa `LLM_API_KEY`) seperti sekarang. Dokumentasikan retensi `app.db` + antrean offline; enkripsi disk/backup volume adalah syarat runbook deploy (koordinasi agent-1), bukan kode.
16. Antrean offline saat logout (F-16): **dipertahankan (keputusan final 15 Des 2026)** — antrean kader tidak dibersihkan saat logout demi ketahanan sinyal; mitigasi yang tetap wajib: filter per-`user_id` saat flush (sudah ada di `loadQueueFor`) dan snapshot yang tetap dibersihkan. Catat konsekuensi perangkat bersama di `docs/mode-luring-lapangan.md` sebagai risiko yang diterima secara sadar.
17. CI: tambah `bun audit` (atau setara) non-blocking dulu; pin digest base image di Containerfile.

### Fase 6 — Roadmap pasca-lomba: login Google (OAuth 2.0/OIDC)

Pemilik proyek mempertimbangkan login Google ke depan. **Tidak dibangun sekarang** (penggunaan saat ini demo lomba, belum ada real user), tetapi hardening Fase 0–2 sengaja tidak boleh mengunci jalan ini:

- **Interface (UI):** di layar login, form username/password tetap ada; ditambah pemisah "atau" dan tombol putih **"Masuk dengan Google"** (logo G). Klik → redirect ke Google → kembali ke callback aplikasi. Sesudah itu frontend **tidak berubah**: `App.tsx` sudah mengadopsi sesi dari cookie via `GET /api/auth/me`, jadi tombol Google hanya perlu memicu redirect dan menangani `?error=` bila gagal.
- **Backend:** `GET /api/auth/google/login` (302 ke `accounts.google.com` dengan `state` + PKCE disimpan di cookie pendek bertanda tangan) → `GET /api/auth/google/callback` (tukar `code`, verifikasi `id_token`: signature, `aud`, `exp`, `nonce`) → **jalur sesi yang sama** (`createSession` + cookie yang sama). Tidak ada token sesi versi-OAuth yang terpisah.
- **Data:** tabel `external_identities(provider, subject, user_id)` dibuat saat fitur ini dibangun — bukan kolom tempelan di `users`. Role **tidak pernah** otomatis dari Google: akun Google baru masuk tanpa role sampai bidan menautkan/membuatkan akun; penautan ke akun lama hanya bila email terverifikasi cocok **dan** dikonfirmasi pengguna yang sudah login (cegah takeover via email serupa).
- **Interaksi dengan keputusan sekarang:** `must_change_password` hanya berlaku akun password (akun OAuth-only tidak punya sandi); kebijakan minimum 8 karakter hanya untuk login sandi; login Google yang gagal dicatat audit yang sama (`LOGIN_FAIL` provider=google).
- **Catatan konteks posyandu:** kepemilikan akun Google kader/bidan per orang perlu edukasi tersendiri (akun bersama = sesi bersama); ini alasan fitur ini roadmap, bukan Fase 0.

---

## 6. Rencana pengujian (tester)

Mengikuti pola yang sudah ada di repo: unit test murni + skenario subprocess DB-temp (`tests/helpers/*Scenario.ts`, pola `authScenario.ts`/`readPathScenario.ts`). Target: gerbang `bun run check` tetap satu-satunya pintu, ditambah probe keamanan yang bisa diulang.

### Test baru yang ditambahkan bersama perbaikan

**Unit (`tests/securityHardening.test.ts` atau sejenis):**
1. `tokenFrom` dengan `sid=%E0%A4%A` → `null`, tidak throw; cookie valid tetap terbaca.
2. `sessionCookie` production memuat `HttpOnly`, `SameSite=Lax`, `Secure`, `Max-Age=604800` (dan `__Host-` bila diputuskan); cookie clear pada logout atributnya identik.
3. `createSession` menyimpan hash: isi kolom DB ≠ token cookie; lookup dengan token asli berhasil, token utak-atik → 401; sesi kedaluwarsa → 401 + terhapus.
4. `csvCellSafe`: sel `=2+2`, `+cmd`, `-2`, `@sum`, diawali tab → terprefix; sel biasa tidak berubah.
5. `resolveSeedPassword(s)`: production tanpa env → tiga password unik berbeda; env pendek di production → ditolak/di-fallback sesuai keputusan; non-production tetap `demo1234` untuk CI/test.

**Skenario integrasi (subprocess, pola authScenario):**
6. Login user hantu vs user asli: status & body identik; (timing dicek manual via probe, bukan assert CI yang flaky).
7. Lockout per-(username+IP): 5 gagal dari IP sama → 429; username sama dari IP lain tidak ikut terkunci pada ambang pertama; counter selamat dari "restart" baca-tulis DB yang sama.
8. Change-password: 5× sandi saat ini salah → 429; sandi baru <8 / sama dengan lama / masuk blocklist → 400; sukses → token sesi lama mati, token baru (dari `Set-Cookie` respons) hidup.
9. `must_change_password`: akun hasil generate production tidak bisa `POST /api/agent/run` (mis. 403 khusus) sebelum ganti sandi; sesudah ganti → bisa.
10. Demo/reset: di production → 404; di non-production → 200 dan sesi lama ikut mati.
11. Security header ada di `/` (200), `/health`, `/api/auth/me` (401), login (200), dan aset statis; CSP memuat `default-src 'self'` dan `frame-ancestors 'none'`.
12. CSRF guard: mutasi dengan `Origin` beda host → 403; tanpa Origin (gaya Bruno/test) → diproses normal; `Sec-Fetch-Site: cross-site` pada mutasi → 403.
13. Impor: file > batas → 4xx rapi; XLSX zip-bomb fixture (entri sangat kompresibel > cap) → error pengguna, bukan OOM/500; entitas XML di luar rentang Unicode → error pengguna.
14. Audit: login sukses/gagal, change-password, logout tercatat di `audit_logs` dengan `actor_id`/IP dan **tanpa** password/token di payload.
15. Role-matrix sweep: tabel semua route × {anon → 401, kader → 403 di route bidan, bidan → bukan 401/403} — memperluas probe manual §4 menjadi regresi permanen.

### DoD tiap fase

- `bun run check` hijau penuh (lint + format + typecheck + casing + build + **225 test lama + test baru**).
- Probe di laporan ini dijalankan ulang: cookie production, cookie rusak → 401, traversal, demo/reset production → 404, token di DB ≠ cookie, header terisi.
- Smoke browser (agent-browser): login → ganti sandi paksa → dashboard → mode luring kader, dengan CSP enforce tidak memblokir font/audio/SW/QR.
- Smoke container CI tetap hijau (password smoke disesuaikan Fase 0.2).

---

## 7. Gerbang go-live publik (checklist koordinasi dengan deploy agent-1)

- [ ] Fase 0 selesai & terverifikasi di container hasil build CI (bukan hanya `bun dev`).
- [ ] `curl -I https://sigap.wedjaw.my.id/` menunjukkan header Fase 3 di depan tunnel; cookie login berflag `Secure/HttpOnly/SameSite` dari devtools.
- [ ] Password awal production per-akun sudah diganti oleh operator (`must_change_password` bersih), log seed lama dirotasi/dihapus.
- [ ] Port 3000 hanya loopback di host; `cloudflared` tetap satu-satunya pintu masuk.
- [ ] Backup `app.db` pertama terenkripsi & teruji restore; prosedur cabut sesi massal = kosongkan tabel `sessions` didokumentasikan.
- [ ] `WHATSAPP_PROVIDER=simulated` tetap default sampai pairing Baileys sungguhan siap; `LLM_API_KEY` kosong sampai audit payload Fase 5 selesai.

## Keputusan pemilik proyek (15 Desember 2026)

1. **Umur sesi — DIPUTUSKAN:** absolute 7 hari dipertahankan + idle timeout 48 jam (Fase 1).
2. **Panjang minimum password — DIPUTUSKAN:** 8 karakter untuk semua role (bukan 12). Kompensasi: blocklist sandi umum + password generate production tetap acak panjang per akun.
3. **CSP enforce vs Report-Only — DIPUTUSKAN: Report-Only dulu (Fase 3)**, kemudian naik ke enforce setelah bersih. Penjelasannya: CSP adalah daftar izin browser ("halaman ini hanya boleh memuat script/style/font/gambar dari sumber ini"). *Report-Only* = browser mencatat pelanggaran tapi tidak memblokir apa pun (mode latihan/coba-coba, nol proteksi). *Enforce* = yang dilarang langsung diblokir (proteksi nyata, risiko: aturan terlalu ketat bisa memblokir font/audio/QR aplikasi sendiri). Rekomendasi: Report-Only satu siklus deploy untuk melihat laporan → perbaiki aturan → enforce.
4. **Antrean offline kader — DIPUTUSKAN:** dipertahankan saat logout (tidak dibersihkan), demi ketahanan sinyal; filter per-user saat flush tetap wajib.
5. **Demo/reset — DIPUTUSKAN:** konteks saat ini masih fokus **demo untuk lomba, belum ada real user / real production**. Konsekuensinya: di build production, demo/reset **dimatikan secara default** (Fase 0.1 tetap jalan); instance demo lomba berjalan sebagai mode non-production terpisah (atau env `ENABLE_DEMO_RESET=1` eksplisit). Karena belum ada real user, prioritas produk bergeser: OAuth Google (Fase 6) roadmap pasca-lomba, dan password demo yang diketahui publik hanya boleh hidup di instance demo — tidak pernah di build production.

*(Catatan tanggal di atas adalah tanggal percakapan keputusan — 15 Des 2026 — disesuaikan dengan tanggal laporan.)*

...[truncated 11063 chars]