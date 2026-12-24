# Client (SolidJS + Vite)

## Aturan import

- Pakai alias `@client/*` untuk kode client dan `@shared/*` untuk tipe/logika lintas boundary.
- Client **dilarang** mengimpor kode runtime dari `@server/*`. Pengecualian sementara-only: 5 `import type` lama di `lib/api/summaryTypes.ts` dan `lib/api/transport.ts` (dipantau Biome sebagai warning).

## Struktur

| Direktori | Isi |
|---|---|
| `features/` | Satu folder per fitur (`auth`, `bidan/*`, `kader/*`, `ibu-monitor`, `landing`, `panduan`, `referrals`, `vaksin`). Komponen, hook, dan stylesheet fitur colocated di sini. |
| `components/` | Primitive & komposit lintas fitur (modal, feedback, avatar, ikon, `agentMode`). |
| `lib/` | API client, offline queue/snapshot, format, utilitas. |
| `styles/` | Stylesheet global & manifest cascade `styles.css`. |
| `assets/` | Satu-satunya sumber maskot & foto yang diimpor lewat bundler. |

**Penting:** urutan `@import` di `styles.css`, `features/landing/styles/landing.css`, dan `components/agentMode/styles/agent-mode.css` adalah urutan cascade asli — jangan diurutkan ulang.

Lihat [`docs/adr/0001-struktur-feature-modul.md`](../../docs/adr/0001-struktur-feature-modul.md).
