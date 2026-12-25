import { Elysia } from "elysia";
import { summaryRoutes } from "@server/modules/bidan/http/summary.routes";
import { childrenRoutes } from "@server/modules/bidan/http/children.routes";
import { vaccinationsRoutes } from "@server/modules/bidan/http/vaccinations.routes";
import { tasksRoutes } from "@server/modules/bidan/http/tasks.routes";
import { referralsRoutes } from "@server/modules/bidan/http/referrals.routes";
import { registerRoutes } from "@server/modules/bidan/http/register.routes";
import { whatsappRoutes } from "@server/modules/bidan/http/whatsapp.routes";
import { agentRoutes } from "@server/modules/bidan/http/agent.routes";
import { importsRoutes } from "@server/modules/bidan/http/imports.routes";
import { settingsRoutes } from "@server/modules/bidan/http/settings.routes";
import { demoRoutes } from "@server/modules/bidan/http/demo.routes";
import { managedUsersRoutes } from "@server/modules/bidan/http/users.routes";

// Satu workflow se-proses (provider WA dari env) — dipakai route kader juga,
// agar balasan masuk & pesan keluar kader lewat koneksi yang sama.
// Grup di bawah memanggil getWorkflowService() yang sama bila butuh workflow.
export const bidanRoutes = new Elysia({ prefix: "/api" })
  .use(summaryRoutes)
  .use(childrenRoutes)
  .use(vaccinationsRoutes)
  .use(tasksRoutes)
  .use(referralsRoutes)
  .use(registerRoutes)
  .use(whatsappRoutes)
  .use(agentRoutes)
  .use(importsRoutes)
  .use(settingsRoutes)
  .use(managedUsersRoutes)
  .use(demoRoutes);
