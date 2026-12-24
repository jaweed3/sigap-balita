import { Elysia } from "elysia";
import { requireUser } from "@server/infrastructure/http";
import { tokenFrom } from "@server/infrastructure/session";
import { resetAndSeed } from "@server/modules/demo/service/seedService";

/**
 * Reset demo: hanya dari sesi demo bidan, dan hanya menghapus workspace
 * demo (data asli tidak tersentuh — lihat resetDemoWorkspace). Di
 * production route ini juga mati (404) kecuali operator menyetel
 * ENABLE_DEMO_RESET=1 secara sadar (mis. instance demo lomba).
 */
export const demoRoutes = new Elysia().post(
  "/demo/reset",
  async ({ headers, set }) => {
    if (
      process.env.NODE_ENV === "production" &&
      process.env.ENABLE_DEMO_RESET !== "1"
    ) {
      set.status = 404;
      return { error: "Tidak ditemukan" };
    }
    const user = requireUser(headers, "BIDAN", { demo: true });
    if (user instanceof Response) return user;
    const r = await resetAndSeed({ keepSessionToken: tokenFrom(headers) });
    return { ok: true, ...r };
  },
);
