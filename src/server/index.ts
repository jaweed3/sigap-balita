import { createApp } from "./app";
import { countPosyandus } from "./repositories/posyandus";
import { resetAndSeed } from "./services/seedService";

if (countPosyandus() === 0) {
  await resetAndSeed();
  console.log("Database kosong — seed demo dibuat dari sample-data/.");
}

const port = Number(process.env.PORT ?? 3000);
const app = createApp();

if (import.meta.main) {
  // reusePort: false — instance kedua harus gagal EADDRINUSE secara jelas,
  // bukan diam-diam berbagi port (request lalu terpencar antar-proses).
  app.listen({ port, reusePort: false });
  console.log(`SigapBalita server di http://localhost:${port}`);
}

export type App = ReturnType<typeof createApp>;
