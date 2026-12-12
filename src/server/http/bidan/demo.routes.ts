import { Elysia } from "elysia";
import { requireUser } from "../../infrastructure/http";
import { resetAndSeed } from "../../services/seedService";

export const demoRoutes = new Elysia().post(
  "/demo/reset",
  async ({ headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    const r = await resetAndSeed();
    return { ok: true, ...r };
  },
);
