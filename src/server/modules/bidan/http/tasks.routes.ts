import { Elysia, t } from "elysia";
import { requireUser } from "@server/infrastructure/http";
import { getCycleExportCsv } from "@server/modules/cycles/service/cycleExportService";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { handle, handleAsync } from "@server/modules/bidan/http/handle";

const workflow = getWorkflowService();

export const tasksRoutes = new Elysia()
  .post(
    "/tasks/:id/approve",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() =>
        body.action === "APPROVE"
          ? (workflow.approveTask(user, params.id), { ok: true })
          : (workflow.postponeTask(user, params.id, body.reason ?? ""),
            { ok: true }),
      );
    },
    {
      body: t.Object({
        action: t.Union([t.Literal("APPROVE"), t.Literal("POSTPONE")]),
        reason: t.Optional(t.String()),
      }),
    },
  )
  .post(
    "/tasks/:id/approve-dispatch",
    async ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handleAsync(async () => ({
        ok: true,
        ...(await workflow.approveAndDispatch(
          user,
          params.id,
          body.assigned_kader_id,
        )),
      }));
    },
    {
      body: t.Object({ assigned_kader_id: t.Optional(t.String()) }),
    },
  )
  .post(
    "/tasks/:id/followup",
    async ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handleAsync(async () => ({
        ok: true,
        ...(await workflow.sendFollowUp(user, params.id, body.message)),
      }));
    },
    { body: t.Object({ message: t.String({ maxLength: 2000 }) }) },
  )
  .post("/cycles/:id/dispatch", async ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handleAsync(async () => ({
      ok: true,
      ...(await workflow.dispatchCycle(user, params.id)),
    }));
  })
  .post(
    "/pre-reminders",
    async ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handleAsync(async () => ({
        ok: true,
        ...(await workflow.sendPreReminders(user, {
          posyanduDate: body.posyandu_date,
          offsetDays: body.offset_days,
        })),
      }));
    },
    {
      body: t.Object({
        posyandu_date: t.String(),
        offset_days: t.Integer(),
      }),
    },
  )
  .post("/cycles/:id/close", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => (workflow.closeCycle(user, params.id), { ok: true }));
  })
  // Ekspor hasil kunjungan siklus ke CSV (Tahap 6) — alias anak saja,
  // tanpa NIK/nomor telepon; isi file sama untuk siklus yang sama.
  .get("/cycles/:id/export.csv", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => {
      const r = getCycleExportCsv(user, params.id);
      return new Response(r.csv, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="${r.filename}"`,
        },
      });
    });
  });
