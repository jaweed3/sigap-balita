import { Elysia, t } from "elysia";
import { errorResponse, requireUser } from "@server/infrastructure/http";
import { cachedJson, userScope } from "@server/infrastructure/httpCache";
import {
  getBaileysNotifier,
  whatsappProviderFromEnv,
} from "@server/adapters/baileysWhatsApp";
import { getWorkflowService } from "@server/modules/shared/service/workflowInstance";
import { handleAsync } from "@server/modules/bidan/http/handle";

const workflow = getWorkflowService();

export const whatsappRoutes = new Elysia()
  // Manajemen koneksi Baileys dari UI (halaman Evaluasi & WA): status,
  // mulai pairing QR, dan putuskan sesi. Provider simulasi melaporkan
  // dirinya apa adanya agar UI bisa memberi arahan yang jelas.
  .get("/whatsapp/status", ({ headers, request }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    // Sesi demo hanya melihat status workspace-nya sendiri: simulasi.
    // Status/nomor/QR Baileys asli tidak pernah bocor ke demo (UNIDA-495).
    const body =
      user.is_demo === 1 || whatsappProviderFromEnv() !== "baileys"
        ? {
            provider: "simulated",
            status: "simulated",
            phone: null,
            qrDataUrl: null,
            connectedAt: null,
            lastError: null,
          }
        : { provider: "baileys", ...getBaileysNotifier().getStatus() };
    return cachedJson(request, userScope(user), body);
  })
  .post("/whatsapp/connect", async ({ headers }) => {
    const user = requireUser(headers, "BIDAN", { demo: false });
    if (user instanceof Response) return user;
    if (whatsappProviderFromEnv() !== "baileys") {
      return errorResponse(
        409,
        "Provider WhatsApp saat ini simulasi. Atur WHATSAPP_PROVIDER=baileys di server lalu restart untuk login Baileys sungguhan.",
      );
    }
    return { provider: "baileys", ...(await getBaileysNotifier().connect()) };
  })
  .post("/whatsapp/disconnect", async ({ headers }) => {
    const user = requireUser(headers, "BIDAN", { demo: false });
    if (user instanceof Response) return user;
    if (whatsappProviderFromEnv() !== "baileys") {
      return errorResponse(
        409,
        "Provider WhatsApp saat ini simulasi — tidak ada sesi Baileys untuk diputuskan.",
      );
    }
    return {
      provider: "baileys",
      ...(await getBaileysNotifier().disconnect()),
    };
  })
  // Jembatan demo/uji untuk balasan ibu (jalur produksi: callback Baileys di atas).
  // Tanpa endpoint ini, balasan WA hanya bisa datang dari socket Baileys sungguhan.
  .post(
    "/whatsapp/inbound",
    async ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handleAsync(async () => ({
        ok: true,
        ...(await workflow.handleParentReply({
          posyanduId: user.posyandu_id,
          taskId: body.task_id ?? null,
          fromPhone: body.from_phone ?? null,
          // `transcript` mensimulasikan hasil STT untuk demo voice note tanpa socket sungguhan.
          body: body.transcript ?? body.body,
          messageId: body.message_id ?? null,
        })),
      }));
    },
    {
      body: t.Object({
        task_id: t.Optional(t.String({ maxLength: 64 })),
        from_phone: t.Optional(t.String({ maxLength: 64 })),
        body: t.String({ maxLength: 10000 }),
        message_id: t.Optional(t.String({ maxLength: 128 })),
        transcript: t.Optional(t.String({ maxLength: 10000 })),
      }),
    },
  );
