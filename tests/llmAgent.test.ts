import { describe, expect, test } from "bun:test";
import {
  LlmAgentOrchestrator,
  runAgentToolLoop,
  type ChatFn,
} from "@server/modules/agent/service/llmAgentService";
import type { AgentOrchestrator } from "@server/ports/agent";
import {
  computeSkdnTool,
  scanAll,
  type AgentToolDataset,
} from "@server/modules/agent/domain/agentTools";
import type {
  ChildInput,
  ImmunizationInput,
  MeasurementInput,
} from "@shared/types";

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
  ): MeasurementInput => ({
    child_id,
    measured_date: `${period}-15`,
    period_label: period,
    weight_kg: weight,
    status_marker_from_source: null,
  });
  return {
    children: [
      child("A", "BAL-001", "2023-01-08", "RT 01/RW 05"),
      child("B", "BAL-002", "2025-01-09", "RT 02/RW 05"),
    ],
    measurements: [
      meas("A", "2026-09", 9.5),
      meas("B", "2026-09", 12.0),
      meas("B", "2026-10", 12.0),
      meas("B", "2026-11", 11.9),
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
      { kader_user_id: "K1", kader_label: "Kader Satu", rt_rw: "RT 02/RW 05" },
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

function topAliasFromScan(messages: unknown[]): string {
  for (const m of messages as any[]) {
    if (
      m?.role === "tool" &&
      typeof m.content === "string" &&
      m.content.includes("total_flagged")
    ) {
      return JSON.parse(m.content).shown[0].child_alias;
    }
  }
  throw new Error("hasil scan belum ada di pesan");
}

describe("runAgentToolLoop", () => {
  test("alur use case penuh: overview → SKDN+scan → riwayat → brief → cakupan → narasi", async () => {
    const ds = dataset();
    let step = 0;
    const seen: string[][] = [];
    const callChat: ChatFn = async (messages) => {
      seen.push((messages as any[]).map((m) => JSON.stringify(m)));
      step++;
      switch (step) {
        case 1:
          return toolResp([["get_register_overview", { period: PERIOD }]]);
        case 2:
          return toolResp([
            ["compute_skdn", { period: PERIOD }],
            ["scan_missing_services", { period: PERIOD }],
          ]);
        case 3:
          return toolResp([
            [
              "get_child_history",
              { child_alias: topAliasFromScan(messages), period: PERIOD },
            ],
          ]);
        case 4:
          return toolResp([
            [
              "draft_household_brief",
              { child_alias: topAliasFromScan(messages), period: PERIOD },
            ],
          ]);
        case 5:
          return toolResp([
            ["get_coverage_by_rt", { period: PERIOD }],
            ["get_kader_workload", {}],
          ]);
        default: {
          const alias = topAliasFromScan(messages);
          return textResp(
            `SKDN periode ini tercatat. Anak prioritas ${alias} perlu dikunjungi kader minggu ini, juga terflag (BAL-001, BAL-002) di RT lain.`,
          );
        }
      }
    };

    const r = await runAgentToolLoop({
      dataset: ds,
      period: PERIOD,
      callChat,
      modelLabel: "fake-model",
    });

    expect(r.summary).toEqual(computeSkdnTool(ds, PERIOD));
    expect(r.flags).toEqual(scanAll(ds, PERIOD)); // kanonis penuh, bukan saringan model
    const names = r.steps.map((s) => s.name);
    expect(names).toEqual([
      "import_source_exports",
      "get_register_overview",
      "compute_skdn",
      "scan_missing_services",
      "get_child_history",
      "draft_household_brief",
      "get_coverage_by_rt",
      "get_kader_workload",
      "llm_orchestration",
    ]);
    // Narasi tetap disimpan, tapi kode register tidak boleh bocor ke teks untuk bidan.
    expect(r.narrative).toContain("balita terflag perlu dikunjungi");
    expect(r.narrative).toContain("(beberapa balita terflag)");
    expect(r.narrative).not.toContain("BAL-");
    // Hasil tool benar-benar dikembalikan ke model sebagai pesan tool.
    expect(seen.flat().join("\n")).toContain("total_flagged");
  });

  test("berhenti sebelum tool inti → diingatkan, bukan langsung menyerah", async () => {
    let step = 0;
    const seen: string[][] = [];
    const callChat: ChatFn = async (messages) => {
      seen.push((messages as any[]).map((m) => JSON.stringify(m)));
      step++;
      if (step === 1) return textResp("Sudah selesai, tidak perlu tools.");
      if (step === 2)
        return toolResp([
          ["compute_skdn", { period: PERIOD }],
          ["scan_missing_services", { period: PERIOD }],
        ]);
      return textResp("Ringkasan untuk bidan.");
    };
    const r = await runAgentToolLoop({
      dataset: dataset(),
      period: PERIOD,
      callChat,
      maxIterations: 5,
    });
    expect(r.flags.length).toBeGreaterThan(0);
    expect(seen.flat().join("\n")).toContain("belum memanggil tool wajib");
  });

  test("tool tak dikenal dan anak tak ditemukan → error dikembalikan ke model, run pulih", async () => {
    let step = 0;
    const seen: string[][] = [];
    const callChat: ChatFn = async (messages) => {
      seen.push((messages as any[]).map((m) => JSON.stringify(m)));
      step++;
      if (step === 1)
        return toolResp([
          ["hapus_semua_data", {}],
          ["get_child_history", { child_alias: "BAL-999", period: PERIOD }],
        ]);
      if (step === 2)
        return toolResp([
          ["compute_skdn", { period: PERIOD }],
          ["scan_missing_services", { period: PERIOD }],
        ]);
      return textResp("Ringkasan untuk bidan.");
    };
    const r = await runAgentToolLoop({
      dataset: dataset(),
      period: PERIOD,
      callChat,
      maxIterations: 5,
    });
    expect(r.flags.length).toBeGreaterThan(0);
    const joined = seen.flat().join("\n");
    expect(joined).toContain("Tool tidak dikenal");
    expect(joined).toContain("tidak ditemukan");
    expect(r.steps.map((s) => s.name)).not.toContain("hapus_semua_data");
  });

  test("tidak pernah memanggil tool inti sampai batas iterasi → gagal (fallback di level service)", async () => {
    const callChat: ChatFn = async () => textResp("langsung simpulkan saja");
    await expect(
      runAgentToolLoop({
        dataset: dataset(),
        period: PERIOD,
        callChat,
        maxIterations: 3,
      }),
    ).rejects.toThrow(/tool inti/);
  });

  test("propose_home_visit_queue tampil di jejak, hasil pending, flag kanonis tak berubah", async () => {
    const ds = dataset();
    const seen: any[][] = [];
    let step = 0;
    const callChat: ChatFn = async (messages) => {
      seen.push(messages as any[]);
      step++;
      if (step === 1)
        return toolResp([
          ["compute_skdn", { period: PERIOD }],
          ["scan_missing_services", { period: PERIOD }],
        ]);
      if (step === 2)
        return toolResp([
          [
            "propose_home_visit_queue",
            {
              period: PERIOD,
              items: [
                { child_alias: "BAL-002", reason: "Karangan model" },
                { child_alias: "BAL-002" },
                { child_alias: "BAL-999" },
                { child_alias: "BAL-001" },
              ],
            },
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
    expect(r.flags).toEqual(scanAll(ds, PERIOD));
    const proposeStep = r.steps.find(
      (s) => s.name === "propose_home_visit_queue",
    );
    expect(proposeStep?.input).toEqual({
      period: PERIOD,
      proposed: 4,
      child_aliases: "BAL-001,BAL-002",
    });
    expect(proposeStep?.output).toEqual({
      period: PERIOD,
      accepted: 2,
      rejected: 2,
      status: "PENDING_MIDWIFE_APPROVAL",
    });
    const proposalMessage = seen[2].find(
      (m: any) => m.role === "tool" && m.content.includes('"queue"'),
    );
    if (!proposalMessage)
      throw new Error("hasil propose tidak dikembalikan ke model");
    const proposal = JSON.parse(proposalMessage.content);
    expect(proposal.queue.map((q: any) => q.child_alias)).toEqual([
      "BAL-001",
      "BAL-002",
    ]);
    expect(proposal.rejected.map((x: any) => x.code)).toEqual([
      "DUPLICATE_ALIAS",
      "UNKNOWN_ALIAS",
    ]);
    expect(proposalMessage.content).not.toContain("Karangan model");
  });

  test("tanpa konfigurasi LLM, orkestrator memakai fallback deterministik", async () => {
    const ds = dataset();
    let fallbackCalls = 0;
    const fallback: AgentOrchestrator = {
      async runScan(input) {
        fallbackCalls++;
        return {
          cycleId: "cycle-1",
          agentRunId: "run-1",
          mode: "DETERMINISTIC_FALLBACK",
          flags: scanAll(ds, input.period),
          verification: [],
          summary: computeSkdnTool(ds, input.period),
        };
      },
    };
    const result = await new LlmAgentOrchestrator(null, fallback).runScan({
      posyanduId: "P1",
      importRunId: "I1",
      period: PERIOD,
      triggeredByUserId: "U1",
    });
    expect(fallbackCalls).toBe(1);
    expect(result.mode).toBe("DETERMINISTIC_FALLBACK");
    expect(result.flags).toEqual(scanAll(ds, PERIOD));
  });
});
