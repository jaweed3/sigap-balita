import { describe, expect, test } from "bun:test";
import {
  AGENT_TOOLS,
  AGENT_TOOL_NAMES,
  draftReminderMessage,
  scanAll,
  type AgentToolDataset,
} from "@server/modules/agent/domain/agentTools";
import { describeToolCall } from "@server/modules/agent/domain/agentTrace";
import { executeAgentTool } from "@server/modules/agent/service/llmAgent/dispatch";
import {
  runAgentToolLoop,
  type ChatFn,
} from "@server/modules/agent/service/llmAgentService";
import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
} from "../src/shared/types";

const PERIOD = "2026-11";

function dataset(): AgentToolDataset {
  const child = (
    id: string,
    alias: string,
    dob: string,
    rt: string,
  ): ChildInput & { has_kia_book: number } => ({
    id,
    child_alias: alias,
    date_of_birth: dob,
    sex: "P",
    rt_rw: rt,
    status: "ACTIVE",
    has_kia_book: 1,
  });
  const meas = (
    child_id: string,
    period: string,
    weight: number,
    marker: string | null = null,
  ): MeasurementInput => ({
    child_id,
    measured_date: `${period}-15`,
    period_label: period,
    weight_kg: weight,
    status_marker_from_source: marker,
  });
  return {
    children: [
      child("A", "BAL-001", "2023-01-08", "RT 01/RW 05"),
      child("B", "BAL-002", "2025-01-09", "RT 02/RW 05"),
      child("C", "BAL-003", "2025-05-12", "RT 02/RW 05"),
      child("D", "BAL-004", "2023-11-06", "RT 03/RW 05"),
    ],
    measurements: [
      meas("A", "2026-09", 9.5),
      meas("B", "2026-09", 12.0),
      meas("B", "2026-10", 12.0),
      meas("B", "2026-11", 11.9),
      meas("C", "2026-10", 10.2),
      meas("C", "2026-11", 10.4),
      meas("D", "2026-10", 12.6),
      meas("D", "2026-11", 12.7, "BGM"),
    ],
    immunizations: [
      {
        child_id: "B",
        antigen: "MR1",
        dose_status: "MISSED",
        due_date: "2026-02-12",
      } satisfies ImmunizationInput,
    ],
    kaderAssignments: [
      { kader_user_id: "K1", kader_label: "Kader Satu", rt_rw: "RT 01/RW 05" },
    ],
  };
}

const toolResp = (calls: [string, Record<string, unknown>][]) => ({
  choices: [
    {
      finish_reason: "tool_calls",
      message: {
        role: "assistant",
        content: "",
        tool_calls: calls.map(([name, args], i) => ({
          id: `call-${i}-${name}`,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        })),
      },
    },
  ],
});
const textResp = (content: string) => ({
  choices: [{ finish_reason: "stop", message: { role: "assistant", content } }],
});

describe("draft_reminder_message (UNIDA-530)", () => {
  test("terdaftar di katalog dengan skema ketat tanpa field PII", () => {
    expect(AGENT_TOOL_NAMES).toContain("draft_reminder_message");
    const tool = AGENT_TOOLS.find(
      (t: any) => t.function.name === "draft_reminder_message",
    ) as any;
    expect(tool).toBeDefined();
    expect(tool.function.parameters.additionalProperties).toBe(false);
    expect(tool.function.parameters.required).toEqual([
      "child_alias",
      "period",
    ]);
    expect(Object.keys(tool.function.parameters.properties)).toEqual([
      "period",
      "child_alias",
      "follow_up_reason",
    ]);
    expect(tool.function.parameters.properties.follow_up_reason.enum).toContain(
      "IMUNISASI",
    );
    const propKeys = Object.keys(tool.function.parameters.properties).join(" ");
    for (const pii of [
      "child_name",
      "mother_name",
      "mother_phone",
      "nik",
      "diagnosis",
      "phone",
      "rendered_body",
    ]) {
      expect(propKeys).not.toContain(pii);
    }
  });

  test("alias terflag menghasilkan draf kanonis tanpa PII, diagnosis, janji, atau long dash", () => {
    const ds = dataset();
    const result = draftReminderMessage(
      ds,
      {
        period: "2026-10", // dikunci server
        child_alias: "bal-002",
        follow_up_reason: "IMUNISASI",
      },
      PERIOD,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("draf seharusnya diterima");
    const draft = result.draft;
    expect(draft.status).toBe("PENDING_MIDWIFE_APPROVAL");
    expect(draft.child_alias).toBe("BAL-002");
    expect(draft.period).toBe(PERIOD);
    expect(draft.follow_up_reason_label).toBe("Imunisasi sesuai jadwal");
    expect(draft.draft_body).toContain(PERIOD);
    expect(draft.draft_body).toContain("MR1");
    expect(draft.notes.join(" ")).toContain(
      `Periode dikunci server ke ${PERIOD}`,
    );
    expect(draft.notes.join(" ")).toContain("belum ada pesan terkirim");
    // Tidak ada nama, NIK, nomor telepon, alias, diagnosis, janji layanan, long dash.
    expect(draft.draft_body).not.toMatch(/BAL-|Anak |Ibu [A-Z]|628|\d{16}/);
    expect(draft.draft_body).not.toContain("—");
    expect(draft.draft_body.toLowerCase()).not.toMatch(
      /stunting|gizi buruk|bgm|diagnosis|akan datang|akan dijadwalkan|janji/,
    );
    // Alasan umum memakai seluruh kode kanonis, bukan karangan model.
    const general = draftReminderMessage(
      ds,
      { period: PERIOD, child_alias: "BAL-002" },
      PERIOD,
    );
    expect(general.ok).toBe(true);
    if (!general.ok) throw new Error("draf umum seharusnya diterima");
    expect(general.draft.draft_body).toContain("Hasil timbang terakhir");
    expect(general.draft.draft_body).toContain("MR1");
    const absent = draftReminderMessage(
      ds,
      { period: PERIOD, child_alias: "BAL-001" },
      PERIOD,
    );
    expect(absent.ok).toBe(true);
    if (!absent.ok) throw new Error("draf absen seharusnya diterima");
    expect(absent.draft.draft_body).toContain(
      "Penimbangan pada bulan ini belum tercatat",
    );
    expect(scanAll(ds, PERIOD).length).toBe(3); // tanpa efek samping
  });

  test("alias karangan, tidak terflag, BGM saja, dan alasan tak cocok ditolak", () => {
    const ds = dataset();
    const reject = (args: Record<string, unknown>) => {
      const r = draftReminderMessage(ds, args, PERIOD);
      expect(r.ok).toBe(false);
      return r.ok ? null : r.rejection.code;
    };
    expect(reject({ period: PERIOD, child_alias: "BAL-999" })).toBe(
      "UNKNOWN_ALIAS",
    );
    expect(reject({ period: PERIOD, child_alias: "Aisyah Putri" })).toBe(
      "UNKNOWN_ALIAS",
    );
    expect(reject({ period: PERIOD, child_alias: 123 })).toBe("INVALID_ALIAS");
    expect(reject({ period: PERIOD, child_alias: "BAL-003" })).toBe(
      "NOT_FLAGGED",
    );
    expect(reject({ period: PERIOD, child_alias: "BAL-004" })).toBe("BGM_ONLY");
    expect(
      reject({
        period: PERIOD,
        child_alias: "BAL-002",
        follow_up_reason: "KARANGAN_MODEL",
      }),
    ).toBe("INVALID_REASON");
    expect(
      reject({
        period: PERIOD,
        child_alias: "BAL-001",
        follow_up_reason: "IMUNISASI",
      }),
    ).toBe("REASON_NOT_FOUND");
  });

  test("dispatch mencatat langkah dan mengembalikan draf tanpa mengubah flags", () => {
    const ds = dataset();
    const flagsBefore = scanAll(ds, PERIOD);
    const steps: any[] = [];
    const out = executeAgentTool(
      "draft_reminder_message",
      "draft_reminder_message",
      { period: PERIOD, child_alias: "BAL-002" },
      { dataset: ds, period: PERIOD, steps },
    );
    expect(out.flags).toBeUndefined();
    expect(out.reminderDraft?.child_alias).toBe("BAL-002");
    expect((out.result as any).status).toBe("PENDING_MIDWIFE_APPROVAL");
    expect(steps).toHaveLength(1);
    expect(steps[0].name).toBe("draft_reminder_message");
    expect(steps[0].output.status).toBe("PENDING_MIDWIFE_APPROVAL");
    expect(scanAll(ds, PERIOD)).toEqual(flagsBefore);

    const rej = executeAgentTool(
      "draft_reminder_message",
      "draft_reminder_message",
      { period: PERIOD, child_alias: "BAL-KARANGAN" },
      { dataset: ds, period: PERIOD, steps },
    );
    expect((rej.result as any).status).toBe("DRAFT_REJECTED");
    expect(steps[1].output.code).toBe("UNKNOWN_ALIAS");
  });

  test("loop LLM mengumpulkan draf kanonis dan menolak alias karangan di jejak", async () => {
    const ds = dataset();
    let step = 0;
    const callChat: ChatFn = async () => {
      step++;
      if (step === 1)
        return toolResp([
          ["compute_skdn", { period: PERIOD }],
          ["scan_missing_services", { period: PERIOD }],
        ]);
      if (step === 2)
        return toolResp([
          [
            "draft_reminder_message",
            {
              period: PERIOD,
              child_alias: "BAL-002",
              follow_up_reason: "IMUNISASI",
            },
          ],
          [
            "draft_reminder_message",
            { period: PERIOD, child_alias: "BAL-KARANGAN" },
          ],
        ]);
      return textResp("Ringkasan untuk bidan.");
    };
    const r = await runAgentToolLoop({
      dataset: ds,
      period: PERIOD,
      callChat,
      maxIterations: 5,
    });
    expect(Object.keys(r.reminderDrafts ?? {})).toEqual(["BAL-002"]);
    expect(r.reminderDrafts?.["BAL-002"].draft_body).toContain("MR1");
    expect(
      r.steps.filter((s) => s.name === "draft_reminder_message"),
    ).toHaveLength(2);
    expect(
      r.steps.some(
        (s) =>
          s.name === "draft_reminder_message" &&
          s.output.status === "DRAFT_REJECTED",
      ),
    ).toBe(true);
    expect(r.flags).toEqual(scanAll(ds, PERIOD));
  });

  test("jejak agent menerjemahkan draft_reminder_message ke bahasa bidan", () => {
    const step = describeToolCall(
      "draft_reminder_message",
      { drafts: 2, status: "PENDING_MIDWIFE_APPROVAL" },
      { taskCount: 2, referralPending: 0 },
    );
    expect(step.title).toBe("Draf pengingat disusun");
    expect(step.description).toContain("tanpa nama");
    expect(step.description).not.toContain("—");
    expect(step.facts).toContainEqual({
      label: "Status draf",
      value: "Menunggu persetujuan bidan",
    });
    const rejected = describeToolCall(
      "draft_reminder_message",
      { status: "DRAFT_REJECTED", code: "UNKNOWN_ALIAS" },
      { taskCount: 0, referralPending: 0 },
    );
    expect(rejected.description).not.toContain("UNKNOWN_ALIAS");
    expect(rejected.facts).toContainEqual({
      label: "Hasil usulan",
      value: "Ditolak",
    });
  });
});
