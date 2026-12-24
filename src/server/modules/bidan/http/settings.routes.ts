import { Elysia, t } from "elysia";
import { requireUser } from "@server/infrastructure/http";
import { cachedJson, userScope } from "@server/infrastructure/httpCache";
import {
  getBidanSettings,
  updateKaderAssignmentForBidan,
  updateMessageTemplate,
  updateScanConfig,
} from "@server/modules/settings/service/bidanSettingsService";
import { handle } from "@server/modules/bidan/http/handle";

export const settingsRoutes = new Elysia()
  // Pengaturan bidan Tahap 0: aturan pindaian (ambang, kapasitas, jadwal,
  // bobot), template pengingat teretujui, dan penugasan kader ↔ RT.
  // Semua khusus BIDAN — kader ditolak 403 oleh requireUser.
  .get("/settings", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return cachedJson(request, userScope(user), getBidanSettings(user));
  })
  .put(
    "/settings/scan-config",
    ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => updateScanConfig(user, body));
    },
    {
      body: t.Object(
        {
          absent_months_trigger: t.Optional(t.Number()),
          weekly_visit_capacity_per_kader: t.Optional(t.Number()),
          posyandu_schedule: t.Optional(
            t.Union([t.String({ maxLength: 64 }), t.Null()]),
          ),
          posyandu_schedule_rule: t.Optional(
            t.Union([
              t.Object({
                kind: t.String({ maxLength: 32 }),
                day: t.Optional(t.Number()),
                weekday: t.Optional(t.Number()),
                nth: t.Optional(t.Number()),
              }),
              t.Null(),
            ]),
          ),
          weights: t.Optional(
            t.Object(
              {
                absentCurrent: t.Optional(t.Number()),
                absentStreak: t.Optional(t.Number()),
                weightNotUp: t.Optional(t.Number()),
                immunizationMissed: t.Optional(t.Number()),
                ageUnder12: t.Optional(t.Number()),
              },
              { additionalProperties: true },
            ),
          ),
        },
        { additionalProperties: true },
      ),
    },
  )
  .put(
    "/settings/message-template",
    ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() =>
        updateMessageTemplate(user, {
          code: body.code ?? undefined,
          text: body.text,
        }),
      );
    },
    {
      body: t.Object({
        code: t.Optional(t.String({ maxLength: 64 })),
        text: t.String({ maxLength: 2000 }),
      }),
    },
  )
  .put(
    "/kader-assignments/:id",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() =>
        updateKaderAssignmentForBidan(user, params.id, {
          rt_rw: body.rt_rw,
          dasawisma: body.dasawisma ?? null,
        }),
      );
    },
    {
      body: t.Object({
        rt_rw: t.String({ maxLength: 64 }),
        dasawisma: t.Optional(
          t.Union([t.String({ maxLength: 200 }), t.Null()]),
        ),
      }),
    },
  );
