import { Elysia, t } from "elysia";
import { errorResponse, requireUser } from "@server/infrastructure/http";
import { cachedJson, userScope } from "@server/infrastructure/httpCache";
import { normalizePhone } from "@server/modules/children/domain/phone";
import { subscribeRegisterDraft } from "@server/infrastructure/registerDraftEvents";
import { getConversation } from "@server/modules/messages/repository/whatsapp";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { handle, handleAsync } from "@server/modules/bidan/http/handle";

const workflow = getWorkflowService();

export const registerRoutes = new Elysia()
  // Undang nomor yang belum terdaftar untuk pendataan baru via WA (fase 2):
  // sesi undangan inilah yang membuat balasan ibu diproses bot.
  .post(
    "/children/register-invite-by-phone",
    async ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handleAsync(async () => ({
        ok: true,
        ...(await workflow.sendRegisterInviteToNewPhone(user, body)),
      }));
    },
    {
      body: t.Object({
        phone: t.String({ maxLength: 32 }),
        mother_name: t.Optional(t.String({ maxLength: 200 })),
      }),
    },
  )
  // Status/draf pendaftaran baru dari WA untuk auto-fill form bidan.
  .get(
    "/children/register-draft",
    ({ query, headers, request }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      const result = handle(() =>
        workflow.getNewRegisterDraft(user, query.phone),
      );
      if (result instanceof Response) return result;
      return cachedJson(request, userScope(user), result);
    },
    { query: t.Object({ phone: t.String({ maxLength: 32 }) }) },
  )
  // Stream SSE perubahan draf register WA untuk satu nomor: modal bidan
  // menerima event "draft" setiap transisi (invited → confirm → submitted)
  // tanpa polling. Auth bidan sama; isi stream hanya sinyal, data diambil
  // dari endpoint register-draft biasa.
  .get(
    "/children/register-draft/stream",
    ({ query, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      const phone = normalizePhone(query.phone);
      if (!phone) return errorResponse(400, "Format nomor WA tidak valid");
      const encoder = new TextEncoder();
      let closed = false;
      let unsubscribe: (() => void) | undefined;
      let heartbeat: ReturnType<typeof setInterval> | undefined;
      const stream = new ReadableStream({
        start(controller) {
          const send = (text: string) => {
            if (closed) return;
            try {
              controller.enqueue(encoder.encode(text));
            } catch {
              closed = true;
            }
          };
          send("event: ready\ndata: ok\n\n");
          unsubscribe = subscribeRegisterDraft((changedPhone) => {
            if (changedPhone !== phone) return;
            // Hanya posyandu pemilik sesi yang boleh menerima sinyalnya.
            if (getConversation(phone)?.posyandu_id !== user.posyandu_id)
              return;
            send("event: draft\ndata: changed\n\n");
          });
          heartbeat = setInterval(() => send(": ping\n\n"), 25_000);
        },
        cancel() {
          closed = true;
          unsubscribe?.();
          if (heartbeat) clearInterval(heartbeat);
        },
      });
      return new Response(stream, {
        headers: {
          "content-type": "text/event-stream",
          "cache-control": "no-cache",
          connection: "keep-alive",
        },
      });
    },
    {
      query: t.Object({ phone: t.String({ maxLength: 32 }) }),
    },
  )
  // Catat nomor WA ibu (dari register/kartu) lalu kirim undangan melengkapi data via WA.
  // Satu route untuk BIDAN & KADER (route kader duplikat dihapus — tabrakan registrasi membuat yang satu menelan yang lain).
  .post(
    "/children/:childId/phone",
    ({ params, body, headers }) => {
      const user = requireUser(headers);
      if (user instanceof Response) return user;
      if (user.role !== "BIDAN" && user.role !== "KADER")
        return errorResponse(403, "Tidak berwenang untuk peran ini");
      return handle(() => ({
        ok: true,
        ...workflow.updateMotherPhone(user, params.childId, body.phone),
      }));
    },
    { body: t.Object({ phone: t.String({ maxLength: 32 }) }) },
  )
  .post("/children/:childId/register-invite", async ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handleAsync(async () => ({
      ok: true,
      ...(await workflow.sendRegisterInvite(user, params.childId)),
    }));
  })
  .post(
    "/children/:childId/register-update/decide",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => ({
        ok: true,
        ...workflow.decideRegisterUpdate(user, params.childId, body.decision),
      }));
    },
    {
      body: t.Object({
        decision: t.Union([t.Literal("APPROVE"), t.Literal("REJECT")]),
      }),
    },
  );
