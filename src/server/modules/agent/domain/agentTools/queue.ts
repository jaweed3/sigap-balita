import type { CapacityQueueSummary, ScanFlag } from "@shared/types";
import { buildCapacityQueue } from "@server/modules/agent/domain/capacityQueue";
import type { AgentToolDataset } from "./definitions";
import { scanTriage } from "./scanning";

/** Batas usulan per panggilan, mengikuti batas tampilan scan_missing_services. */
const MAX_PROPOSALS = 50;

export type ProposalRejectionCode =
  | "INVALID_ITEM"
  | "UNKNOWN_ALIAS"
  | "NEEDS_VERIFICATION"
  | "NOT_FLAGGED"
  | "BGM_ONLY"
  | "DUPLICATE_ALIAS";

export interface ProposedQueueItem {
  queue_position: number;
  child_alias: string;
  rt_rw: string;
  kader_user_id: string | null;
  kader_label: string | null;
  priority_score: number;
  codes: string[];
  reasons: string[];
  /** Alasan urutan dan kapasitas dalam bahasa bidan, dihitung server. */
  alasan_urutan: string;
  needs_midwife_review: boolean;
  status: "PENDING_MIDWIFE_APPROVAL";
}

export interface RejectedProposalItem {
  /** Hanya diisi untuk alias kanonis dari dataset, agar input bebas PII tidak dipantulkan. */
  child_alias?: string;
  code: ProposalRejectionCode;
  reason: string;
}

/** Ringkasan ringkas satu anak di daftar tunggu untuk tool LLM; kontrak lengkap ada di CapacityQueue. */
export interface WaitlistSummaryItem {
  queue_position: number;
  child_alias: string;
  rt_rw: string;
  priority_score: number;
  reason: string;
  status: "WAITLISTED_NO_TASK";
}

export interface QueueProposal {
  period: string;
  status: "PENDING_MIDWIFE_APPROVAL";
  total_flagged: number;
  /** Antrean aktif yang muat kapasitas dan lolos validasi usulan. */
  queue: ProposedQueueItem[];
  /** Overflow terprioritas; tidak ada tugas aktif sampai kapasitas dibuka atau bidan menyetujui. */
  waitlist: WaitlistSummaryItem[];
  capacity_summary: CapacityQueueSummary;
  rejected: RejectedProposalItem[];
  notes: string[];
}

const REJECTION_REASON: Record<ProposalRejectionCode, string> = {
  INVALID_ITEM: "Item tidak memuat child_alias berupa teks.",
  UNKNOWN_ALIAS: "Alias tidak ditemukan di register posyandu ini.",
  NEEDS_VERIFICATION:
    "Data register perlu diverifikasi bidan lebih dulu; lihat daftar verifikasi data pada hasil scan.",
  NOT_FLAGGED: "Anak tidak terflag pada scan kanonis untuk periode ini.",
  BGM_ONLY:
    "Hanya penanda BGM dari sumber, ditangani sebagai kandidat review bidan, bukan antrean kunjungan.",
  DUPLICATE_ALIAS: "Alias sudah diusulkan sebelumnya pada panggilan ini.",
};

/**
 * Validasi usulan antrean kunjungan dari model terhadap scan kanonis server.
 * Murni domain tanpa DB: alias diterima hanya bila ada di dataset dan terflag
 * untuk periode run, sedangkan skor, alasan, dan urutan final seluruhnya
 * berasal dari server. Hasilnya tetap berstatus PENDING_MIDWIFE_APPROVAL,
 * tanpa efek samping apa pun.
 */
export function proposeHomeVisitQueue(
  ds: AgentToolDataset,
  args: Record<string, unknown>,
  period: string,
): QueueProposal {
  const triage = scanTriage(ds, period);
  const flags = triage.needs_visit_flags;
  const verificationIds = new Set(
    triage.needs_verification_items.map((v) => v.child_id),
  );
  const canonicalFlagIndex = new Map(flags.map((f, i) => [f.child_id, i]));
  const flagByChild = new Map(flags.map((f) => [f.child_id, f]));
  const childByAlias = new Map(
    ds.children.map((c) => [c.child_alias.trim().toLowerCase(), c]),
  );
  // Kapasitas selalu dihitung server atas seluruh flag kanonis, bukan hanya
  // alias yang diusulkan model, agar usulan risiko rendah tidak bisa
  // mendesakkan anak risiko tertinggi ke daftar tunggu.
  const capacity = buildCapacityQueue({
    period,
    flags,
    children: ds.children,
    kaderAssignments: ds.kaderAssignments,
    capacityPerKader: ds.scanConfig?.weeklyVisitCapacityPerKader,
  });
  const slotByAlias = new Map(
    [...capacity.active_queue, ...capacity.waitlist].map((item) => [
      item.child_alias,
      item,
    ]),
  );
  const notes: string[] = [];
  const rejected: RejectedProposalItem[] = [];
  const accepted: { child_alias: string; rt_rw: string; flag: ScanFlag }[] = [];
  const seen = new Set<string>();

  if (typeof args.period === "string" && args.period !== period) {
    notes.push(`Periode dikunci server ke ${period}.`);
  }

  const items = Array.isArray(args.items)
    ? args.items.slice(0, MAX_PROPOSALS)
    : [];
  if (!Array.isArray(args.items)) {
    notes.push(
      "Argumen items harus berupa daftar usulan; tidak ada yang diproses.",
    );
  } else if (args.items.length > MAX_PROPOSALS) {
    notes.push(`Maksimal ${MAX_PROPOSALS} usulan diproses per panggilan.`);
  }

  let hasModelReason = false;
  for (const item of items) {
    const rawAlias =
      item && typeof item === "object" && "child_alias" in item
        ? (item as { child_alias?: unknown }).child_alias
        : undefined;
    if (
      item &&
      typeof item === "object" &&
      "reason" in item &&
      typeof (item as { reason?: unknown }).reason === "string" &&
      (item as { reason: string }).reason.trim().length > 0
    ) {
      hasModelReason = true;
    }
    if (typeof rawAlias !== "string" || rawAlias.trim() === "") {
      rejected.push({
        code: "INVALID_ITEM",
        reason: REJECTION_REASON.INVALID_ITEM,
      });
      continue;
    }

    const child = childByAlias.get(rawAlias.trim().toLowerCase());
    if (!child) {
      rejected.push({
        code: "UNKNOWN_ALIAS",
        reason: REJECTION_REASON.UNKNOWN_ALIAS,
      });
      continue;
    }
    if (seen.has(child.id)) {
      rejected.push({
        child_alias: child.child_alias,
        code: "DUPLICATE_ALIAS",
        reason: REJECTION_REASON.DUPLICATE_ALIAS,
      });
      continue;
    }
    if (verificationIds.has(child.id)) {
      rejected.push({
        child_alias: child.child_alias,
        code: "NEEDS_VERIFICATION",
        reason: REJECTION_REASON.NEEDS_VERIFICATION,
      });
      continue;
    }
    const flag = flagByChild.get(child.id);
    if (!flag) {
      rejected.push({
        child_alias: child.child_alias,
        code: "NOT_FLAGGED",
        reason: REJECTION_REASON.NOT_FLAGGED,
      });
      continue;
    }
    if (flag.codes.every((c) => c === "SOURCE_MARKER_BGM")) {
      rejected.push({
        child_alias: child.child_alias,
        code: "BGM_ONLY",
        reason: REJECTION_REASON.BGM_ONLY,
      });
      continue;
    }
    seen.add(child.id);
    accepted.push({ child_alias: child.child_alias, rt_rw: child.rt_rw, flag });
  }

  // Urutan akhir mengikuti skor kanonis server, bukan urutan yang dikirim model.
  accepted.sort(
    (a, b) =>
      (canonicalFlagIndex.get(a.flag.child_id) ?? 0) -
      (canonicalFlagIndex.get(b.flag.child_id) ?? 0),
  );

  if (hasModelReason) {
    notes.push(
      "Alasan model diabaikan; skor dan alasan final memakai scan kanonis server.",
    );
  }
  if (rejected.length > 0) {
    notes.push(
      `${rejected.length} usulan ditolak (alias tak dikenal, perlu verifikasi data, BGM saja, tidak terflag, atau duplikat).`,
    );
  }
  notes.push(
    "Antrean usulan menunggu persetujuan bidan; belum ada tugas aktif atau pesan terkirim.",
  );
  notes.push(
    `Kapasitas ${capacity.summary.capacity_per_kader} kunjungan per kader: ${capacity.summary.active_count} muat antrean aktif, ${capacity.summary.waitlist_count} masuk daftar tunggu terprioritas tanpa tugas aktif.`,
  );
  // Batas kontrak 529/530/533: `queue` tetap berisi seluruh alias kanonis yang
  // valid untuk review bidan, sedangkan pemisahan aktif/waitlist ada pada
  // `capacity_summary` dan `waitlist` (kontrak CapacityQueue di /summary).
  notes.push(
    "Pemisahan antrean aktif dan daftar tunggu memakai capacity_queue pada hasil scan; bidan menyetujui dalam batas kapasitas, tanpa dispatch otomatis.",
  );

  return {
    period,
    status: "PENDING_MIDWIFE_APPROVAL",
    total_flagged: flags.length,
    queue: accepted.map((entry) => {
      const slot = slotByAlias.get(entry.child_alias);
      return {
        queue_position: slot?.queue_position ?? 0,
        child_alias: entry.child_alias,
        rt_rw: entry.rt_rw,
        kader_user_id: slot?.kader_user_id ?? null,
        kader_label: slot?.kader_label ?? null,
        priority_score: entry.flag.priority_score,
        codes: [...entry.flag.codes],
        reasons: [...entry.flag.reasons],
        alasan_urutan: slot?.reason ?? "",
        needs_midwife_review: entry.flag.needs_midwife_review,
        status: "PENDING_MIDWIFE_APPROVAL" as const,
      };
    }),
    waitlist: capacity.waitlist.map((item) => ({
      queue_position: item.queue_position,
      child_alias: item.child_alias,
      rt_rw: item.rt_rw,
      priority_score: item.priority_score,
      reason: item.reason,
      status: "WAITLISTED_NO_TASK" as const,
    })),
    capacity_summary: capacity.summary,
    rejected,
    notes,
  };
}
