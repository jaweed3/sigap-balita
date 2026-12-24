import { Elysia, t } from "elysia";
import { requireUser } from "@server/infrastructure/http";
import { cachedJson, userScope } from "@server/infrastructure/httpCache";
import {
  getChildDetail,
  getChildrenMonitoring,
} from "@server/modules/summary/service/summaryService";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { handle } from "@server/modules/bidan/http/handle";

const workflow = getWorkflowService();

export const childrenRoutes = new Elysia()
  .get(
    "/children",
    ({ headers, query, request }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return cachedJson(
        request,
        userScope(user),
        getChildrenMonitoring(user, {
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
        q: t.Optional(t.String()),
        rt: t.Optional(t.String()),
        status: t.Optional(
          t.Union([t.Literal("all"), t.Literal("attention"), t.Literal("ok")]),
        ),
      }),
    },
  )
  // Detail penuh satu balita (riwayat + profil) untuk modal — list
  // /children sengaja ramping (lihat toChildListItem). :childId asing
  // bagi posyandu pemakai dijawab 404 oleh service.
  .get("/children/:childId/detail", ({ params, headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    const result = handle(() => getChildDetail(user, params.childId));
    if (result instanceof Response) return result;
    return cachedJson(request, userScope(user), result);
  })
  // Edit profil balita/ibu langsung oleh bidan (issue #1) — kader tidak
  // punya akses route ini (hanya nomor WA lewat route phone di bawah).
  .post(
    "/children/:childId/profile",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => ({
        ok: true,
        ...workflow.updateChildProfile(user, params.childId, body),
      }));
    },
    {
      body: t.Object({
        mother_name: t.Optional(t.String()),
        mother_phone: t.Optional(t.String()),
        child_name: t.Optional(t.String()),
        date_of_birth: t.Optional(t.String()),
        sex: t.Optional(t.Union([t.Literal("L"), t.Literal("P")])),
        rt_rw: t.Optional(t.String()),
        dasawisma: t.Optional(t.Union([t.String(), t.Null()])),
        health_history: t.Optional(t.Union([t.String(), t.Null()])),
        allergies: t.Optional(t.Union([t.String(), t.Null()])),
        blood_type: t.Optional(t.Union([t.String(), t.Null()])),
      }),
    },
  )
  // Daftarkan ibu & balita baru (form Tambah Data: manual, atau kolom hasil
  // auto-fill WA yang diperiksa bidan sebelum disimpan).
  .post(
    "/children",
    ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => ({ ok: true, ...workflow.createChild(user, body) }));
    },
    {
      body: t.Object({
        mother_name: t.String(),
        mother_phone: t.String(),
        child_name: t.String(),
        date_of_birth: t.String(),
        sex: t.Union([t.Literal("L"), t.Literal("P")]),
        rt_rw: t.String(),
        source: t.Optional(
          t.Union([t.Literal("manual"), t.Literal("whatsapp")]),
        ),
        health_history: t.Optional(t.Union([t.String(), t.Null()])),
        allergies: t.Optional(t.Union([t.String(), t.Null()])),
        blood_type: t.Optional(t.Union([t.String(), t.Null()])),
      }),
    },
  );
