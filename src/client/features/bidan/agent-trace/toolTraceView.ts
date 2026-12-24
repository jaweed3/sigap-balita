import {
  FLAG_LABELS,
  humanizeCode,
  periodLabelHuman,
  TOOL_NAME_LABEL,
} from "@client/lib/format";
import { displayText } from "@client/lib/agentModeLabel";
import { planStepForTool } from "@client/features/bidan/agent-trace/agentPlan";
import { agentNodeTone } from "@client/features/bidan/agent-trace/agentNodeTone";

export interface ToolArg {
  label: string;
  value: string;
}

export interface ToolTraceEntry {
  key: string;
  stepNo: number;
  toolLabel: string;
  title: string;
  description: string;
  args: ToolArg[];
  facts: ToolArg[];
  planStepId: string | null;
  tone: string;
}

const ARG_LABELS: Record<string, string> = {
  period: "Periode",
  proposed: "Jumlah usulan",
  child_aliases: "Anak diusulkan",
  follow_up_reason: "Alasan tindak lanjut",
  reason: "Alasan",
  status: "Hasil",
};

/** Nilai status dan alasan diterjemahkan ke bahasa bidan, bukan kode mentah. */
const VALUE_LABELS: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "Menunggu persetujuan bidan",
  DRAFT_REJECTED: "Usulan ditolak",
  REJECTED: "Ditolak bidan",
  APPROVED: "Disetujui bidan",
  COMPLETED: "Selesai",
  FALLBACK_COMPLETED: "Selesai dengan aturan tetap",
  TINDAK_LANJUT_UMUM: "Pengingat layanan umum",
  TIDAK_DITIMBANG: "Tidak ditimbang bulan ini",
  BERAT_TIDAK_NAIK: "Berat tidak naik",
  IMUNISASI: "Imunisasi",
};

// Kode register (child_alias) dan data identitas tidak ditampilkan di UI bidan.
const HIDDEN_ARG = /phone|nomor|nik|nama|name|alamat|address|wa\b/i;

function humanValue(key: string, text: string): string {
  if (key === "period") return periodLabelHuman(text) || text;
  if (key === "child_aliases") {
    const count = text
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean).length;
    return count > 0 ? `${count} anak` : text;
  }
  return VALUE_LABELS[text] ?? displayText(text);
}

/** Argumen teredaksi dari server, ditampilkan sebagai pasangan label bahasa bidan. */
export function formatToolArguments(raw: unknown): ToolArg[] {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  return Object.entries(parsed as Record<string, unknown>)
    .filter(
      ([key, value]) =>
        key !== "child_alias" &&
        !HIDDEN_ARG.test(key) &&
        (typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "boolean"),
    )
    .map(([key, value]) => ({
      label: ARG_LABELS[key] ?? humanizeCode(key),
      value: humanValue(key, String(value)),
    }));
}

export function toolLabelFor(toolName: string): string {
  return TOOL_NAME_LABEL[toolName] ?? humanizeCode(toolName);
}

/** Ubah satu baris tool_calls dari /api/agent-trace jadi tampilan siap render. */
export function toToolTraceEntry(tc: any, index: number): ToolTraceEntry {
  const toolName = String(tc?.tool_name ?? "");
  const step = tc?.step ?? {};
  const facts: ToolArg[] = Array.isArray(step.facts)
    ? step.facts
        .filter((f: any) => f && f.label !== undefined && f.value !== undefined)
        .map((f: any) => ({
          label: displayText(String(f.label)),
          value: displayText(String(f.value)),
        }))
    : [];
  return {
    key: String(tc?.id ?? `${toolName}-${index}`),
    stepNo: Number(tc?.step_no ?? index + 1),
    toolLabel: toolLabelFor(toolName),
    title: displayText(step.title ?? toolLabelFor(toolName)),
    description: displayText(step.description),
    args: formatToolArguments(tc?.input_redacted),
    facts,
    planStepId: planStepForTool(toolName),
    tone: agentNodeTone(toolName),
  };
}

/** Chip bukti per anak dari kode flag kanonis, tanpa kode teknis mentah. */
export function evidenceChipLabels(
  codes: readonly string[] | undefined,
): string[] {
  return (codes ?? [])
    .map((code) => FLAG_LABELS[code] ?? humanizeCode(code))
    .filter(Boolean);
}
