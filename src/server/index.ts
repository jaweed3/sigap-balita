import { createApp } from "./app";
import { countPosyandus } from "./repositories/posyandus";
import { resetAndSeed } from "./services/seedService";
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
