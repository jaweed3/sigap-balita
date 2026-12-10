import { Elysia, t } from "elysia";
import { errorResponse, requireUser } from "../../infrastructure/http";
import { DomainError, WorkflowService } from "../../services/workflowService";
import { listKaderTasks } from "../../repositories/cycles";
import type { OutcomeCode } from "../../../shared/types";
export type { OutcomeCode };

const workflow = new WorkflowService();

export const kaderRoutes = new Elysia({ prefix: "/api" })
  .get("/tasks/mine", ({ headers }) => {
    const user = requireUser(headers, "KADER"); if (user instanceof Response) return user;
    return { tasks: listKaderTasks(user.id, user.posyandu_id) };
  })
  .post("/tasks/:id/start", ({ params, headers }) => {
    const user = requireUser(headers, "KADER"); if (user instanceof Response) return user;
    try { workflow.startTask(user, params.id); return { ok: true }; }
    catch (e) { if (e instanceof DomainError) return errorResponse(e.status, e.message); throw e; }
  })
  .post("/tasks/:id/outcome", ({ params, body, headers }) => {
    const user = requireUser(headers, "KADER"); if (user instanceof Response) return user;
    try {
      const r = workflow.recordOutcome(user, params.id, body.outcome_code, body.notes, body.client_mutation_id);
      return { ok: true, ...r };
    } catch (e) {
      if (e instanceof DomainError) return errorResponse(e.status, e.message);
      throw e;
    }
  }, { body: t.Object({
      outcome_code: t.Union([
        t.Literal("VISITED_BRING_CHILD"), t.Literal("VISITED_IMMUNIZATION_SCHEDULE"), t.Literal("DANGER_SIGN"),
        t.Literal("HOUSE_EMPTY"), t.Literal("MOVED"), t.Literal("REFUSED"), t.Literal("CHILD_SICK"), t.Literal("RESCHEDULE_PARENT_CHOICE"),
      ]),
      notes: t.Optional(t.String()),
      client_mutation_id: t.String(),
    }) });
