import type {
  MotherBotContext,
  MotherBotImmunization,
} from "@server/modules/messages/domain/parentBot/context";
import { motherChildName } from "@server/modules/messages/domain/parentBot/context";
import { parseIsoDate } from "@server/modules/messages/domain/parentBot/dates";

export function validImmunizations(
  ctx: MotherBotContext,
): MotherBotImmunization[] {
  return (ctx.immunizations ?? []).filter((i) => {
    if (!i.antigen?.trim()) return false;
    if (!["GIVEN", "DUE", "MISSED"].includes(i.dose_status)) return false;
    if (!i.due_date) return true;
    const due = parseIsoDate(i.due_date);
    return Boolean(due && due.y >= 1900 && due.y <= 2100);
  });
}

export function immunizationText(ctx: MotherBotContext): string {
  const list = validImmunizations(ctx);
  if (list.length === 0 && (ctx.immunizations?.length ?? 0) > 0) {
    return `Imunisasi ${motherChildName(ctx)}: catatan yang terbaca tidak wajar dan tidak kami tampilkan. Silakan verifikasi ke bidan di posyandu/pustu ya.`;
  }
  const given = list.filter((i) => i.dose_status === "GIVEN").length;
  const due = list
    .filter((i) => i.dose_status === "DUE")
    .sort((a, b) =>
      String(a.due_date ?? "").localeCompare(String(b.due_date ?? "")),
    );
  const missed = list.filter((i) => i.dose_status === "MISSED");
  const lines: string[] = [
    `Imunisasi ${motherChildName(ctx)}: ${given} sudah diberikan.`,
  ];
  if (due.length > 0) {
    lines.push("Berikutnya:");
    for (const d of due.slice(0, 3)) {
      lines.push(
        `• ${d.antigen}${d.due_date ? ` — jatuh tempo ${d.due_date}` : ""}`,
      );
    }
  }
  if (missed.length > 0) {
    lines.push(
      `Terlewat: ${missed.map((m) => m.antigen).join(", ")}. Bawa Buku KIA saat ke posyandu/pustu untuk dilengkapi ya.`,
    );
  }
  if (due.length === 0 && missed.length === 0) {
    lines.push(
      "Tidak ada imunisasi yang tertunda. Tetap datang ke posyandu untuk penimbangan ya.",
    );
  }
  return lines.join("\n");
}

export function immunizationSummaryText(ctx: MotherBotContext): string {
  const list = validImmunizations(ctx);
  if (list.length === 0) {
    return (ctx.immunizations?.length ?? 0) > 0
      ? "catatan imunisasi yang terbaca tidak wajar — verifikasi ke bidan"
      : "belum ada catatan imunisasi";
  }
  const given = list.filter((i) => i.dose_status === "GIVEN").length;
  const due = list
    .filter((i) => i.dose_status === "DUE")
    .sort((a, b) =>
      String(a.due_date ?? "").localeCompare(String(b.due_date ?? "")),
    );
  const missed = list.filter((i) => i.dose_status === "MISSED");
  const parts = [`${given} sudah diberikan`];
  if (due[0]) {
    parts.push(
      `berikutnya ${due[0].antigen}${due[0].due_date ? ` (jatuh tempo ${due[0].due_date})` : ""}`,
    );
  }
  if (missed.length > 0) {
    parts.push(`terlewat: ${missed.map((m) => m.antigen).join(", ")}`);
  }
  if (due.length === 0 && missed.length === 0) {
    parts.push("tidak ada yang tertunda dari catatan");
  }
  return parts.join("; ");
}
