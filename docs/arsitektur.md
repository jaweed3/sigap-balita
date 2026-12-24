# Arsitektur SigapBalita

Sumber kebenaran untuk fondasi teknis dan batas implementasi. Diperbarui 24 Desember 2026.

## Fondasi teknis

Satu modular monolith di runtime Bun: Elysia menyajikan API `/api` dan hasil build frontend SolidJS SPA dari origin yang sama, dengan client API Eden Treaty agar kontrak client-server type-safe. Database demo memakai SQLite embedded (`bun:sqlite`) agar bisa dijalankan langsung tanpa layanan eksternal; DDL PostgreSQL cermin di `db/schema/` disiapkan untuk kebutuhan produksi yang lebih besar, bukan aktif di demo.

```
src/
  shared/            tipe dan fungsi murni bersama client dan server
  server/
    modules/         vertical slice per fitur (auth, bidan, kader, agent, children,
                     cycles, imports, messages, referrals, settings, summary,
                     users, demo, shared), tiap modul memuat routes/domain/
                     repository/service seperlunya
    ports/           kontrak murni: AgentOrchestrator, Notifier, Transcriber, RegisterExtractor
    adapters/        implementasi port, dirangkai di infrastructure dan app.ts
    infrastructure/  koneksi DB + DDL SQLite aktif, sesi, helper HTTP, header keamanan
    app.ts           composition root: pasang route plugin + serving SPA produksi
    index.ts         entry point: seed, bootstrap admin, listener, scheduler
  client/
    features/        satu folder per fitur (komponen, hook, CSS colocated)
    components/      primitive dan komposit lintas fitur
    lib/             API client, offline queue/snapshot, format, utilitas
    assets/          satu-satunya sumber maskot dan foto yang diimpor bundler
    styles/          token dan stylesheet global, manifest cascade styles.css
```

Aturan penempatan dan alias `@client/*`, `@server/*`, `@shared/*` mengikuti `docs/adr/0001-struktur-feature-modul.md`, `src/client/README.md`, dan `src/server/README.md`. DDL PostgreSQL di `db/schema/` adalah target produksi, sedangkan `src/server/infrastructure/schema/` adalah dialek SQLite yang dipakai runtime demo; keduanya bukan duplikat.

Keputusan yang dipertahankan dari fondasi konsep: inti deterministik dan LLM hanya orkestrator, guardrail di server, serta adapter untuk integrasi masa depan. Alur Posyandu, skema data, dan perilaku peran diringkas dari `docs/arsip/fondasi-posyandu.md`, `docs/arsip/feature-map.md`, dan `docs/arsip/rencana-role-kader.md`; aturan struktur kode dari `docs/panduan-pengembangan.md`.

## Alur data: register sampai hasil kunjungan

1. **Impor dan validasi.** Bidan mengunggah satu file register lebar gaya Format 2 atau tiga CSV tidy (`children`, `measurements`, `immunizations`). Setiap baris divalidasi, verdict disimpan, baris ditolak tidak masuk data. Data masuk ke snapshot periode setelah bidan mengonfirmasi impor.
2. **Pindai dan SKDN.** Scanner deterministik menghitung per anak: absen penimbangan bulan berjalan atau beruntun, berat tidak naik dibanding penimbangan sebelumnya, imunisasi tertinggal menurut catatan sumber, serta penanda status dari sumber yang wajib diverifikasi bidan. Server menghitung ringkasan SKDN (S/K/D/N) dan alasan satu kalimat per kandidat.
3. **Rencana dan approval.** Rencana kunjungan dibentuk dengan skor prioritas berbasis aturan dan usulan kader per RT, lalu dikunci pada `PENDING_MIDWIFE_APPROVAL`. Bidan menyetujui, menolak, menunda dengan alasan, atau mengedit. Kandidat rujukan diputuskan terpisah dari tugas kunjungan.
4. **Tugas kader.** Hanya tugas yang disetujui bidan yang masuk ke daftar Hari Ini kader, ter-scope `assigned_kader_id` dan `posyandu_id`. Kader membuka brief rumah tangga (alasan, riwayat penimbangan dan imunisasi dari sumber, checklist SAJI) dan mencatat hasil kunjungan. Mutasi memakai `client_mutation_id` agar retry tidak ganda; tugas jadwal ulang dapat dimulai lagi.
5. **Hasil dan penutupan siklus.** Tanda bahaya dari kader atau balasan ibu dieskalasi ke bidan hari itu juga sebagai kandidat rujukan, bukan dinilai agen. Bidan melihat evaluasi, menutup siklus, dan mengekspor hasil kunjungan (alias anak saja) untuk dicatat kembali ke sistem sumber.

Data demo sintetis dan formatnya dijelaskan di `sample-data/README.md`.

## Tool agent

Sembilan tool yang tersedia saat ini (`@server/modules/agent/domain/agentTools`):

| Tool | Kegunaan |
| --- | --- |
| `get_register_overview` | Orientasi umum isi register periode berjalan |
| `compute_skdn` | Hitung S/K/D/N dan rasio cakupan kanonis |
| `scan_missing_services` | Pindai layanan terlewat per anak beserta alasannya; ringkasan dua jalur kunjungan dan verifikasi data, plus ringkasan kapasitas kader (UNIDA-532) |
| `get_child_history` | Telusuri riwayat satu balita berdasarkan `child_alias`, termasuk status verifikasi data |
| `get_coverage_by_rt` | Periksa cakupan per RT, termasuk anak yang perlu verifikasi |
| `get_kader_workload` | Periksa beban kader per wilayah dan kapasitas mingguan |
| `draft_household_brief` | Susun brief kunjungan SAJI dari data terstruktur |
| `propose_home_visit_queue` | Usulkan antrean kunjungan tervalidasi server, menolak alias jalur verifikasi dan kandidat tanpa flag (UNIDA-529), serta menyertakan kapasitas kader, alasan urutan bahasa bidan, dan daftar tunggu (UNIDA-532) |
| `draft_reminder_message` | Susun draf pengingat kanonis tanpa PII atau diagnosis, menunggu review bidan (UNIDA-530) |

Keduanya tool aksi tetap berhenti di gerbang bidan. Endpoints `/api/tasks/:id/reminder-draft` menyediakan lihat, edit, tolak, dan setujui draf; halaman Pindaian Agen menampilkan review draf tersebut, daftar verifikasi data, rencana template yang terhubung ke jejak tool tersaring, dan indikator mode aktif (lihat `docs/konsep-dan-scope.md`).

## Antrean sadar kapasitas kader (UNIDA-532)

`buildCapacityQueue` di `src/server/modules/agent/domain/capacityQueue.ts` membagi flag jalur kunjungan kanonis menjadi `active_queue` (`ACTIVE_PENDING_MIDWIFE_APPROVAL`) dan `waitlist` (`WAITLISTED_NO_TASK`) berdasarkan kapasitas per kader dari pengaturan bidan dan penugasan per RT, dengan alasan urutan bahasa bidan tanpa PII. Perhitungan yang sama dipakai fallback deterministik, tool LLM, dan `persistScanRun`, lalu disimpan sebagai `capacity_queue` pada output run dan dikontrakkan di `/api/summary.capacity_queue` lewat tipe bersama di `@shared/types`.

Batas yang berlaku saat ini: persistensi `visit_tasks` tetap membuat seluruh flag kanonis berstatus `PENDING_MIDWIFE_APPROVAL`, bukan hanya yang muat di `active_queue`; UI membatasi tombol persetujuan bidan ke `active_queue` dan menampilkan daftar tunggu tanpa tombol setujui atau dispatch, tanpa pembukaan kapasitas dari antrean.

## Ringkasan efisiensi transparan (UNIDA-534)

`buildEfficiencySummary` di `src/server/modules/agent/domain/efficiencySummary.ts` membandingkan `capacity_queue.active_queue.length` (kunjungan terarah) dengan jumlah balita aktif terdaftar pada register yang lahir pada atau sebelum awal periode (kunjungan menyeluruh, populasi yang sama dengan `scanMissingServices`). Selisih, persentase penghematan, dan estimasi jam kader dihitung dari asumsi 30 menit per kunjungan yang dapat diatur lewat parameter `minutesPerVisit` pada domain; tidak ada kolom dataset baru. Kontrak `EfficiencySummary` di `@shared/types` menyertakan definisi menyeluruh, asumsi, dan label "Estimasi simulasi dari data sintetis, bukan dampak terukur di lapangan", disimpan di `output_summary.efficiency_summary` oleh `persistScanRun` untuk fallback maupun LLM, dan dikontrakkan di `/api/summary.efficiency_summary`. Tampilan UI bidan sudah ada dengan label simulasi persis dari kontrak; validasi lapangan belum ada.

## Guardrail, privasi, dan angka kanonis

- **Human-in-the-loop di server.** Dispatch menolak tugas yang belum disetujui bidan. Status `PENDING_MIDWIFE_APPROVAL` dan audit `agent_runs`, `tool_calls`, `audit_logs` menjadi jejak yang tidak bisa dilewati lewat UI.
- **`child_alias` tanpa data identitas ke model.** Model hanya menerima kode register `child_alias` sebagai referensi balita. Nama anak, NIK, dan nomor ibu tidak dikirim ke model; narasi disanitasi dari kode alias. Tidak ada NIK yang disimpan di MVP.
- **Angka kanonis dari server.** Flags, skor prioritas, dan SKDN yang disimpan adalah keluaran penuh tool server, bukan hasil saringan atau karangan model. Tool tak dikenal atau anak tak ditemukan dikembalikan sebagai error untuk dicoba ulang.
- **Scoping dan minimalisasi data.** Setiap query operasional dibatasi `posyandu_id`, akses kader dibatasi kepemilikan tugas, nomor WA ditampilkan ter-mask di daftar, dan ekspor CSV hanya memakai alias anak.
- **Domain murni tanpa IO.** `src/server/modules/*/domain/**` dilarang mengimpor `infrastructure`, `adapters`, `repository`, `service`, `routes`/`http`, atau client. Aturan `domain-no-io` ditegakkan di `biome.json` dan `.dependency-cruiser.json`, bukan sekadar konvensi.
- **WhatsApp outbox simulasi.** Untuk scope lomba, notifikasi dan balasan berjalan di outbox simulasi dan endpoint jembatan inbound, belum terkirim nyata. Adapter Baileys tersedia di kode sebagai opsi konfigurasi, tetapi tidak ada pengiriman WhatsApp sungguhan yang diverifikasi.

## Fallback deterministik tanpa LLM

Tanpa `LLM_API_KEY`, orkestrator deterministik menjalankan tool inti yang sama (`compute_skdn`, `scan_missing_services`, penyusunan draf kanonis, dan rencana kunjungan) dengan angka kanonis dari server. Triage dua jalur dan draf pengingat menghasilkan hasil yang sama antara fallback dan LLM. Jejak run ditandai `FALLBACK_COMPLETED` dengan mode `DETERMINISTIC_FALLBACK`, dan halaman jejak agen menampilkan satu kalimat mode. Demo tidak bergantung pada ketersediaan atau biaya satu panggilan model.

## Keamanan ringkas

Kebijakan pelaporan kerentanan, ruang lingkup, dan praktik operator ada di `SECURITY.md`. Ringkasannya: sandi di-hash argon2id, token sesi hanya disimpan sebagai hash SHA-256 di DB dengan cookie `__Host-` HttpOnly dan `Secure` di production, throttle login persisten, header keamanan dengan CSP Report-Only, batas ukuran impor dan dekompresi, serta guard CSRF di production. Detail historis audit 15 Desember 2026 ada di `docs/arsip/hardening-security-2026-12-15.md`.

Topik terkait: `docs/mode-luring-lapangan.md` (batas mode luring kader), `docs/enkripsi-snapshot-offline.md` (evaluasi enkripsi yang belum diimplementasikan), dan `docs/ops-runbook.md` (catatan operasional deployment).
