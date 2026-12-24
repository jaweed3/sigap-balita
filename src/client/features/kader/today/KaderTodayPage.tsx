import { createMemo, Show } from "solid-js";
import ErrorPage from "@client/components/ErrorPage";
import mascotAngry from "@client/assets/mascot-angry.webp";
import mascotLetsgoo from "@client/assets/mascot-letsgoo.webp";
import type { AbsenceReasonCode, OutcomeCode } from "@shared/types";
import {
  filterKaderTasks,
  groupTasksByRt,
  uniqueRtList,
  type KaderStatusFilter,
} from "@client/features/kader/shared/selectors";
import KaderSummaryStrip from "@client/features/kader/today/KaderSummaryStrip";
import KaderTaskDetailPane from "@client/features/kader/today/KaderTaskDetailPane";
import KaderTaskListPane from "@client/features/kader/today/KaderTaskListPane";
import KaderTaskToolbar from "@client/features/kader/today/KaderTaskToolbar";

interface Props {
  err: string;
  tasks: any[];
  loading: boolean;
  counts: any;
  assignmentRts: string[];
  statusFilter: KaderStatusFilter;
  rtFilter: string;
  query: string;
  mobilePane: "list" | "detail";
  selectedTask: any | null;
  selectedId: string | null;
  brief: any | null;
  briefLoading: boolean;
  busy: boolean;
  showOutcomeForm: boolean;
  outcome: OutcomeCode;
  notes: string;
  absenceReason: AbsenceReasonCode | "";
  promisedDate: string;
  dangerConfirmed: boolean;
  onRetry: () => void;
  onClearError: () => void;
  onStatusFilterChange: (f: KaderStatusFilter) => void;
  onQueryChange: (q: string) => void;
  onRtFilterChange: (rt: string) => void;
  onResetFilters: () => void;
  onRefresh: () => void;
  onOpenTask: (t: any) => void;
  onBackToList: () => void;
  onStartVisit: () => void;
  onShowOutcomeForm: () => void;
  onOutcomeChange: (code: OutcomeCode) => void;
  onNotesChange: (notes: string) => void;
  onAbsenceReasonChange: (code: AbsenceReasonCode | "") => void;
  onPromisedDateChange: (date: string) => void;
  onSaveOutcome: (weightKg?: number) => void;
  onSaveMotherPhone: (phone: string) => void;
  onSendParentMessage: (kind: "reminder" | "followup") => void;
}

/**
 * Halaman Hari Ini: banner galat, strip ringkasan, toolbar, dan grid
 * daftar tugas + panel detail kunjungan.
 */
export default function KaderTodayPage(props: Props) {
  const rtOptions = createMemo(() =>
    uniqueRtList(props.tasks, props.assignmentRts),
  );
  const visibleTasks = createMemo(() =>
    filterKaderTasks(props.tasks, {
      q: props.query,
      rt: props.rtFilter,
      status: props.statusFilter,
    }),
  );
  const groupedTasks = createMemo(() => groupTasksByRt(visibleTasks()));

  return (
    <>
      <Show when={props.err && props.tasks.length > 0}>
        <div class="alert alert-err" role="alert">
          <img
            src={mascotAngry}
            alt=""
            class="alert-mascot"
            width="38"
            height="38"
          />
          <span>{props.err}</span>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={props.onRetry}
          >
            Coba lagi
          </button>
          <button
            type="button"
            aria-label="Tutup pesan"
            class="alert-close"
            onClick={props.onClearError}
          >
            ×
          </button>
        </div>
      </Show>

      <Show
        when={!props.loading && props.tasks.length > 0}
        fallback={
          <Show
            when={
              !props.loading && props.tasks.length === 0 && props.err
                ? props.err
                : false
            }
            fallback={
              <div class="panel empty-state">
                <Show
                  when={!props.loading}
                  fallback={<div aria-hidden="true" />}
                >
                  <img
                    src={mascotLetsgoo}
                    alt=""
                    class="mascot-img"
                    width="110"
                    height="110"
                  />
                  <div class="muted">Belum ada tugas yang dikirim bidan.</div>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    disabled={props.busy}
                    onClick={props.onRefresh}
                  >
                    Muat ulang
                  </button>
                </Show>
              </div>
            }
          >
            {(e) => <ErrorPage embedded detail={e()} onRetry={props.onRetry} />}
          </Show>
        }
      >
        <KaderSummaryStrip
          counts={props.counts}
          statusFilter={props.statusFilter}
          busy={props.busy}
          onStatusFilterChange={props.onStatusFilterChange}
          onRefresh={props.onRefresh}
        />

        <KaderTaskToolbar
          query={props.query}
          rtFilter={props.rtFilter}
          rtOptions={rtOptions()}
          statusFilter={props.statusFilter}
          onQueryChange={props.onQueryChange}
          onRtFilterChange={props.onRtFilterChange}
          onStatusFilterChange={props.onStatusFilterChange}
        />

        <div class="kader-grid">
          <KaderTaskListPane
            mobilePane={props.mobilePane}
            visibleTasks={visibleTasks()}
            groupedTasks={groupedTasks()}
            statusFilter={props.statusFilter}
            selectedId={props.selectedId}
            onOpenTask={props.onOpenTask}
            onResetFilters={props.onResetFilters}
          />

          <KaderTaskDetailPane
            mobilePane={props.mobilePane}
            selectedTask={props.selectedTask}
            brief={props.brief}
            briefLoading={props.briefLoading}
            busy={props.busy}
            showOutcomeForm={props.showOutcomeForm}
            outcome={props.outcome}
            notes={props.notes}
            absenceReason={props.absenceReason}
            promisedDate={props.promisedDate}
            dangerConfirmed={props.dangerConfirmed}
            onBackToList={props.onBackToList}
            onStartVisit={props.onStartVisit}
            onShowOutcomeForm={props.onShowOutcomeForm}
            onOutcomeChange={props.onOutcomeChange}
            onNotesChange={props.onNotesChange}
            onAbsenceReasonChange={props.onAbsenceReasonChange}
            onPromisedDateChange={props.onPromisedDateChange}
            onSaveOutcome={props.onSaveOutcome}
            onSaveMotherPhone={props.onSaveMotherPhone}
            onSendParentMessage={props.onSendParentMessage}
          />
        </div>
      </Show>
    </>
  );
}
