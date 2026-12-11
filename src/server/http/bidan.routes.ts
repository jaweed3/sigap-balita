import { Elysia, t } from "elysia";
import { errorResponse, requireUser } from "../infrastructure/http";
import {
  getChildrenMonitoring,
  getEvaluation,
  getSummary,
  getVaccinationBoard,
} from "../services/summaryService";
import { DomainError } from "../services/workflowService";
import { resetAndSeed } from "../services/seedService";
import { createAgentOrchestrator } from "../services/llmAgentService";
import {
  createRerunImportRun,
  latestConfirmedImportRun,
  latestImportRun,
} from "../repositories/imports";
import {
  confirmImportForBidan,
  getImportDetail,
  getImportRows,
  getLatestImportDetail,
  uploadImportForBidan,
} from "../services/importApiService";
import { nowIso, uuid } from "../infrastructure/db";
import {
  getBaileysNotifier,
  whatsappProviderFromEnv,
} from "../adapters/baileysWhatsApp";
import { getWorkflowService } from "../services/workflowInstance";
import { getCycleExportCsv } from "../services/cycleExportService";
import {
  getBidanSettings,
  updateKaderAssignmentForBidan,
  updateMessageTemplate,
  updateScanConfig,
} from "../services/bidanSettingsService";

// Satu workflow se-proses (provider WA dari env) — dipakai route kader juga,
// agar balasan masuk & pesan keluar kader lewat koneksi yang sama.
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

export const bidanRoutes = new Elysia({ prefix: "/api" })
  .get("/summary", ({ headers }) => {
    const user = requireUser(headers);
    if (user instanceof Response) return user;
    return getSummary(user);
  })
  .get("/evaluation", ({ headers }) => {
    const user = requireUser(headers);
    if (user instanceof Response) return user;
    return getEvaluation(user);
  })
  .get(
    "/children",
    ({ headers, query }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return getChildrenMonitoring(user, {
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
  .get(
    "/vaccinations",
    ({ headers, query }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return getVaccinationBoard(user, {
        page: query?.page,
        perPage: query?.perPage,
        q: query?.q,
        filter: query?.filter as "all" | "missed" | "incomplete" | undefined,
      });
    },
    {
      query: t.Object({
        page: t.Optional(t.Numeric()),
        perPage: t.Optional(t.Numeric()),
        q: t.Optional(t.String()),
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
    "/tasks/:id/approve",
    ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() =>
        body.action === "APPROVE"
          ? (workflow.approveTask(user, params.id), { ok: true })
          : (workflow.postponeTask(user, params.id, body.reason ?? ""),
            { ok: true }),
      );
    },
    {
      body: t.Object({
        action: t.Union([t.Literal("APPROVE"), t.Literal("POSTPONE")]),
        reason: t.Optional(t.String()),
      }),
    },
  )
  .post(
    "/tasks/:id/followup",
    async ({ params, body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handleAsync(async () => ({
        ok: true,
        ...(await workflow.sendFollowUp(user, params.id, body.message)),
      }));
    },
    { body: t.Object({ message: t.String() }) },
  )
  .post("/cycles/:id/dispatch", async ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handleAsync(async () => ({
      ok: true,
      ...(await workflow.dispatchCycle(user, params.id)),
    }));
  })
  .post("/cycles/:id/close", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => (workflow.closeCycle(user, params.id), { ok: true }));
  })
  // Ekspor hasil kunjungan siklus ke CSV (Tahap 6) — alias anak saja,
  // tanpa NIK/nomor telepon; isi file sama untuk siklus yang sama.
  .get("/cycles/:id/export.csv", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => {
      const r = getCycleExportCsv(user, params.id);
      return new Response(r.csv, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="${r.filename}"`,
        },
      });
    });
  })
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
    { body: t.Object({ child_id: t.String(), reason: t.String() }) },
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
    { body: t.Optional(t.Object({ notes: t.Optional(t.String()) })) },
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
        date_given: t.Optional(t.String()),
        place: t.Optional(t.String()),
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
        antigen: t.String(),
        dose_status: t.Union([
          t.Literal("GIVEN"),
          t.Literal("DUE"),
          t.Literal("MISSED"),
        ]),
        date_given: t.Optional(t.Union([t.String(), t.Null()])),
        due_date: t.Optional(t.Union([t.String(), t.Null()])),
        place: t.Optional(t.Union([t.String(), t.Null()])),
      }),
    },
  )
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
  // Katalog jenis vaksin posyandu (issue #2): lihat & atur oleh bidan.
  .get("/antigens", ({ headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => workflow.getAntigenCatalog(user));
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
    { body: t.Object({ antigens: t.Array(t.String()) }) },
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
  )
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
        phone: t.String(),
        mother_name: t.Optional(t.String()),
      }),
    },
  )
  // Status/draf pendaftaran baru dari WA untuk auto-fill form bidan.
  .get(
    "/children/register-draft",
    ({ query, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => workflow.getNewRegisterDraft(user, query.phone));
    },
    { query: t.Object({ phone: t.String() }) },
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
    { body: t.Object({ phone: t.String() }) },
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
  )
  // Manajemen koneksi Baileys dari UI (halaman Evaluasi & WA): status,
  // mulai pairing QR, dan putuskan sesi. Provider simulasi melaporkan
  // dirinya apa adanya agar UI bisa memberi arahan yang jelas.
  .get("/whatsapp/status", ({ headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    if (whatsappProviderFromEnv() !== "baileys") {
      return {
        provider: "simulated",
        status: "simulated",
        phone: null,
        qrDataUrl: null,
        connectedAt: null,
        lastError: null,
      };
    }
    return { provider: "baileys", ...getBaileysNotifier().getStatus() };
  })
  .post("/whatsapp/connect", async ({ headers }) => {
    const user = requireUser(headers, "BIDAN");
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
    const user = requireUser(headers, "BIDAN");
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
        task_id: t.Optional(t.String()),
        from_phone: t.Optional(t.String()),
        body: t.String(),
        message_id: t.Optional(t.String()),
        transcript: t.Optional(t.String()),
      }),
    },
  )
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
              ? "Impor terakhir belum dikonfirmasi bidan. Konfirmasi impor dulu di halaman Jejak Agen sebelum menjalankan agen."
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
        };
      });
    },
    { body: t.Optional(t.Object({ period: t.Optional(t.String()) })) },
  )
  // Impor data register oleh bidan (Tahap 1): tiga file tidy CSV,
  // laporan diterima/ditolak per file + per baris, lalu konfirmasi
  // bidan sebelum snapshot dipakai POST /api/agent/run.
  .post(
    "/imports",
    async ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handleAsync(async () => ({
        ok: true,
        ...(await uploadImportForBidan(user, {
          period: body.period,
          registerCsv: body.register ? await body.register.text() : undefined,
          childrenCsv: body.children ? await body.children.text() : undefined,
          measurementsCsv: body.measurements
            ? await body.measurements.text()
            : undefined,
          immunizationsCsv: body.immunizations
            ? await body.immunizations.text()
            : undefined,
        })),
      }));
    },
    {
      // Dua mode: register (1 file lebar Format 2) atau tiga file tidy.
      body: t.Object({
        period: t.String(),
        register: t.Optional(t.File()),
        children: t.Optional(t.File()),
        measurements: t.Optional(t.File()),
        immunizations: t.Optional(t.File()),
      }),
    },
  )
  .get("/imports/latest", ({ headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return { importRun: getLatestImportDetail(user) };
  })
  .get("/imports/:id", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => getImportDetail(user, params.id));
  })
  // Baris tervalidasi satu impor per file (halaman Validasi Impor):
  // verdict per baris Diterima/Ditolak + alasan, terpaginasi.
  .get(
    "/imports/:id/rows",
    ({ params, query, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() =>
        getImportRows(
          user,
          params.id,
          query.file ?? "children.csv",
          query.page ?? 1,
          query.perPage ?? 25,
        ),
      );
    },
    {
      query: t.Object({
        file: t.Optional(t.String()),
        page: t.Optional(t.Numeric()),
        perPage: t.Optional(t.Numeric()),
      }),
    },
  )
  .post("/imports/:id/confirm", ({ params, headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return handle(() => ({
      ok: true,
      ...confirmImportForBidan(user, params.id),
    }));
  })
  // Pengaturan bidan Tahap 0: aturan pindaian (ambang, kapasitas, jadwal,
  // bobot), template pengingat teretujui, dan penugasan kader ↔ RT.
  // Semua khusus BIDAN — kader ditolak 403 oleh requireUser.
  .get("/settings", ({ headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    return getBidanSettings(user);
  })
  .put(
    "/settings/scan-config",
    ({ body, headers }) => {
      const user = requireUser(headers, "BIDAN");
      if (user instanceof Response) return user;
      return handle(() => updateScanConfig(user, body));
    },
    {
      body: t.Object({
        absent_months_trigger: t.Optional(t.Number()),
        weekly_visit_capacity_per_kader: t.Optional(t.Number()),
        posyandu_schedule: t.Optional(t.Union([t.String(), t.Null()])),
        weights: t.Optional(
          t.Object({
            absentCurrent: t.Optional(t.Number()),
            absentStreak: t.Optional(t.Number()),
            weightNotUp: t.Optional(t.Number()),
            immunizationMissed: t.Optional(t.Number()),
            ageUnder12: t.Optional(t.Number()),
          }),
        ),
      }),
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
        code: t.Optional(t.String()),
        text: t.String(),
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
        rt_rw: t.String(),
        dasawisma: t.Optional(t.Union([t.String(), t.Null()])),
      }),
    },
  )
  .post("/demo/reset", async ({ headers }) => {
    const user = requireUser(headers, "BIDAN");
    if (user instanceof Response) return user;
    const r = await resetAndSeed();
    return { ok: true, ...r };
  });
