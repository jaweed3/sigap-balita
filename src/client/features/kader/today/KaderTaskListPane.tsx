import { For, Show } from "solid-js";
import mascotCalm from "@client/assets/mascot-calm.webp";
import mascotExcited from "@client/assets/mascot-excited.webp";
import KaderTaskCard from "@client/features/kader/today/KaderTaskCard";
import type {
  KaderRtGroup,
  KaderStatusFilter,
} from "@client/features/kader/shared/selectors";

interface Props {
  mobilePane: "list" | "detail";
  visibleTasks: any[];
  groupedTasks: KaderRtGroup[];
  statusFilter: KaderStatusFilter;
  selectedId: string | null;
  onOpenTask: (t: any) => void;
  onResetFilters: () => void;
}

/** Panel daftar tugas hari ini (terkelompok per RT) di grid kader. */
export default function KaderTaskListPane(props: Props) {
  return (
    <section
      class={props.mobilePane === "detail" ? "kader-pane-hidden-mobile" : ""}
    >
      <Show
        when={props.visibleTasks.length > 0}
        fallback={
          <div class="panel empty-state">
            <img
              src={
                props.statusFilter === "all" ||
                props.statusFilter === "actionable"
                  ? mascotExcited
                  : mascotCalm
              }
              alt=""
              class="mascot-img"
              width="104"
              height="104"
            />
            <div class="muted">
              {props.statusFilter === "all" ||
              props.statusFilter === "actionable"
                ? "Semua kunjungan selesai!"
                : "Tidak ada tugas pada filter ini."}
            </div>
            <Show when={props.statusFilter !== "all"}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={props.onResetFilters}
              >
                Lihat semua tugas
              </button>
            </Show>
          </div>
        }
      >
        <For each={props.groupedTasks}>
          {(group) => (
            <div class="kader-rt-group">
              <h3>
                {group.rt_rw}{" "}
                <span class="muted num">({group.tasks.length})</span>
              </h3>
              <For each={group.tasks}>
                {(t: any) => (
                  <KaderTaskCard
                    task={t}
                    selected={props.selectedId === t.id}
                    onOpen={props.onOpenTask}
                  />
                )}
              </For>
            </div>
          )}
        </For>
      </Show>
    </section>
  );
}
