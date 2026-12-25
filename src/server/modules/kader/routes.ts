import { Elysia, t } from "elysia";
import { errorResponse, requireUser } from "@server/infrastructure/http";
import { DomainError } from "@server/modules/shared/service/workflowService";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { listKaderTasks } from "@server/modules/cycles/repository/cycles";
import {
  getKaderChildren,
  getKaderSummary,
  getKaderTaskBrief,
  withParsedFlags,
} from "@server/modules/summary/service/summary/kaderSummary";
import { cachedJson, userScope } from "@server/infrastructure/httpCache";
import type { OutcomeCode } from "@shared/types";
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
    ({ headers, query, request }) => {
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
      return cachedJson(request, userScope(user), {
        tasks: withParsedFlags(tasks),
      });
    },
    {
      query: t.Object({
        scope: t.Optional(t.Union([t.Literal("latest"), t.Literal("history")])),
        cycle_id: t.Optional(t.String({ maxLength: 64 })),
        q: t.Optional(t.String({ maxLength: 200 })),
        rt: t.Optional(t.String({ maxLength: 64 })),
        status: t.Optional(t.String({ maxLength: 64 })),
      }),
    },
  )
  .get("/kader/summary", ({ headers, request }) => {
    const user = requireUser(headers, "KADER");
    if (user instanceof Response) return user;
    return cachedJson(request, userScope(user), getKaderSummary(user));
  })
  .get("/kader/tasks/:id/brief", ({ params, headers, request }) => {
    const user = requireUser(headers, "KADER");
    if (user instanceof Response) return user;
    const result = handle(() => getKaderTaskBrief(user, params.id));
    if (result instanceof Response) return result;
    return cachedJson(request, userScope(user), result);
  })
  .get("/kader/tasks/:id/messages", ({ params, headers, request }) => {
    const user = requireUser(headers, "KADER");
    if (user instanceof Response) return user;
    const result = handle(() => {
      const brief = getKaderTaskBrief(user, params.id);
      return { messages: brief.messages };
    });
    if (result instanceof Response) return result;
    return cachedJson(request, userScope(user), result);
  })
  .get(
    "/kader/children",
    ({ headers, query, request }) => {
      const user = requireUser(headers, "KADER");
      if (user instanceof Response) return user;
      return cachedJson(
        request,
        userScope(user),
        getKaderChildren(user, {
          page: query?.page,
          perPage: query?.perPage,
          q: query?.q,
          rt: query?.rt,
          status: query?.status as "all" | "attention" | "ok" | undefined,
        }),
      );
    },
    {
      query: t.Object({
        page: t.Optional(t.Numeric()),
        perPage: t.Optional(t.Numeric()),
        q: t.Optional(t.String({ maxLength: 200 })),
        rt: t.Optional(t.String({ maxLength: 64 })),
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
          {
            absenceReason: body.absence_reason ?? null,
            promisedDate: body.promised_date ?? null,
            weightKg: body.weight_kg ?? null,
          },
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
        notes: t.Optional(t.String({ maxLength: 1000 })),
        absence_reason: t.Optional(
          t.Union([
            t.Literal("WORK"),
            t.Literal("DISTANCE_NO_ESCORT"),
            t.Literal("CHILD_SICK_OR_SLEEP"),
            t.Literal("FORGOT_SCHEDULE"),
            t.Literal("THOUGHT_COMPLETE"),
            t.Literal("SERVICE_EXPERIENCE"),
            t.Literal("OTHER"),
          ]),
        ),
        promised_date: t.Optional(t.String({ maxLength: 32 })),
        // Berat terstruktur kg (UNIDA-518); rentang ditegakkan service.
        weight_kg: t.Optional(t.Number()),
        client_mutation_id: t.String({ minLength: 1, maxLength: 128 }),
      }),
    },
  );
