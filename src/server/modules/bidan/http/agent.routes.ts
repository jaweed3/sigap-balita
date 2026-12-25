import { Elysia, t } from "elysia";
import { requireUser } from "@server/infrastructure/http";
import { nowIso, uuid } from "@server/infrastructure/db";
import {
  createRerunImportRun,
  latestConfirmedImportRun,
  latestImportRun,
} from "@server/modules/imports/repository/imports";
import { askMelati } from "@server/modules/agent/service/agentAskService";
import { createAgentOrchestrator } from "@server/modules/agent/service/llmAgentService";
import { DomainError } from "@server/modules/shared/service/workflowService";
import { handle, handleAsync } from "@server/modules/bidan/http/handle";

export const agentRoutes = new Elysia()
  // Jalankan agen on-demand atas data impor terakhir (LLM bila
  // terkonfigurasi, deterministik sebagai fallback). Hasilnya selalu
  // antrean PENDING_MIDWIFE_APPROVAL — bidan yang menyetujui per anak.
  .post(
    "/agent/run",
    async ({ headers, body }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handleAsync(async () => {
        // Guard Tahap 1: hanya impor yang sudah dikonfirmasi bidan yang
        // boleh dipindai. Impor terbaru yang belum dikonfirmasi (lebih baru
        // dari yang terkonfirmasi terakhir) memblokir run sampai bidan
        // menekan konfirmasi — snapshot baru tidak dipakai diam-diam.
        const importRun = latestConfirmedImportRun(user.posyandu_id);
        const latest = latestImportRun(user.posyandu_id);
        if (!importRun || (latest && latest.id !== importRun.id))
          throw new DomainError(
            409,
            latest
              ? "Impor terakhir belum dikonfirmasi bidan. Konfirmasi impor dulu di halaman Impor Data → Validasi Impor sebelum menjalankan agen."
              : "Belum ada data impor. Impor data register dulu sebelum menjalankan agen.",
          );
        const period = body?.period ?? importRun.period_label;
        // Satu siklus per impor (unique) — run baru mendapat impor turunan.
        const rerunImportId = createRerunImportRun({
          id: uuid(),
          posyanduId: user.posyandu_id,
          uploadedBy: user.id,
          period,
          source: importRun,
          now: nowIso(),
        });
        const r = await createAgentOrchestrator().runScan({
          posyanduId: user.posyandu_id,
          importRunId: rerunImportId,
          period,
          triggeredByUserId: user.id,
        });
        return {
          ok: true,
          cycleId: r.cycleId,
          agentRunId: r.agentRunId,
          mode: r.mode,
          flags: r.flags.length,
          summary: r.summary,
          carried: r.carried ?? null,
        };
      });
    },
    {
      body: t.Optional(
        t.Object({ period: t.Optional(t.String({ maxLength: 16 })) }),
      ),
    },
  )
  // Tanya ke Melati (Mode Agen): pertanyaan bebas dijawab deterministik
  // dari data posyandu (intent di domain/agentAsk.ts). Read-only —
  // tidak membuat siklus/run baru seperti /agent/run. Kedua role boleh:
  // askMelati bercabang sendiri (kader dibatasi wilayah/tugasnya).
  // SATU route bersama — jangan duplikasi di kader.routes (path sama
  // akan bertabrakan di routing Elysia).
  .post(
    "/agent/ask",
    ({ headers, body }) => {
      const user = requireUser(headers);
      if (user instanceof Response) return user;
      return handle(() => askMelati(user, body.question));
    },
    {
      body: t.Object({
        question: t.String({ minLength: 1, maxLength: 300 }),
      }),
    },
  );
