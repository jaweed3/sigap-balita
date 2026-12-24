import { For, Show } from "solid-js";
import Pagination from "@client/components/Pagination";
import BabyAvatar from "@client/components/BabyAvatar";
import {
  ageLabel,
  childDisplayName,
  fmtDelta,
  motherLabel,
} from "@client/lib/format";
import mascotAsking from "@client/assets/mascot-asking.webp";

interface Props {
  children: any[];
  pagination: any;
  onOpen: (id: string) => void;
  onPage: (page: number) => void;
  onResetFilters?: () => void;
}

/** Kartu daftar ibu & balita beserta pagination-nya. */
export default function IbuChildList(props: Props) {
  return (
    <>
      <div class="list-card">
        <For each={props.children}>
          {(c: any) => {
            const last = c.latest_measurement;
            const delta = last?.assessment?.delta_kg as
              number | null | undefined;
            return (
              <button
                type="button"
                class="ibu-row-btn"
                style={{
                  display: "flex",
                  gap: "12px",
                  "align-items": "center",
                }}
                onClick={() => props.onOpen(c.id)}
              >
                <BabyAvatar child={c} size={52} />
                <div style={{ flex: "1", "min-width": "0" }}>
                  <div
                    style={{
                      display: "flex",
                      "justify-content": "space-between",
                      "align-items": "center",
                      gap: "8px",
                    }}
                  >
                    <div class="row-title" style={{ "font-size": "15px" }}>
                      <span>{childDisplayName(c)}</span>
                      <Show when={c.has_pending_register}>
                        <span class="chip chip-amber">Data WA menunggu</span>
                      </Show>
                    </div>
                    <span
                      class={`chip ${c.needs_attention ? "chip-amber" : "chip-green"}`}
                    >
                      {c.needs_attention ? "Perhatian" : "Terpantau"}
                    </span>
                  </div>
                  <div
                    class="row-sub"
                    style={{
                      display: "flex",
                      "justify-content": "space-between",
                      gap: "8px",
                      "margin-top": "4px",
                      "flex-wrap": "wrap",
                    }}
                  >
                    <span>
                      {motherLabel(c)} · {ageLabel(c.date_of_birth)} · {c.rt_rw}
                    </span>
                    <Show when={last}>
                      <span class="num" style={{ "font-weight": 600 }}>
                        {Number(last.weight_kg).toFixed(1)} kg
                        <Show when={delta !== null && delta !== undefined}>
                          {" "}
                          ({fmtDelta(delta!)})
                        </Show>
                        <span class="muted" style={{ "font-weight": 400 }}>
                          {" "}
                          · klik untuk detail →
                        </span>
                      </span>
                    </Show>
                  </div>
                </div>
              </button>
            );
          }}
        </For>
        <Show when={props.children.length === 0}>
          <div class="empty-state">
            <img
              src={mascotAsking}
              alt=""
              class="mascot-img"
              width="96"
              height="96"
            />
            <div class="muted">
              Tidak ada ibu/balita yang cocok dengan pencarian/saringan ini.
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

      <Show when={props.pagination}>
        {(p) => (
          <Pagination
            page={p().page}
            totalPages={p().totalPages}
            from={p().from}
            to={p().to}
            total={p().total}
            noun="ibu & balita"
            onPage={(pg) => props.onPage(pg)}
          />
        )}
      </Show>
    </>
  );
}
