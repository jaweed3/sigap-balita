import { createApp } from "@server/app";
import { countPosyandus } from "@server/modules/shared/repository/posyandus";
import { ensureDemoSeeded } from "@server/modules/demo/service/seedService";
import { bootstrapRealAdminFromEnv } from "@server/modules/demo/service/bootstrapAdmin";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { logger } from "@server/infrastructure/logger";
import { isDemoEnabled } from "@server/infrastructure/env";
import { purgeExpiredSessions } from "@server/infrastructure/session";
import {
  getBaileysNotifier,
  whatsappProviderFromEnv,
} from "@server/adapters/baileysWhatsApp";

// Boot pertama: workspace demo (bila mode demo hidup) dan posyandu asli
// dari env INITIAL_ADMIN_* — dua-duanya tidak saling menimpa. Tanpa env
// admin, server tetap menyala dalam mode demo saja (untuk lomba).
if (isDemoEnabled() && (await ensureDemoSeeded())) {
  logger.info("Workspace demo dibuat dari sample-data/.");
}
try {
  await bootstrapRealAdminFromEnv();
} catch (e) {
  // Invariant: env admin tidak valid = server menolak start. Berjalan
  // demo-only diam-diam menyembunyikan kesalahan konfigurasi operator.
  logger.error(
    `[bootstrap] Gagal membuat posyandu asli dari env: ${e instanceof Error ? e.message : String(e)}`,
  );
  process.exit(1);
}
if (countPosyandus() === 0) {
  logger.warn(
    "Belum ada posyandu sama sekali — mode demo mati dan INITIAL_ADMIN_* kosong. Jalankan: bun run create-admin",
  );
}

if (!process.env.NODE_ENV?.trim()) {
  logger.warn(
    "NODE_ENV tidak diset — dianggap production (fail-closed, UNIDA-512). " +
      "Untuk pengembangan lokal pakai `bun run dev` (NODE_ENV=development).",
  );
}
const port = Number(process.env.PORT ?? 3000);
const app = createApp();

if (import.meta.main) {
  // reusePort: false — instance kedua harus gagal EADDRINUSE secara jelas,
  // bukan diam-diam berbagi port (request lalu terpencar antar-proses).
  app.listen({
    port,
    reusePort: false,
    // Cap transport absolut (UNIDA-509): body chunked tanpa
    // Content-Length pun tidak bisa melewati batas impor terbesar.
    maxRequestBodySize: 21 * 1024 * 1024,
  });
  logger.info(`SigapBalita server di http://localhost:${port}`);
  // Pengingat pra-hari-H: cek aturan jadwal tiap 6 jam (idempoten per
  // anak+tanggal+offset, jadi aman dijalankan berulang).
  const runPreReminders = () => {
    void getWorkflowService()
      .sendDuePreReminders()
      .then((n) => {
        if (n > 0) logger.info(`[pre-reminder] ${n} pesan pengingat terkirim`);
      })
      .catch((e) => logger.warn({ err: e }, "[pre-reminder] gagal jalan"));
  };
  runPreReminders();
  setInterval(runPreReminders, 6 * 60 * 60 * 1000).unref();
  // WhatsApp Baileys (UNIDA-497): auto-connect saat boot bila kredensial
  // pairing tersimpan, lalu flush outbox berkala. Tanpa creds tidak ada
  // QR yang muncul sendiri — pairing tetap keputusan bidan di UI.
  if (whatsappProviderFromEnv() === "baileys") {
    const notifier = getBaileysNotifier();
    void notifier
      .connectIfCreds()
      .then((st) => logger.info(`[baileys] boot: status ${st.status}`))
      .catch((e) => logger.warn({ err: e }, "[baileys] auto-connect gagal"));
    setInterval(
      () => {
        void notifier
          .flushOutbox()
          .catch((e) =>
            logger.warn({ err: e }, "[baileys] flush outbox gagal"),
          );
      },
      5 * 60 * 1000,
    ).unref();
  }
  // Purge sesi kedaluwarsa/idle terjadwal — tidak hanya saat ada login.
  purgeExpiredSessions();
  setInterval(purgeExpiredSessions, 60 * 60 * 1000).unref();
  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    // app.stop() bisa menggantung pada koneksi yang tertunda; beri batas keras
    // supaya `podman stop` selesai tanpa SIGKILL.
    setTimeout(() => process.exit(1), 3000).unref();
    app
      .stop()
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

export type App = ReturnType<typeof createApp>;
