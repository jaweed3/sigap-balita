import { Elysia, t } from "elysia";
import { errorResponse, requireUser } from "../infrastructure/http";
import { DomainError } from "../services/workflowService";
import { getWorkflowService } from "../services/workflowInstance";
import { listKaderTasks } from "../repositories/cycles";
import {
  getKaderChildren,
  getKaderSummary,
  getKaderTaskBrief,
  withParsedFlags,
} from "../services/summary/kaderSummary";
import type { OutcomeCode } from "../../shared/types";
export type { OutcomeCode };

const workflow = getWorkflowService();

function handle(fn: () => unknown): unknown {
  try {
    return fn();
  } catch (e) {
    if (e instanceof DomainError) return errorResponse(e.status, e.message);
    throw e;
  }
}
async function handleAsync(fn: () => Promise<unknown>): Promise<unknown> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof DomainError) return errorResponse(e.status, e.message);
    throw e;
  }
}

export const kaderRoutes = new Elysia({ prefix: "/api" })
  .get(
    "/tasks/mine",
    ({ headers, query }) => {
      const user = requireUser(headers, "KADER");
      if (user instanceof Response) return user;
      const scope =
        query?.scope === "history"
          ? "history"
          : query?.cycle_id
            ? "cycle"
            : "latest";
      const tasks = listKaderTasks(user.id, user.posyandu_id, {
        scope,
        cycleId: query?.cycle_id,
        q: query?.q,
        rt: query?.rt && query.rt !== "ALL" ? query.rt : undefined,
        status:
          query?.status && query.status !== "ALL" ? query.status : undefined,
      });
      return { tasks: withParsedFlags(tasks) };
    },
    {
      query: t.Object({
        scope: t.Optional(t.Union([t.Literal("latest"), t.Literal("history")])),
        cycle_id: t.Optional(t.String()),
        q: t.Optional(t.String()),
        rt: t.Optional(t.String()),
        status: t.Optional(t.String()),
      }),
    },
  )
  .get("/kader/summary", ({ headers }) => {
    const user = requireUser(headers, "KADER");
    if (user instanceof Response) return user;
    return getKaderSummary(user);
  })
  .get("/kader/tasks/:id/brief", ({ params, headers }) => {
    const user = requireUser(headers, "KADER");
    if (user instanceof Response) return user;
    return handle(() => getKaderTaskBrief(user, params.id));
  })
  .get("/kader/tasks/:id/messages", ({ params, headers }) => {
    const user = requireUser(headers, "KADER");
    if (user instanceof Response) return user;
    return handle(() => {
      const brief = getKaderTaskBrief(user, params.id);
      return { messages: brief.messages };
    });
  })
  .get(
    "/kader/children",
    ({ headers, query }) => {
      const user = requireUser(headers, "KADER");
      if (user instanceof Response) return user;
      return getKaderChildren(user, {
        page: query?.page,
        perPage: query?.perPage,
        q: query?.q,
        rt: query?.rt,
        status: query?.status as "all" | "attention" | "ok" | undefined,
      });
    },
    {
      query: t.Object({
        page: t.Optional(t.Numeric()),
        perPage: t.Optional(t.Numeric()),
        q: t.Optional(t.String()),
        rt: t.Optional(t.String()),
        status: t.Optional(
          t.Union([t.Literal("all"), t.Literal("attention"), t.Literal("ok")]),
        ),
      }),
    },
  )
  .post(
    "/kader/tasks/:id/parent-message",
    async ({ params, body, headers }) => {
      const user = requireUser(headers, "KADER");
      if (user instanceof Response) return user;
      return handleAsync(async () => ({
        ok: true,
        ...(await workflow.sendKaderParentMessage(user, params.id, body.kind)),
      }));
    },
    {
      body: t.Object({
        kind: t.Union([t.Literal("reminder"), t.Literal("followup")]),
      }),
    },
  )
  .post("/tasks/:id/start", ({ params, headers }) => {
    const user = requireUser(headers, "KADER");
    if (user instanceof Response) return user;
    try {
      workflow.startTask(user, params.id);
      return { ok: true };
    } catch (e) {
      if (e instanceof DomainError) return errorResponse(e.status, e.message);
      throw e;
    }
  })
  .post(
    "/tasks/:id/outcome",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "KADER");
      if (user instanceof Response) return user;
      try {
        const r = workflow.recordOutcome(
          user,
          params.id,
          body.outcome_code,
          body.notes,
          body.client_mutation_id,
        );
        return { ok: true, ...r };
      } catch (e) {
        if (e instanceof DomainError) return errorResponse(e.status, e.message);
        throw e;
      }
    },
    {
      body: t.Object({
        outcome_code: t.Union([
          t.Literal("VISITED_BRING_CHILD"),
          t.Literal("VISITED_IMMUNIZATION_SCHEDULE"),
          t.Literal("DANGER_SIGN"),
          t.Literal("HOUSE_EMPTY"),
          t.Literal("MOVED"),
          t.Literal("REFUSED"),
          t.Literal("CHILD_SICK"),
          t.Literal("RESCHEDULE_PARENT_CHOICE"),
        ]),
        notes: t.Optional(t.String()),
        client_mutation_id: t.String(),
      }),
    },
  );
