import { createApp } from "./app";
import { countPosyandus } from "./repositories/posyandus";
import { resetAndSeed } from "./services/seedService";
import { getWorkflowService } from "./services/workflowInstance";
import { logger } from "./infrastructure/logger";

if (countPosyandus() === 0) {
  await resetAndSeed();
  logger.info("Database kosong — seed demo dibuat dari sample-data/.");
}

const port = Number(process.env.PORT ?? 3000);
const app = createApp();

if (import.meta.main) {
  // reusePort: false — instance kedua harus gagal EADDRINUSE secara jelas,
  // bukan diam-diam berbagi port (request lalu terpencar antar-proses).
  app.listen({ port, reusePort: false });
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
