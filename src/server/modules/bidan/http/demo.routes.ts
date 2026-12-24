import { Elysia } from "elysia";
import { errorResponse, requireUser } from "@server/infrastructure/http";
import { tokenFrom } from "@server/infrastructure/session";
import { resetAndSeed } from "@server/modules/demo/service/seedService";
import { isProductionEnv } from "@server/infrastructure/env";

/**
 * Reset demo: hanya dari sesi demo bidan, dan hanya menghapus workspace
 * demo (data asli tidak tersentuh — lihat resetDemoWorkspace). Di
 * production route ini juga mati (404) kecuali operator menyetel
 * ENABLE_DEMO_RESET=1 secara sadar (mis. instance demo lomba).
 */
export const demoRoutes = new Elysia().post(
  "/demo/reset",
  async ({ headers }) => {
    if (isProductionEnv() && process.env.ENABLE_DEMO_RESET !== "1") {
      return errorResponse(404, "Tidak ditemukan");
    }
    const user = requireUser(headers, "BIDAN", { demo: true });
    if (user instanceof Response) return user;
    const r = await resetAndSeed({ keepSessionToken: tokenFrom(headers) });
    return { ok: true, ...r };
  },
);
