import { Elysia, t } from "elysia";
import { requireUser } from "@server/infrastructure/http";
import { cachedJson, userScope } from "@server/infrastructure/httpCache";
import { getVaccinationBoard } from "@server/modules/summary/service/summaryService";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { handle } from "@server/modules/bidan/http/handle";

const workflow = getWorkflowService();

export const vaccinationsRoutes = new Elysia()
  .get(
    "/vaccinations",
    ({ headers, query, request }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return cachedJson(
        request,
        userScope(user),
        getVaccinationBoard(user, {
          page: query?.page,
          perPage: query?.perPage,
          q: query?.q,
          filter: query?.filter as "all" | "missed" | "incomplete" | undefined,
        }),
      );
    },
    {
      query: t.Object({
        page: t.Optional(t.Numeric()),
        perPage: t.Optional(t.Numeric()),
        q: t.Optional(t.String({ maxLength: 200 })),
        filter: t.Optional(
          t.Union([
            t.Literal("all"),
            t.Literal("missed"),
            t.Literal("incomplete"),
          ]),
        ),
      }),
    },
  )
  .post(
    "/children/:childId/immunizations/:id/status",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(
        () => (
          workflow.updateImmunization(
            user,
            params.childId,
            params.id,
            body.dose_status,
            body.date_given,
            body.place,
          ),
          { ok: true }
        ),
      );
    },
    {
      body: t.Object({
        dose_status: t.Union([
          t.Literal("GIVEN"),
          t.Literal("DUE"),
          t.Literal("MISSED"),
        ]),
        date_given: t.Optional(t.String({ maxLength: 32 })),
        place: t.Optional(t.String({ maxLength: 200 })),
      }),
    },
  )
  // Catat pemberian vaksin baru untuk satu anak (issue #2): antigen harus
  // dari katalog posyandu; GIVEN wajib tanggal (default hari ini di service).
  .post(
    "/children/:childId/immunizations",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => ({
        ok: true,
        ...workflow.addImmunization(user, params.childId, body),
      }));
    },
    {
      body: t.Object({
        antigen: t.String({ maxLength: 128 }),
        dose_status: t.Union([
          t.Literal("GIVEN"),
          t.Literal("DUE"),
          t.Literal("MISSED"),
        ]),
        date_given: t.Optional(
          t.Union([t.String({ maxLength: 32 }), t.Null()]),
        ),
        due_date: t.Optional(t.Union([t.String({ maxLength: 32 }), t.Null()])),
        place: t.Optional(t.Union([t.String({ maxLength: 200 }), t.Null()])),
      }),
    },
  )
  // Katalog jenis vaksin posyandu (issue #2): lihat & atur oleh bidan.
  .get("/antigens", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    const result = handle(() => workflow.getAntigenCatalog(user));
    if (result instanceof Response) return result;
    return cachedJson(request, userScope(user), result);
  })
  .put(
    "/antigens",
    ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => ({
        ok: true,
        ...workflow.updateAntigenCatalog(user, body.antigens),
      }));
    },
    {
      body: t.Object({
        antigens: t.Array(t.String({ maxLength: 128 }), { maxItems: 64 }),
      }),
    },
  );
