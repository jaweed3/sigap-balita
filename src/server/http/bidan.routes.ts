import { Elysia } from "elysia";
import { summaryRoutes } from "./bidan/summary.routes";
import { childrenRoutes } from "./bidan/children.routes";
import { vaccinationsRoutes } from "./bidan/vaccinations.routes";
import { tasksRoutes } from "./bidan/tasks.routes";
import { referralsRoutes } from "./bidan/referrals.routes";
import { registerRoutes } from "./bidan/register.routes";
import { whatsappRoutes } from "./bidan/whatsapp.routes";
import { agentRoutes } from "./bidan/agent.routes";
import { importsRoutes } from "./bidan/imports.routes";
import { settingsRoutes } from "./bidan/settings.routes";
import { demoRoutes } from "./bidan/demo.routes";
import { managedUsersRoutes } from "./bidan/users.routes";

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
