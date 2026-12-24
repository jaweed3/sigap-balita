import type { Accessor, Setter } from "solid-js";
import { kaderApi } from "@client/api";
import { childDisplayName } from "@client/lib/format";
import type { TaskPatch } from "@client/lib/offline/snapshot";
import type { AbsenceReasonCode, OutcomeCode } from "@shared/types";
import { taskStatusForOutcome } from "@shared/kaderSummary";
import { isActionableStatus } from "@client/features/kader/task-detail/outcomes";

export interface KaderVisitActionsDeps {
  selected: Accessor<any>;
  tasks: Accessor<any[]>;
  setSelectedId: Setter<string | null>;
  setShowOutcomeForm: Setter<boolean>;
  setMobilePane: Setter<"list" | "detail">;
  outcome: Accessor<OutcomeCode>;
  notes: Accessor<string>;
  absenceReason: Accessor<AbsenceReasonCode | "">;
  promisedDate: Accessor<string>;
  dangerConfirmed: Accessor<boolean>;
  setDangerConfirmed: Setter<boolean>;
  mutationId: Accessor<string>;
  applyLocalTaskPatch: (taskId: string, patch: TaskPatch) => void;
  loadBrief: (id: string) => Promise<any>;
  reloadToday: () => Promise<any[]>;
  runQueued: (...args: any[]) => Promise<"ok" | "queued" | "error">;
  refreshKeepingSelection: () => Promise<any[]>;
  resetDraft: () => void;
}

/** Aksi kunjungan kader: mulai kunjungan + catat hasil (termasuk antre offline). */
export function useKaderVisitActions(deps: KaderVisitActionsDeps) {
  const {
    selected,
    tasks,
    setSelectedId,
    setShowOutcomeForm,
    setMobilePane,
    outcome,
    notes,
    absenceReason,
    promisedDate,
    dangerConfirmed,
    setDangerConfirmed,
    mutationId,
    applyLocalTaskPatch,
    loadBrief,
    reloadToday,
    runQueued,
    refreshKeepingSelection,
    resetDraft,
  } = deps;

  async function startVisit() {
    const t = selected();
    if (!t) return;
    const result = await runQueued(
      async () => {
        await kaderApi.startTask(t.id);
      },
      "Kunjungan dimulai. Selamat berkunjung!",
      {
        key: `start:${t.id}`,
        kind: "start",
        label: `Mulai kunjungan ${childDisplayName(t)}`,
        payload: { taskId: t.id },
        queuedAt: new Date().toISOString(),
      },
      "Mulai kunjungan tersimpan offline — akan dimulai di server saat online.",
    );
    if (result !== "error") {
      if (result === "queued")
        applyLocalTaskPatch(t.id, {
          status: "IN_PROGRESS",
          started_at: new Date().toISOString(),
        });
      setShowOutcomeForm(true);
      if (result === "ok") refreshKeepingSelection();
    }
  }

  async function saveOutcome(weightKg?: number) {
    const t = selected();
    if (!t) return;
    if (outcome() === "DANGER_SIGN" && !dangerConfirmed()) {
      setDangerConfirmed(true);
      return;
    }
    const payload = {
      taskId: t.id,
      outcome_code: outcome(),
      notes: notes().trim() || undefined,
      weight_kg: weightKg,
      absence_reason: absenceReason() || undefined,
      promised_date: promisedDate() || undefined,
      client_mutation_id: mutationId(),
    };
    const result = await runQueued(
      async () => {
        await kaderApi.recordOutcome(t.id, payload);
      },
      outcome() === "DANGER_SIGN"
        ? `Tanda bahaya pada ${childDisplayName(t)} dieskalasikan ke bidan.`
        : `Kunjungan ${childDisplayName(t)} tersimpan.`,
      {
        key: payload.client_mutation_id,
        kind: "outcome",
        label: `Hasil kunjungan ${childDisplayName(t)}`,
        payload,
        queuedAt: new Date().toISOString(),
      },
    );
    if (result === "error") return;
    if (result === "queued")
      applyLocalTaskPatch(t.id, {
        status: taskStatusForOutcome(outcome()),
        completed_at: new Date().toISOString(),
        outcome_code: outcome(),
      });
    setShowOutcomeForm(false);
    setMobilePane("list");
    resetDraft();
    const list = result === "ok" ? await reloadToday() : tasks();
    const next = list.find(
      (x) => x.id !== t.id && isActionableStatus(x.status),
    );
    if (next) {
      setSelectedId(next.id);
      loadBrief(next.id);
    } else {
      setSelectedId(null);
    }
  }

  return { startVisit, saveOutcome };
}
