# ADR 0001 — Struktur feature-based (client) dan vertical slice (server)

- Status: diterapkan
- Tanggal: 2026-12-24
- Stack aktual: **Bun + Elysia** (API), **SolidJS + Vite** (SPA), **SQLite** (runtime demo) dengan DDL PostgreSQL di `db/schema/` sebagai target produksi.

## Konteks

Sebelumnya `src/client/views/` mencampur page level dengan sub-folder fitur, stylesheet global tersebar di ~38 file tanpa colocation, dan `src/server/` dipisah secara horizontal (`domain/`, `services/`, `repositories/`, `http/`) sehingga satu fitur tersebar di banyak folder. Boundary tidak di-enforce: client bisa mengimpor kode server, dan domain bisa mengimpor infra tanpa terdeteksi.

Rencana restrukturisasi awal mengasumsikan React + Express serta menganggap `src/server/infrastructure/schema/` duplikat `db/schema/`. Keduanya tidak sesuai kode aktual: klien memakai SolidJS, server memakai Elysia, dan kedua folder skema adalah **dialek berbeda** (SQLite untuk runtime vs PostgreSQL untuk target produksi).

## Keputusan

1. **Client feature-based** di `src/client/features/<feature>/` (colocation komponen, hook, dan CSS per fitur). `components/` dipakai untuk primitive UI lintas fitur, `lib/` untuk utilitas, `styles/` untuk token & stylesheet global.
2. **Server vertical slice** di `src/server/modules/<module>/{routes,domain,repository,service}/`. `infrastructure/`, `adapters/`, dan `ports/` tetap menjadi lapisan lintas modul; `app.ts` adalah composition root yang merakit route plugin.
3. **Alias absolut** `@client/*`, `@server/*`, `@shared/*` (terdaftar di `tsconfig.json`; `@client` & `@shared` juga di `vite.config.ts`). Semua import antar-area memakai alias sehingga file bisa dipindah tanpa mengubah baris import.
4. **Cascade CSS dipertahankan**: `src/client/styles.css` adalah manifest `@import` dengan urutan asli yang tidak boleh diurutkan ulang; `features/landing/styles/landing.css` dan `components/agentMode/styles/agent-mode.css` mengikuti aturan yang sama.
5. **Guardrails di `bun run check`** (juga di CI `.github/workflows/check.yml`):
   - Biome `noRestrictedImports` untuk boundary client/server/domain/shared.
     Aturan domain murni memantau `src/server/modules/*/domain/**`: domain modul
     dilarang mengimpor `infrastructure`, `adapters`, `repository`, `service`,
     `routes`/`http`, atau `@client/*` lewat alias maupun path relatif.
   - `dependency-cruiser` (`.dependency-cruiser.json`) untuk aturan boundary +
     `no-circular`, termasuk `domain-no-io` dari
     `^src/server/modules/[^/]+/domain` ke lapisan IO dan lapisan non-domain
     dalam modul mana pun.
   - `knip` (`knip.json`) untuk file mati & dependency tak terpakai.
6. **Tests tetap terpusat di `tests/`** dengan `tests/helpers/` untuk scenario builder. Banyak dokumen arsip merujuk path `tests/<nama>.test.ts`; memindahkannya akan memalsukan catatan historis tanpa manfaat teknis yang sepadan.

## Konsekuensi

- Positif: satu fitur bisa dibaca dari satu direktori; perubahan path tidak lagi memicu rewrite import relatif; pelanggaran boundary dan circular import gagal di CI.
- Trade-off: `bun run check` bertambah dua pemeriksaan statis (~2 detik). Import `type` dari client ke server masih ada di `lib/api/summaryTypes.ts` dan `lib/api/transport.ts` (diberi `warn`, bukan `error`) sampai DTO shared diekstraksi ke `src/shared/`.
