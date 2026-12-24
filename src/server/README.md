# Server (Bun + Elysia)

## Aturan import

- Pakai alias `@server/*` untuk semua import internal; `@shared/*` untuk tipe/logika murni lintas boundary.
- `modules/*/domain/**` adalah logika murni: dilarang mengimpor `infrastructure`, `repositories`, `adapters`, `services`, atau `http`.
- Server dilarang mengimpor `@client/*`.

## Struktur

| Direktori | Isi |
|---|---|
| `app.ts` | Composition root: pasang middleware, `/health`, route plugin, dan static SPA. |
| `index.ts` | Boot proses: seed demo, bootstrap admin dari env, listener, pengingat berkala. |
| `modules/` | Vertical slice per fitur (`auth`, `bidan`, `kader`, `agent`, `children`, `cycles`, `imports`, `messages`, `referrals`, `settings`, `summary`, `users`, `demo`, `shared`). Tiap modul memuat `routes`, `domain`, `repository`, `service` seperlunya. |
| `infrastructure/` | DB SQLite + `schema/` (DDL SQLite aktif), env, logger, session, cache HTTP, security header. |
| `adapters/` | Integrasi eksternal: Baileys, LLM parse, STT, WhatsApp simulasi. |
| `ports/` | Kontrak/antarmuka untuk adapter eksternal. |

**Catatan skema:** `infrastructure/schema/` adalah DDL **SQLite** yang dipakai runtime; `db/schema/` adalah DDL **PostgreSQL** target produksi. Keduanya bukan duplikat.

Lihat [`docs/adr/0001-struktur-feature-modul.md`](../../docs/adr/0001-struktur-feature-modul.md).
