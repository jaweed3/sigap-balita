# Arsitektur SigapBalita

Sumber kebenaran untuk fondasi teknis dan batas implementasi. Diperbarui 24 Desember 2026.

## Fondasi teknis

Satu modular monolith di runtime Bun: Elysia menyajikan API `/api` dan hasil build frontend SolidJS SPA dari origin yang sama, dengan client API Eden Treaty agar kontrak client-server type-safe. Database demo memakai SQLite embedded (`bun:sqlite`) agar bisa dijalankan langsung tanpa layanan eksternal; DDL PostgreSQL cermin di `db/schema/` disiapkan untuk kebutuhan produksi yang lebih besar, bukan aktif di demo.

```
src/
  shared/            tipe dan fungsi murni bersama client dan server
  server/
    domain/          aturan murni yang diuji unit: pindai layanan terlewat, SKDN, agentTools
    repositories/    satu-satunya tempat SQL bisnis, ter-scope posyandu_id
    services/        orkestrasi impor, workflow, agen, ringkasan, seed
    ports/           kontrak murni: AgentOrchestrator, Notifier, Transcriber, RegisterExtractor
    adapters/        implementasi port, dirangkai di services/workflowInstance.ts
    http/            route Elysia per peran dengan validasi input dan requireUser
    infrastructure/  koneksi DB, sesi, helper HTTP, header keamanan
    app.ts           komposisi aplikasi + serving SPA produksi
    index.ts         entry point
  client/
    views/           halaman per peran (bidan, kader) dan komponen bersama
    lib/             helper format dan antrean offline
    api.ts           client Eden Treaty
```

Keputusan yang dipertahankan dari fondasi konsep: inti deterministik dan LLM hanya orkestrator, guardrail di server, serta adapter untuk integrasi masa depan. Pola agen back-office dengan gerbang persetujuan manusia diambil dari `docs/arsip/fondasi.md` (dokumen apotek lama; domainnya tidak dipakai). Alur Posyandu, skema data, dan perilaku peran diringkas dari `docs/arsip/fondasi-posyandu.md`, `docs/arsip/feature-map.md`, dan `docs/arsip/rencana-role-kader.md`; aturan struktur kode dari `docs/panduan-pengembangan.md`.

## Alur data: register sampai hasil kunjungan

1. **Impor dan validasi.** Bidan mengunggah satu file register lebar gaya Format 2 atau tiga CSV tidy (`children`, `measurements`, `immunizations`). Setiap baris divalidasi, verdict disimpan, baris ditolak tidak masuk data. Data masuk ke snapshot periode setelah bidan mengonfirmasi impor.
2. **Pindai dan SKDN.** Scanner deterministik menghitung per anak: absen penimbangan bulan berjalan atau beruntun, berat tidak naik dibanding penimbangan sebelumnya, imunisasi tertinggal menurut catatan sumber, serta penanda status dari sumber yang wajib diverifikasi bidan. Server menghitung ringkasan SKDN (S/K/D/N) dan alasan satu kalimat per kandidat.
3. **Rencana dan approval.** Rencana kunjungan dibentuk dengan skor prioritas berbasis aturan dan usulan kader per RT, lalu dikunci pada `PENDING_MIDWIFE_APPROVAL`. Bidan menyetujui, menolak, menunda dengan alasan, atau mengedit. Kandidat rujukan diputuskan terpisah dari tugas kunjungan.
4. **Tugas kader.** Hanya tugas yang disetujui bidan yang masuk ke daftar Hari Ini kader, ter-scope `assigned_kader_id` dan `posyandu_id`. Kader membuka brief rumah tangga (alasan, riwayat penimbangan dan imunisasi dari sumber, checklist SAJI) dan mencatat hasil kunjungan. Mutasi memakai `client_mutation_id` agar retry tidak ganda; tugas jadwal ulang dapat dimulai lagi.
5. **Hasil dan penutupan siklus.** Tanda bahaya dari kader atau balasan ibu dieskalasi ke bidan hari itu juga sebagai kandidat rujukan, bukan dinilai agen. Bidan melihat evaluasi, menutup siklus, dan mengekspor hasil kunjungan (alias anak saja) untuk dicatat kembali ke sistem sumber.

Data demo sintetis dan formatnya dijelaskan di `sample-data/README.md`.

## Tool agent

Tujuh tool read-only yang tersedia saat ini (`src/server/domain/agentTools.ts`):

| Tool | Kegunaan |
| --- | --- |
| `get_register_overview` | Orientasi umum isi register periode berjalan |
| `compute_skdn` | Hitung S/K/D/N dan rasio cakupan kanonis |
| `scan_missing_services` | Pindai layanan terlewat per anak beserta alasannya |
| `get_child_history` | Telusuri riwayat satu balita berdasarkan `child_alias` |
| `get_coverage_by_rt` | Periksa cakupan per RT |
| `get_kader_workload` | Periksa beban kader per wilayah |
| `draft_household_brief` | Susun brief kunjungan SAJI dari data terstruktur |

Tool aksi `propose_home_visit_queue` dan `draft_reminder_message` masih dalam scope lock P0 yang sedang dikerjakan, belum jadi di kode saat ini (lihat `docs/konsep-dan-scope.md`).

## Guardrail, privasi, dan angka kanonis

- **Human-in-the-loop di server.** Dispatch menolak tugas yang belum disetujui bidan. Status `PENDING_MIDWIFE_APPROVAL` dan audit `agent_runs`, `tool_calls`, `audit_logs` menjadi jejak yang tidak bisa dilewati lewat UI.
- **`child_alias` tanpa data identitas ke model.** Model hanya menerima kode register `child_alias` sebagai referensi balita. Nama anak, NIK, dan nomor ibu tidak dikirim ke model; narasi disanitasi dari kode alias. Tidak ada NIK yang disimpan di MVP.
- **Angka kanonis dari server.** Flags, skor prioritas, dan SKDN yang disimpan adalah keluaran penuh tool server, bukan hasil saringan atau karangan model. Tool tak dikenal atau anak tak ditemukan dikembalikan sebagai error untuk dicoba ulang.
- **Scoping dan minimalisasi data.** Setiap query operasional dibatasi `posyandu_id`, akses kader dibatasi kepemilikan tugas, nomor WA ditampilkan ter-mask di daftar, dan ekspor CSV hanya memakai alias anak.
- **WhatsApp outbox simulasi.** Untuk scope lomba, notifikasi dan balasan berjalan di outbox simulasi dan endpoint jembatan inbound, belum terkirim nyata. Adapter Baileys tersedia di kode sebagai opsi konfigurasi, tetapi tidak ada pengiriman WhatsApp sungguhan yang diverifikasi.

## Fallback deterministik tanpa LLM

Tanpa `LLM_API_KEY`, orkestrator deterministik menjalankan tool inti yang sama (`compute_skdn`, `scan_missing_services`, dan penyusunan rencana) dengan angka kanonis dari server. Jejak run ditandai `FALLBACK_COMPLETED` dengan mode `DETERMINISTIC_FALLBACK`. Demo tidak bergantung pada ketersediaan atau biaya satu panggilan model. Indikator mode LLM di UI masuk rencana P0 yang sedang dikerjakan.

## Keamanan ringkas

Kebijakan pelaporan kerentanan, ruang lingkup, dan praktik operator ada di `SECURITY.md`. Ringkasannya: sandi di-hash argon2id, token sesi hanya disimpan sebagai hash SHA-256 di DB dengan cookie `__Host-` HttpOnly dan `Secure` di production, throttle login persisten, header keamanan dengan CSP Report-Only, batas ukuran impor dan dekompresi, serta guard CSRF di production. Detail historis audit 15 Desember 2026 ada di `docs/arsip/hardening-security-2026-12-15.md`.

Topik terkait: `docs/mode-luring-lapangan.md` (batas mode luring kader), `docs/enkripsi-snapshot-offline.md` (evaluasi enkripsi yang belum diimplementasikan), dan `docs/ops-runbook.md` (catatan operasional deployment).
