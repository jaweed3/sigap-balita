import { Elysia, t } from "elysia";
import { requireUser } from "@server/infrastructure/http";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { handle } from "@server/modules/bidan/http/handle";

const workflow = getWorkflowService();

export const referralsRoutes = new Elysia()
  .post(
    "/referrals/:id/decide",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(
        () => (
          workflow.decideReferral(user, params.id, body.decision),
          { ok: true }
        ),
      );
    },
    {
      body: t.Object({
        decision: t.Union([t.Literal("APPROVE"), t.Literal("REJECT")]),
      }),
    },
  )
  .post(
    "/referrals",
    ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => ({
        ok: true,
        ...workflow.createReferral(user, body.child_id, body.reason),
      }));
    },
    {
      body: t.Object({
        child_id: t.String({ maxLength: 64 }),
        reason: t.String({ maxLength: 2000 }),
      }),
    },
  )
  .post("/referrals/:id/send", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => (workflow.sendReferral(user, params.id), { ok: true }));
  })
  .post(
    "/referrals/:id/resolve",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(
        () => (
          workflow.resolveReferral(user, params.id, body?.notes),
          { ok: true }
        ),
      );
    },
    {
      body: t.Optional(
        t.Object({ notes: t.Optional(t.String({ maxLength: 2000 })) }),
      ),
    },
  );
