import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import {
  AGENT_PLAN_STEPS,
  planStepForTool,
  planStepStates,
} from "@client/features/bidan/agent-trace/agentPlan";
import {
  agentModeInfo,
  displayAssumption,
  displayText,
} from "@client/lib/agentModeLabel";
import {
  evidenceChipLabels,
  formatToolArguments,
  toToolTraceEntry,
  toolLabelFor,
} from "@client/features/bidan/agent-trace/toolTraceView";
import {
  canReviewDraft,
  draftCandidateTasks,
  draftViewFromTask,
} from "@client/features/bidan/agent-trace/reminderDraftView";
import { TOOL_NAME_LABEL } from "@client/lib/format";
import { EFFICIENCY_SIMULATION_LABEL } from "@shared/types";

describe("rencana agent jujur untuk UI bidan", () => {
  test("lima langkah berbahasa Indonesia terhubung ke tool kanonis", () => {
    expect(AGENT_PLAN_STEPS).toHaveLength(5);
    expect(AGENT_PLAN_STEPS.map((s) => s.label)).toEqual([
      "Membaca register yang dikonfirmasi",
      "Memindai layanan terlewat",
      "Menyusun antrean sesuai kapasitas",
      "Menyiapkan draf pengingat",
      "Berhenti di persetujuan bidan",
    ]);
    const allTools = AGENT_PLAN_STEPS.flatMap((s) => [...s.tools]);
    expect(allTools).toContain("propose_home_visit_queue");
    expect(allTools).toContain("draft_reminder_message");
    expect(allTools).toContain("request_midwife_approval");
    for (const step of AGENT_PLAN_STEPS) {
      expect(step.detail).not.toContain("—");
      expect(step.label).not.toMatch(/^[A-Z_]+$/);
      expect(planStepForTool(step.tools[0])).toBe(step.id);
    }
    expect(planStepForTool("tool_tidak_dikenal")).toBeNull();
  });

  test("status langkah mengikuti jejak tool nyata, bukan animasi karangan", () => {
    expect(planStepStates([], false)).toEqual([
      "todo",
      "todo",
      "todo",
      "todo",
      "todo",
    ]);
    expect(planStepStates([], true)).toEqual([
      "active",
      "todo",
      "todo",
      "todo",
      "todo",
    ]);
    expect(
      planStepStates(
        ["import_source_exports", "compute_skdn", "scan_missing_services"],
        true,
      ),
    ).toEqual(["done", "done", "active", "todo", "todo"]);
    expect(
      planStepStates(
        [
          "import_source_exports",
          "compute_skdn",
          "scan_missing_services",
          "propose_home_visit_queue",
          "draft_reminder_message",
          "request_midwife_approval",
        ],
        false,
      ),
    ).toEqual(["done", "done", "done", "done", "done"]);
  });
});

describe("indikator mode dan teks jujur", () => {
  test("LLM dan fallback deterministik keduanya terlihat jelas", () => {
    const llm = agentModeInfo("LLM");
    expect(llm.label).toBe("Mode AI aktif");
    expect(llm.tone).toBe("llm");
    expect(llm.description).toContain("menunggu persetujuan bidan");

    const fallback = agentModeInfo("DETERMINISTIC_FALLBACK");
    expect(fallback.label).toBe("Mode aturan tetap aktif");
    expect(fallback.description).toContain("Ketahanan sistem");
    expect(fallback.description).not.toContain("gagal");

    expect(agentModeInfo(null).label).toBe("Mode belum tercatat");
  });

  test("label simulasi persis kontrak, long dash dan kode teknis dirapikan", () => {
    expect(displayText(EFFICIENCY_SIMULATION_LABEL)).toBe(
      EFFICIENCY_SIMULATION_LABEL,
    );
    expect(displayText("Anak belum ditimbang — perlu cek")).toBe(
      "Anak belum ditimbang: perlu cek",
    );
    expect(displayAssumption("Parameter minutesPerVisit dapat diatur")).toBe(
      "Parameter menit per kunjungan dapat diatur",
    );
  });
});

describe("jejak tool yang aman dibaca bidan", () => {
  test("argumen teredaksi diterjemahkan tanpa kode register atau PII", () => {
    expect(
      formatToolArguments({
        period: "2026-11",
        proposed: 4,
        child_aliases: "BAL-001,BAL-002",
        follow_up_reason: "TIDAK_DITIMBANG",
      }),
    ).toEqual([
      { label: "Periode", value: "November 2026" },
      { label: "Jumlah usulan", value: "4" },
      { label: "Anak diusulkan", value: "2 anak" },
      { label: "Alasan tindak lanjut", value: "Tidak ditimbang bulan ini" },
    ]);
    expect(
      formatToolArguments({
        child_alias: "BAL-001",
        mother_phone: "628111222333",
        nik: "123456789",
      }),
    ).toEqual([]);
    expect(formatToolArguments("json rusak")).toEqual([]);
  });

  test("tool aksi propose dan draft tampil dengan argumen serta hasil ringkas", () => {
    const propose = toToolTraceEntry(
      {
        tool_name: "propose_home_visit_queue",
        step_no: 4,
        input_redacted: JSON.stringify({
          period: "2026-11",
          proposed: 3,
          child_aliases: "BAL-001,BAL-002",
        }),
        step: {
          title: "Antrean kunjungan diusulkan",
          description: "Server memvalidasi alias, skor, alasan, dan kapasitas.",
          facts: [
            { label: "Anak diusulkan", value: 3 },
            { label: "Status antrean", value: "Menunggu persetujuan bidan" },
          ],
        },
      },
      3,
    );
    expect(propose.toolLabel).toBe(TOOL_NAME_LABEL.propose_home_visit_queue);
    expect(propose.planStepId).toBe("build-queue");
    expect(propose.args.map((a) => a.value)).toEqual([
      "November 2026",
      "3",
      "2 anak",
    ]);
    expect(propose.facts).toHaveLength(2);
    expect(JSON.stringify(propose)).not.toContain("BAL-001");

    const draft = toToolTraceEntry(
      {
        tool_name: "draft_reminder_message",
        step_no: 5,
        input_redacted: JSON.stringify({
          period: "2026-11",
          child_alias: "BAL-001",
          follow_up_reason: "IMUNISASI",
        }),
        step: {
          title: "Draf pengingat disusun",
          description: "Teks draf disusun server tanpa data pribadi.",
          facts: [{ label: "Draf disiapkan", value: 2 }],
        },
      },
      4,
    );
    expect(toolLabelFor("draft_reminder_message")).toBe(
      TOOL_NAME_LABEL.draft_reminder_message,
    );
    expect(draft.planStepId).toBe("draft-reminders");
    expect(draft.args.map((a) => a.value)).toEqual([
      "November 2026",
      "Imunisasi",
    ]);
    expect(draft.facts[0]).toEqual({
      label: "Draf disiapkan",
      value: "2",
    });
  });

  test("chip bukti memakai bahasa bidan", () => {
    expect(
      evidenceChipLabels([
        "ABSENT_CURRENT",
        "IMMUNIZATION_DUE",
        "WEIGHT_NOT_UP",
      ]),
    ).toEqual([
      "Tidak ditimbang bulan ini",
      "Imunisasi jatuh tempo",
      "BB tidak naik",
    ]);
    expect(evidenceChipLabels([])).toEqual([]);
  });
});

describe("tampilan draf pengingat dari tugas", () => {
  const baseTask = {
    id: "task-1",
    child_alias: "BAL-001",
    child_name: "Citra",
    priority_score: 70,
    status: "PENDING_MIDWIFE_APPROVAL",
    reminder_draft: "Yuk bawa anak ke posyandu bulan ini.",
    reminder_follow_up_reason: "TIDAK_DITIMBANG",
    reminder_draft_status: "PENDING_MIDWIFE_APPROVAL",
    reminder_draft_source: "DETERMINISTIC_FALLBACK",
  };

  test("hanya tugas berdraf yang masuk daftar tinjauan", () => {
    expect(
      draftCandidateTasks([
        baseTask,
        { ...baseTask, id: "task-2", reminder_draft_status: null },
      ]),
    ).toHaveLength(1);
  });

  test("status tertunda, disetujui, dan ditolak tampil jujur", () => {
    const pending = draftViewFromTask(baseTask);
    expect(pending?.status).toBe("Menunggu persetujuan bidan");
    expect(pending?.pengiriman).toContain("belum ada pesan masuk outbox");
    expect(canReviewDraft(pending)).toBe(true);

    const rejected = draftViewFromTask({
      ...baseTask,
      status: "DRAFT",
      reminder_draft_status: "REJECTED",
      reminder_rejected_reason: "Sudah ada jadwal lain",
    });
    expect(rejected?.status).toBe("Ditolak bidan");
    expect(rejected?.alasan_penolakan).toBe("Sudah ada jadwal lain");
    expect(canReviewDraft(rejected)).toBe(false);

    const approved = draftViewFromTask({
      ...baseTask,
      status: "APPROVED",
      reminder_draft_status: "APPROVED",
    });
    expect(approved?.status).toBe("Disetujui bidan");
    expect(canReviewDraft(approved)).toBe(false);
    expect(draftViewFromTask({ id: "x" })).toBeNull();
  });
});

describe("cascade stylesheet", () => {
  test("urutan @import asli dipertahankan, stylesheet baru di akhir", () => {
    const css = readFileSync("src/client/styles.css", "utf8");
    const imports = css
      .split("\n")
      .filter((line) => line.startsWith("@import "))
      .map((line) => line.slice(line.indexOf('"') + 1, line.lastIndexOf('"')));
    expect(imports).toEqual([
      "./styles/base.css",
      "./styles/shell.css",
      "./features/bidan/shell/styles/dashboard.css",
      "./features/bidan/visits/styles/dashboard-tasks.css",
      "./features/bidan/settings/styles/dashboard-profile.css",
      "./styles/controls.css",
      "./features/auth/styles/controls-login.css",
      "./features/auth/styles/controls-login-demo.css",
      "./styles/controls-alerts.css",
      "./features/kader/today/styles/kader.css",
      "./features/kader/today/styles/kader-today.css",
      "./features/bidan/agent-trace/styles/agent.css",
      "./features/bidan/agent-trace/styles/agent-status.css",
      "./features/bidan/agent-trace/styles/agent-page.css",
      "./features/bidan/agent-trace/styles/agent-breakdown.css",
      "./features/bidan/eval/styles/agent-evaluasi.css",
      "./features/bidan/import/styles/agent-impor.css",
      "./styles/avatar.css",
      "./styles/onboarding.css",
      "./features/ibu-monitor/styles/monitor.css",
      "./features/vaksin/styles/vaksin.css",
      "./features/referrals/styles/stepper.css",
      "./styles/responsive.css",
      "./styles/overlays.css",
      "./styles/error.css",
      "./styles/feedback.css",
      "./features/bidan/visits/styles/whatsapp.css",
      "./features/panduan/styles/panduan.css",
      "./components/agentMode/styles/agent-mode.css",
      "./features/bidan/agent-trace/styles/agent-demo.css",
    ]);
  });
});
