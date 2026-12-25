import { Show } from "solid-js";
import ApproveConfirmModal from "@client/features/bidan/agent-trace/ApproveConfirmModal";
import VisitDetailModal from "@client/features/bidan/visits/VisitDetailModal";
import VisitsPage from "@client/features/bidan/visits/VisitsPage";
import type {
  ActFn,
  QueueFilter,
  TaskCounts,
} from "@client/features/bidan/shared/types";

export default function VisitsPanel(props: {
  data: any;
  counts: TaskCounts;
  filteredTasks: any[];
  filter: QueueFilter;
  query: string;
  busy: boolean;
  act: ActFn;
  onFilterChange: (next: QueueFilter) => void;
  onQueryChange: (value: string) => void;
  onOpenTask: (taskId: string) => void;
  onPostponeRequest: (task: any) => void;
  onApproveRequest: (task: any) => void;
  onOpenSettings: () => void;
  detailTask: any | null;
  approveTask: any | null;
  kaders: any;
  postponing: string | null;
  reason: string;
  onCloseDetail: () => void;
  onStartPostpone: (taskId: string) => void;
  onReasonChange: (value: string) => void;
  onCloseApprove: () => void;
}) {
  return (
    <>
      <VisitsPage
        data={props.data}
        counts={props.counts}
        tasks={props.filteredTasks}
        filter={props.filter}
        query={props.query}
        busy={props.busy}
        act={props.act}
        onFilterChange={props.onFilterChange}
        onQueryChange={props.onQueryChange}
        onOpenTask={props.onOpenTask}
        onPostponeRequest={props.onPostponeRequest}
        onApproveRequest={props.onApproveRequest}
        onOpenSettings={props.onOpenSettings}
      />
      {/* POPUP DETAIL KUNJUNGAN IBU */}
      <Show when={props.detailTask}>
        {(t) => (
          <VisitDetailModal
            task={t()}
            busy={props.busy}
            postponingTaskId={props.postponing}
            reason={props.reason}
            act={props.act}
            onClose={props.onCloseDetail}
            onStartPostpone={props.onStartPostpone}
            onReasonChange={props.onReasonChange}
            onApproveRequest={props.onApproveRequest}
          />
        )}
      </Show>
      {/* POPUP KONFIRMASI SETUJUI & KIRIM — satu paket approve+dispatch */}
      <Show when={props.approveTask}>
        {(t) => (
          <ApproveConfirmModal
            task={t()}
            kaders={props.kaders}
            busy={props.busy}
            act={props.act}
            onClose={props.onCloseApprove}
          />
        )}
      </Show>
    </>
  );
}
