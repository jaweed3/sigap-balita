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
  app.listen(port);
  console.log(`SigapBalita server di http://localhost:${port}`);
}

export type App = ReturnType<typeof createApp>;
