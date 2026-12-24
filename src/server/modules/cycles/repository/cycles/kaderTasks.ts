import { db, json } from "@server/infrastructure/db";

export interface ReminderDraftFields {
  reminder_draft?: string | null;
  reminder_follow_up_reason?: string | null;
  reminder_draft_status?: string | null;
  reminder_draft_source?: string | null;
  reminder_draft_edited_by?: string | null;
  reminder_draft_edited_at?: string | null;
  reminder_rejected_reason?: string | null;
}

export function insertTask(
  t: {
    id: string;
    posyandu_id: string;
    cycle_id: string;
    child_id: string;
    assigned_kader_id: string;
    reason_flags: unknown;
    priority_score: number;
    status: string;
    created_at: string;
    updated_at: string;
    /** Opsional — dipakai carry-over keputusan bidan antar-pindaian (UJI-01). */
    approved_by?: string | null;
    approved_at?: string | null;
    postponement_reason?: string | null;
  } & ReminderDraftFields,
): void {
  const draftCols: (keyof ReminderDraftFields)[] = [
    "reminder_draft",
    "reminder_follow_up_reason",
    "reminder_draft_status",
    "reminder_draft_source",
    "reminder_draft_edited_by",
    "reminder_draft_edited_at",
    "reminder_rejected_reason",
  ];
  const cols = [
    "id",
    "posyandu_id",
    "cycle_id",
    "child_id",
    "assigned_kader_id",
    "reason_flags",
    "priority_score",
    "status",
    "created_at",
    "updated_at",
    "approved_by",
    "approved_at",
    "postponement_reason",
    ...draftCols,
  ];
  db.query(
    `INSERT INTO visit_tasks (${cols.join(", ")})
     VALUES (${cols.map(() => "?").join(", ")})`,
  ).run(
    t.id,
    t.posyandu_id,
    t.cycle_id,
    t.child_id,
    t.assigned_kader_id,
    json(t.reason_flags),
    t.priority_score,
    t.status,
    t.created_at,
    t.updated_at,
    t.approved_by ?? null,
    t.approved_at ?? null,
    t.postponement_reason ?? null,
    ...draftCols.map((c) => t[c] ?? null),
  );
}

export function listTasksForCycle(cycleId: string): any[] {
  return db
    .query(
      `
    SELECT t.*, c.child_alias, c.child_name, c.sex, c.rt_rw, c.mother_name, c.date_of_birth,
           u.display_name AS kader_label
    FROM visit_tasks t
    JOIN children c ON c.id = t.child_id
    JOIN users u ON u.id = t.assigned_kader_id
    WHERE t.cycle_id = ? ORDER BY t.priority_score DESC`,
    )
    .all(cycleId) as any[];
}

/**
 * Status tugas yang masih "hidup" di tangan kader. Carry-over pindaian
 * (scanRun) tidak pernah menduplikasi status ini ke siklus baru, jadi
 * menariknya dari siklus lama tidak menghasilkan baris ganda.
 */
export const ACTIVE_TASK_STATUSES = [
  "ASSIGNED",
  "IN_PROGRESS",
  "ESCALATED",
  "RESCHEDULED",
] as const;

/**
 * Tugas aktif dari siklus selain siklus terakhir. Kader sudah melihatnya
 * lewat scope "latest" di listKaderTasks; bidan kehilangan pandangan
 * begitu pindai ulang membuat siklus baru. Baris membawa label periode
 * siklus asalnya agar UI bisa menjelaskan kenapa tugas ini muncul.
 */
export function listActiveTasksFromOlderCycles(
  posyanduId: string,
  latestCycleId: string | null,
): any[] {
  return db
    .query(
      `
    SELECT t.*, c.child_alias, c.child_name, c.sex, c.rt_rw, c.mother_name, c.date_of_birth,
           u.display_name AS kader_label,
           sc.period_label AS cycle_period_label, sc.status AS cycle_status
    FROM visit_tasks t
    JOIN children c ON c.id = t.child_id
    JOIN users u ON u.id = t.assigned_kader_id
    JOIN scan_cycles sc ON sc.id = t.cycle_id
    WHERE t.posyandu_id = ?
      AND t.cycle_id <> ?
      AND t.status IN (${ACTIVE_TASK_STATUSES.map(() => "?").join(", ")})
    ORDER BY sc.created_at DESC, t.priority_score DESC`,
    )
    .all(posyanduId, latestCycleId ?? "", ...ACTIVE_TASK_STATUSES) as any[];
}

export interface KaderTaskListOptions {
  /** scope "latest" (default): siklus terakhir + tugas berjalan dari siklus lama. "history": semua siklus (untuk halaman Riwayat). "cycle": cycleId eksplisit. */
  scope?: "latest" | "history" | "cycle";
  cycleId?: string;
  q?: string;
  rt?: string;
  status?: string;
}

const KADER_VISIBLE_STATUSES = [
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
  "ESCALATED",
  "RESCHEDULED",
  "CLOSED",
];

/**
 * Daftar tugas milik satu kader. Outcome/status balasan adalah yang *terbaru*
 * per tugas (kunjungan ulang RESCHEDULED bisa menghasilkan outcome kedua).
 * Filter q/rt/status divalidasi pemanggil (route) sebelum masuk sini.
 */
export function listKaderTasks(
  kaderId: string,
  posyanduId: string,
  opts: KaderTaskListOptions = {},
): any[] {
  const scope = opts.scope ?? "latest";
  const where: string[] = [
    "t.assigned_kader_id = ?",
    "t.posyandu_id = ?",
    `t.status IN (${KADER_VISIBLE_STATUSES.map(() => "?").join(", ")})`,
  ];
  const params: unknown[] = [kaderId, posyanduId, ...KADER_VISIBLE_STATUSES];

  if (scope === "latest") {
    // Siklus terakhir PLUS tugas yang masih berjalan dari siklus lama:
    // pindai ulang tidak boleh meng-yatimkan tugas yang sudah di tangan
    // kader hanya karena siklus baru lahir (UJI-01). Tugas selesai tetap
    // milik riwayat.
    where.push(
      `(t.cycle_id = (SELECT id FROM scan_cycles WHERE posyandu_id = ? ORDER BY created_at DESC LIMIT 1)
        OR t.status IN ('ASSIGNED', 'IN_PROGRESS', 'ESCALATED', 'RESCHEDULED'))`,
    );
    params.push(posyanduId);
  } else if (scope === "cycle" && opts.cycleId) {
    where.push("t.cycle_id = ?");
    params.push(opts.cycleId);
  }
  if (opts.status && KADER_VISIBLE_STATUSES.includes(opts.status)) {
    where.push("t.status = ?");
    params.push(opts.status);
  }
  if (opts.rt) {
    where.push("c.rt_rw = ?");
    params.push(opts.rt);
  }
  if (opts.q?.trim()) {
    where.push(
      "(c.child_name LIKE ? OR c.mother_name LIKE ? OR c.rt_rw LIKE ?)",
    );
    const like = `%${opts.q.trim()}%`;
    params.push(like, like, like);
  }

  return db
    .query(
      `
    SELECT t.id, t.cycle_id, t.child_id, t.priority_score, t.status, t.reason_flags,
           t.assigned_at, t.started_at, t.completed_at, t.created_at, t.updated_at,
           sc.period_label, sc.status AS cycle_status,
           c.child_alias, c.child_name, c.sex, c.rt_rw, c.dasawisma, c.mother_name, c.date_of_birth, c.has_kia_book,
           o.outcome_code, o.notes AS outcome_notes_saved, o.reported_at AS outcome_at,
           o.absence_reason, o.promised_date, o.weight_kg,
           (SELECT COUNT(*) FROM visit_outcomes o2 WHERE o2.task_id = t.id) AS outcome_count,
           m.reply_code, m.reply_at
    FROM visit_tasks t
    JOIN children c ON c.id = t.child_id
    JOIN scan_cycles sc ON sc.id = t.cycle_id
    LEFT JOIN visit_outcomes o ON o.id = (
      SELECT id FROM visit_outcomes WHERE task_id = t.id ORDER BY reported_at DESC, created_at DESC LIMIT 1)
    LEFT JOIN messages m ON m.id = (
      SELECT id FROM messages
      WHERE task_id = t.id AND recipient_type = 'PARENT' AND reply_code IS NOT NULL
      ORDER BY reply_at DESC, created_at DESC LIMIT 1)
    WHERE ${where.join(" AND ")}
    ORDER BY sc.created_at DESC,
      CASE t.status WHEN 'IN_PROGRESS' THEN 0 WHEN 'ASSIGNED' THEN 1 WHEN 'RESCHEDULED' THEN 2 WHEN 'ESCALATED' THEN 3 ELSE 4 END,
      t.priority_score DESC`,
    )
    .all(...(params as any[])) as any[];
}

/** Satu tugas kader (cek kepemilikan + posyandu sekaligus) untuk brief/pesan — null bila bukan miliknya. */
export function getKaderTask(
  taskId: string,
  kaderId: string,
  posyanduId: string,
): any {
  return (
    db
      .query(
        `
    SELECT t.*, c.child_alias, c.child_name, c.sex, c.rt_rw, c.dasawisma, c.mother_name, c.mother_phone, c.date_of_birth, c.has_kia_book, c.health_history, c.allergies, c.blood_type,
           sc.period_label, sc.status AS cycle_status
    FROM visit_tasks t
    JOIN children c ON c.id = t.child_id
    JOIN scan_cycles sc ON sc.id = t.cycle_id
    WHERE t.id = ? AND t.assigned_kader_id = ? AND t.posyandu_id = ?`,
      )
      .get(taskId, kaderId, posyanduId) ?? null
  );
}

export function getTask(id: string, posyanduId: string): any {
  return db
    .query(`SELECT * FROM visit_tasks WHERE id = ? AND posyandu_id = ?`)
    .get(id, posyanduId);
}

export function listApprovedTasks(cycleId: string): any[] {
  return db
    .query(
      `
    SELECT t.*, c.child_alias, c.child_name, c.mother_name, c.mother_phone, c.rt_rw
    FROM visit_tasks t JOIN children c ON c.id = t.child_id
    WHERE t.cycle_id = ? AND t.status = 'APPROVED'`,
    )
    .all(cycleId) as any[];
}

/** Satu tugas + data anak/induk untuk dispatch per tugas (setujui & kirim). */
export function getTaskForDispatch(taskId: string, posyanduId: string): any {
  return db
    .query(
      `
    SELECT t.*, c.child_alias, c.child_name, c.mother_name, c.mother_phone, c.rt_rw
    FROM visit_tasks t JOIN children c ON c.id = t.child_id
    WHERE t.id = ? AND t.posyandu_id = ?`,
    )
    .get(taskId, posyanduId);
}

/** Tugas terbaru milik satu balita (bot WA: tugas balita yang sedang dipilih ibu). */
export function findLatestTaskByChild(
  childId: string,
  posyanduId: string,
): any {
  return db
    .query(
      `SELECT * FROM visit_tasks WHERE child_id = ? AND posyandu_id = ? ORDER BY created_at DESC LIMIT 1`,
    )
    .get(childId, posyanduId);
}

/** Tugas terbaru milik balita dengan nomor WA ibu ini (jembatan balasan masuk Baileys). */
export function findLatestTaskByMotherPhone(
  phone: string,
  posyanduId: string,
): any {
  return db
    .query(
      `
    SELECT t.* FROM visit_tasks t JOIN children c ON c.id = t.child_id
    WHERE c.mother_phone = ? AND t.posyandu_id = ?
    ORDER BY t.created_at DESC LIMIT 1`,
    )
    .get(phone, posyanduId);
}

export function updateTaskStatus(
  id: string,
  status: string,
  fields: Record<string, unknown> = {},
): void {
  const cols = Object.keys(fields);
  const sets = [
    "status = ?",
    ...cols.map((c) => `${c} = ?`),
    "version = version + 1",
    "updated_at = ?",
  ];
  db.query(`UPDATE visit_tasks SET ${sets.join(", ")} WHERE id = ?`).run(
    ...([
      status,
      ...cols.map((c) => fields[c]),
      new Date().toISOString(),
      id,
    ] as any[]),
  );
}

export function closeCompletedTasks(
  cycleId: string,
  closedBy: string,
  at: string,
): void {
  db.query(
    `UPDATE visit_tasks SET status = 'CLOSED', closed_by = ?, closed_at = ?, version = version + 1, updated_at = ? WHERE cycle_id = ? AND status IN ('COMPLETED','RESCHEDULED')`,
  ).run(closedBy, at, at, cycleId);
}

/** Kader punya tugas aktif untuk balita ini? (otorisasi ubah nomor ibu, UNIDA-498) */
export function hasActiveTaskForKaderChild(
  kaderId: string,
  posyanduId: string,
  childId: string,
): boolean {
  const row = db
    .query(
      `SELECT 1 AS ok FROM visit_tasks
       WHERE assigned_kader_id = ? AND posyandu_id = ? AND child_id = ?
         AND status IN (${ACTIVE_TASK_STATUSES.map(() => "?").join(", ")})
       LIMIT 1`,
    )
    .get(kaderId, posyanduId, childId, ...ACTIVE_TASK_STATUSES) as {
    ok: number;
  } | null;
  return Boolean(row?.ok);
}
