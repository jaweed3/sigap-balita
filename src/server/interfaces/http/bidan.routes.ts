import { Elysia, t } from "elysia";
import { errorResponse, requireUser } from "../../infrastructure/http";
import { getChildrenMonitoring, getEvaluation, getSummary, getVaccinationBoard } from "../../services/summaryService";
import { DomainError, WorkflowService } from "../../services/workflowService";
import { resetAndSeed } from "../../services/seedService";
import { createNotifierFromEnv } from "../adapters/baileysWhatsApp";

// Provider WA dari env (WHATSAPP_PROVIDER=baileys|simulated). Balasan masuk
// Baileys diteruskan ke workflow yang sama (jembatan ibu → bidan/kader).
let workflow: WorkflowService;
const notifier = createNotifierFromEnv(async (m) => {
  try {
    workflow.handleParentReplyByPhone(m.fromPhone, m.body);
  } catch (e) {
    console.warn("[baileys] gagal menangani balasan masuk:", e);
  }
});
workflow = new WorkflowService(notifier);

function handle(fn: () => unknown): unknown {
  try { return fn(); }
  catch (e) {
    if (e instanceof DomainError) return errorResponse(e.status, e.message);
    throw e;
  }
}
async function handleAsync(fn: () => Promise<unknown>): Promise<unknown> {
  try { return await fn(); }
  catch (e) {
    if (e instanceof DomainError) return errorResponse(e.status, e.message);
    throw e;
  }
}

export const bidanRoutes = new Elysia({ prefix: "/api" })
  .get("/summary", ({ headers }) => {
    const user = requireUser(headers); if (user instanceof Response) return user;
    return getSummary(user);
  })
  .get("/evaluation", ({ headers }) => {
    const user = requireUser(headers); if (user instanceof Response) return user;
    return getEvaluation(user);
  })
  .get("/children", ({ headers, query }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return getChildrenMonitoring(user, {
      page: query?.page, perPage: query?.perPage, q: query?.q, rt: query?.rt,
      status: query?.status as "all" | "attention" | "ok" | undefined,
    });
  }, {
    query: t.Object({
      page: t.Optional(t.Numeric()), perPage: t.Optional(t.Numeric()),
      q: t.Optional(t.String()), rt: t.Optional(t.String()),
      status: t.Optional(t.Union([t.Literal("all"), t.Literal("attention"), t.Literal("ok")])),
    }),
  })
  .get("/vaccinations", ({ headers, query }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return getVaccinationBoard(user, {
      page: query?.page, perPage: query?.perPage, q: query?.q,
      filter: query?.filter as "all" | "missed" | "incomplete" | undefined,
    });
  }, {
    query: t.Object({
      page: t.Optional(t.Numeric()), perPage: t.Optional(t.Numeric()),
      q: t.Optional(t.String()),
      filter: t.Optional(t.Union([t.Literal("all"), t.Literal("missed"), t.Literal("incomplete")])),
    }),
  })
  .post("/tasks/:id/approve", ({ params, body, headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return handle(() => body.action === "APPROVE"
      ? (workflow.approveTask(user, params.id), { ok: true })
      : (workflow.postponeTask(user, params.id, body.reason ?? ""), { ok: true }));
  }, { body: t.Object({ action: t.Union([t.Literal("APPROVE"), t.Literal("POSTPONE")]), reason: t.Optional(t.String()) }) })
  .post("/cycles/:id/dispatch", async ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return handleAsync(async () => ({ ok: true, ...(await workflow.dispatchCycle(user, params.id)) }));
  })
  .post("/cycles/:id/close", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return handle(() => (workflow.closeCycle(user, params.id), { ok: true }));
  })
  .post("/referrals/:id/decide", ({ params, body, headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return handle(() => (workflow.decideReferral(user, params.id, body.decision), { ok: true }));
  }, { body: t.Object({ decision: t.Union([t.Literal("APPROVE"), t.Literal("REJECT")]) }) })
  .post("/referrals", ({ body, headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return handle(() => ({ ok: true, ...workflow.createReferral(user, body.child_id, body.reason) }));
  }, { body: t.Object({ child_id: t.String(), reason: t.String() }) })
  .post("/referrals/:id/send", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return handle(() => (workflow.sendReferral(user, params.id), { ok: true }));
  })
  .post("/referrals/:id/resolve", ({ params, body, headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return handle(() => (workflow.resolveReferral(user, params.id, body?.notes), { ok: true }));
  }, { body: t.Optional(t.Object({ notes: t.Optional(t.String()) })) })
  .post("/children/:childId/immunizations/:id/status", ({ params, body, headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return handle(() => (workflow.updateImmunization(user, params.childId, params.id, body.dose_status, body.date_given), { ok: true }));
  }, { body: t.Object({ dose_status: t.Union([t.Literal("GIVEN"), t.Literal("DUE"), t.Literal("MISSED")]), date_given: t.Optional(t.String()) }) })
  // Jembatan demo/uji untuk balasan ibu (jalur produksi: callback Baileys di atas).
  // Tanpa endpoint ini, balasan WA hanya bisa datang dari socket Baileys sungguhan.
  .post("/whatsapp/inbound", ({ body, headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    return handle(() => ({
      ok: true,
      ...workflow.handleParentReply({
        posyanduId: user.posyandu_id,
        taskId: body.task_id ?? null,
        fromPhone: body.from_phone ?? null,
        body: body.body,
      }),
    }));
  }, { body: t.Object({ task_id: t.Optional(t.String()), from_phone: t.Optional(t.String()), body: t.String() }) })
  .post("/demo/reset", async ({ headers }) => {
    const user = requireUser(headers, "BIDAN"); if (user instanceof Response) return user;
    const r = await resetAndSeed();
    return { ok: true, ...r };
  });
