import { For, Show } from "solid-js";
import mascotWonder from "@client/assets/mascot-wonder.webp"; // berpikir/mencari — daftar tanpa hasil
import VisitTaskRow from "@client/features/bidan/visits/VisitTaskRow";

export default function VisitsTaskList(props: {
  tasks: any[];
  topIds: Set<string>;
  busy: boolean;
  onOpenTask: (taskId: string) => void;
  onApproveRequest: (task: any) => void;
  onPostponeRequest: (task: any) => void;
  onResetFilters?: () => void;
}) {
  return (
    <div class="list-card">
      <For each={props.tasks}>
        {(t: any) => (
          <VisitTaskRow
            task={t}
            isTop={props.topIds.has(t.id)}
            busy={props.busy}
            onOpenTask={props.onOpenTask}
            onApproveRequest={props.onApproveRequest}
            onPostponeRequest={props.onPostponeRequest}
          />
        )}
      </For>
      <Show when={props.tasks.length === 0}>
        <div class="empty-state">
          <img
            src={mascotWonder}
            alt=""
            class="mascot-img"
            width="96"
            height="96"
          />
          <div class="muted">
            Tidak ada nama yang cocok dengan pencarian/saringan ini.
          </div>
          {props.onResetFilters ? (
            <button
              type="button"
              class="btn btn-outline btn-sm"
              onClick={props.onResetFilters}
            >
              Hapus pencarian &amp; saringan
            </button>
          ) : null}
        </div>
      </Show>
    </div>
  );
}
