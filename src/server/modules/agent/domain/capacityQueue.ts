import type {
  CapacityQueue,
  CapacityQueueItem,
  CapacityQueueSummary,
  CapacityRtGroup,
  ChildInput,
  ScanFlag,
} from "@shared/types";
import { DEFAULT_SCAN_CONFIG } from "@server/modules/settings/domain/bidanSettings";
import { FLAG_CODE_LABEL } from "@server/modules/agent/domain/agentTrace";

/**
 * Antrean kunjungan sadar kapasitas (UNIDA-532). Domain murni tanpa DB/LLM:
 * memakai flag kanonis jalur perlu kunjungan (hasil UNIDA-533) dan aturan skor
 * yang sudah ada di scan.ts tanpa mengubahnya.
 *
 * Bawaan kapasitas adalah `DEFAULT_SCAN_CONFIG.weeklyVisitCapacityPerKader`
 * (6 kunjungan per kader per minggu), dapat diatur bidan lewat
 * `scan_config.weekly_visit_capacity_per_kader` (rentang 1-50) atau sebagai
 * parameter `capacityPerKader` pada pemanggil domain (0 = kapasitas ditutup).
 *
 * Pembagian slot menelusuri kandidat dari skor tertinggi ke terendah secara
 * global, lalu memeriksa sisa kapasitas kader wilayahnya. Akibatnya anak
 * risiko tertinggi tidak pernah kalah dari risiko lebih rendah hanya karena
 * kapasitas. Bila data penugasan kader belum ada, asumsinya satu kader per RT
 * dengan kapasitas `capacityPerKader` per RT, dan kader ditetapkan bidan saat
 * persetujuan.
 */
export interface CapacityKaderAssignment {
  kader_user_id: string;
  kader_label?: string | null;
  rt_rw: string;
}

export interface CapacityQueueInput {
  period: string;
  /** Flag jalur perlu kunjungan kanonis, bukan jalur verifikasi data. */
  flags: ScanFlag[];
  children: Pick<ChildInput, "id" | "child_alias" | "rt_rw">[];
  kaderAssignments?: CapacityKaderAssignment[];
  /** Kapasitas per kader; default 6 dari pengaturan bidan. */
  capacityPerKader?: number;
}

interface KaderSlot {
  kader_user_id: string;
  kader_label: string | null;
  capacity: number;
  used: number;
}

function resolveCapacity(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return DEFAULT_SCAN_CONFIG.weeklyVisitCapacityPerKader;
  }
  return Math.max(0, Math.floor(value));
}

function tidyText(text: string): string {
  return text
    .replace(/\s*[—–]\s*/g, ": ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildKaderSlots(
  assignments: CapacityKaderAssignment[],
  capacityPerKader: number,
): {
  slots: Map<string, KaderSlot>;
  rtToKader: Map<string, string>;
} {
  const slots = new Map<string, KaderSlot>();
  const rtToKader = new Map<string, string>();
  for (const a of assignments) {
    if (!a.kader_user_id || !a.rt_rw) continue;
    const slot = slots.get(a.kader_user_id) ?? {
      kader_user_id: a.kader_user_id,
      kader_label: a.kader_label ?? null,
      capacity: capacityPerKader,
      used: 0,
    };
    slots.set(a.kader_user_id, slot);
    if (!rtToKader.has(a.rt_rw)) rtToKader.set(a.rt_rw, a.kader_user_id);
  }
  return { slots, rtToKader };
}

/** Alasan urutan satu anak: posisi, skor, kode flag, dan keputusan kapasitasnya. */
function composeOrderReason(input: {
  position: number;
  flag: ScanFlag;
  rt_rw: string;
  active: boolean;
  kaderLabel: string | null;
  used: number;
  capacity: number;
}): string {
  const { position, flag, rt_rw, active, kaderLabel, used, capacity } = input;
  const labels = flag.codes
    .map((code) => tidyText(FLAG_CODE_LABEL[code] ?? code))
    .join(", ");
  const kader = kaderLabel ?? `RT ${rt_rw}`;
  const placement = active
    ? `muat kapasitas ${kader} (${used} dari ${capacity} kunjungan)`
    : capacity === 0
      ? `kapasitas ${kader} masih 0, belum dibuatkan tugas aktif, menunggu kapasitas dibuka atau persetujuan bidan`
      : `kapasitas ${kader} penuh (${used} dari ${capacity}), belum dibuatkan tugas aktif, menunggu kapasitas dibuka atau persetujuan bidan`;
  return `Urutan ${position} di ${rt_rw}, skor ${flag.priority_score} (${labels}): ${placement}.`;
}

function composeNotes(input: {
  capacityPerKader: number;
  activeCount: number;
  waitlistCount: number;
  assumption: string | null;
  multiRtKader: boolean;
}): string[] {
  const notes = [
    `Kapasitas ${input.capacityPerKader} kunjungan per kader: ${input.activeCount} anak muat antrean aktif menunggu persetujuan bidan, ${input.waitlistCount} anak masuk daftar tunggu terprioritas.`,
    "Daftar tunggu tidak dibuatkan tugas aktif sampai kapasitas dibuka atau bidan menyetujui. Anak risiko tertinggi diproses lebih dulu, sehingga tidak kalah oleh risiko rendah hanya karena kapasitas.",
  ];
  if (input.capacityPerKader === 0) {
    notes.push(
      "Kapasitas kader 0: semua anak masuk daftar tunggu dan tidak ada tugas aktif dibuat.",
    );
  }
  if (input.multiRtKader) {
    notes.push(
      "Kapasitas per kader berlaku total untuk seluruh RT yang ditugaskan ke kader itu.",
    );
  }
  if (input.assumption) notes.push(input.assumption);
  return notes;
}

function buildRtGroups(input: {
  rts: string[];
  items: CapacityQueueItem[];
  rtToKader: Map<string, string>;
  slots: Map<string, KaderSlot>;
  capacityPerKader: number;
}): CapacityRtGroup[] {
  return input.rts.map((rt_rw) => {
    const kaderId = input.rtToKader.get(rt_rw) ?? null;
    const kader = kaderId ? input.slots.get(kaderId) : null;
    const active = input.items.filter(
      (i) =>
        i.rt_rw === rt_rw && i.status === "ACTIVE_PENDING_MIDWIFE_APPROVAL",
    );
    const waitlist = input.items.filter(
      (i) => i.rt_rw === rt_rw && i.status === "WAITLISTED_NO_TASK",
    );
    return {
      rt_rw,
      kader_user_id: kaderId,
      kader_label: kader?.kader_label ?? null,
      capacity: input.capacityPerKader,
      active_count: active.length,
      waitlist_count: waitlist.length,
      active_aliases: active.map((i) => i.child_alias),
      waitlist_aliases: waitlist.map((i) => i.child_alias),
    };
  });
}

export function buildCapacityQueue(input: CapacityQueueInput): CapacityQueue {
  const capacityPerKader = resolveCapacity(input.capacityPerKader);
  const { slots, rtToKader } = buildKaderSlots(
    input.kaderAssignments ?? [],
    capacityPerKader,
  );
  const fallbackKaderId = [...slots.keys()][0] ?? null;
  const childById = new Map(input.children.map((c) => [c.id, c]));
  // Urutan kanonis sudah terurut skor tertinggi dari scan.ts; filter BGM saja
  // mengikuti aturan tugas kunjungan yang ada (BGM saja jadi rujukan bidan).
  const eligible = input.flags.filter((f) =>
    f.codes.some((c) => c !== "SOURCE_MARKER_BGM"),
  );
  const rtUsed = new Map<string, number>();
  const active_queue: CapacityQueueItem[] = [];
  const waitlist: CapacityQueueItem[] = [];

  for (const flag of eligible) {
    const child = childById.get(flag.child_id);
    const rt_rw = child?.rt_rw ?? "";
    const kaderId = rtToKader.get(rt_rw) ?? fallbackKaderId;
    const kader = kaderId ? slots.get(kaderId) : null;
    const used = kader ? kader.used : (rtUsed.get(rt_rw) ?? 0);
    const fits = used < capacityPerKader;
    const active = fits && capacityPerKader > 0;
    if (active) {
      if (kader) kader.used++;
      else rtUsed.set(rt_rw, used + 1);
    }
    const position = active ? active_queue.length + 1 : waitlist.length + 1;
    const item: CapacityQueueItem = {
      queue_position: position,
      child_alias: child?.child_alias ?? flag.child_alias,
      rt_rw,
      kader_user_id: kaderId,
      kader_label: kader?.kader_label ?? null,
      priority_score: flag.priority_score,
      codes: [...flag.codes],
      reason: composeOrderReason({
        position,
        flag,
        rt_rw,
        active,
        kaderLabel: kader?.kader_label ?? null,
        used: active ? used + 1 : used,
        capacity: capacityPerKader,
      }),
      status: active ? "ACTIVE_PENDING_MIDWIFE_APPROVAL" : "WAITLISTED_NO_TASK",
    };
    (active ? active_queue : waitlist).push(item);
  }

  const rts = [
    ...new Set(eligible.map((f) => childById.get(f.child_id)?.rt_rw ?? "")),
  ]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "id"));
  const missingRtAssignments =
    slots.size > 0 && rts.some((rt) => !rtToKader.has(rt));
  const kbLabel = fallbackKaderId
    ? (slots.get(fallbackKaderId)?.kader_label ?? fallbackKaderId)
    : null;
  const assumption =
    slots.size === 0
      ? `Data penugasan kader belum tersedia. Asumsi: satu kader per RT dengan kapasitas ${capacityPerKader} kunjungan per RT; kader ditetapkan bidan saat persetujuan.`
      : missingRtAssignments
        ? `RT tanpa penugasan kader diasumsikan dikerjakan ${kbLabel ?? "kader pertama"} dan dihitung dalam kapasitas kader itu.`
        : null;
  const rtCountByKader = new Map<string, number>();
  for (const kaderId of rtToKader.values()) {
    rtCountByKader.set(kaderId, (rtCountByKader.get(kaderId) ?? 0) + 1);
  }
  const multiRtKader = [...rtCountByKader.values()].some((n) => n > 1);
  const summary: CapacityQueueSummary = {
    capacity_per_kader: capacityPerKader,
    total_capacity:
      slots.size > 0
        ? slots.size * capacityPerKader
        : rts.length * capacityPerKader,
    eligible: eligible.length,
    active_count: active_queue.length,
    waitlist_count: waitlist.length,
    kader_count: slots.size,
    rt_count: rts.length,
    assumption,
    notes: composeNotes({
      capacityPerKader,
      activeCount: active_queue.length,
      waitlistCount: waitlist.length,
      assumption,
      multiRtKader,
    }),
  };

  return {
    period: input.period,
    active_queue,
    waitlist,
    groups_per_rt: buildRtGroups({
      rts,
      items: [...active_queue, ...waitlist],
      rtToKader,
      slots,
      capacityPerKader,
    }),
    summary,
  };
}
