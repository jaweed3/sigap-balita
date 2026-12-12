import { createSignal, For, Show } from "solid-js";
import { bidanApi } from "../../api";
import BabyAvatar from "../../components/BabyAvatar";
import mascotTired from "../../assets/mascot-tired.webp"; // lelah menunggu — belum ada laporan kader
import { draftFollowUpMessage } from "../../../shared/followUp";
import {
  childDisplayName,
  motherLabel,
  outcomeLabel,
  parseJson,
  taskStatusLabel,
  taskStatusTone,
} from "../../lib/format";
import type { ActFn } from "./types";
import WaLogPanel from "./WaLogPanel";

interface EvalPageProps {
  data: any;
  evalData: any;
  messages: any[];
  busy: boolean;
  act: ActFn;
  confirmClose: boolean;
  confirmReset: boolean;
  onConfirmCloseChange: (value: boolean) => void;
  onConfirmResetChange: (value: boolean) => void;
  /** Buka detail tugas dari baris log WA (halaman Perlu Kunjungan). */
  onOpenTask?: (taskId: string) => void;
}

/** Halaman Evaluasi & WA: hasil kunjungan, draf tindak lanjut WA, log WA, dan panel siklus. */
export default function EvalPage(props: EvalPageProps) {
  const data = () => props.data;
  const evalData = () => props.evalData;
  const messages = () => props.messages;
  const busy = () => props.busy;
  const confirmClose = () => props.confirmClose;
  const confirmReset = () => props.confirmReset;
  const act = props.act;
  const [draftFor, setDraftFor] = createSignal<string | null>(null);
  const [draftTexts, setDraftTexts] = createSignal<Record<string, string>>({});

  return (
    <div class="split-2">
      <div>
        <div class="panel">
          <h2>Hasil Kunjungan</h2>
          <Show when={evalData()}>
            {(ev) => (
              <>
                <div
                  style={{
                    display: "flex",
                    gap: "8px",
                    "flex-wrap": "wrap",
                    "margin-bottom": "14px",
                  }}
                >
                  <For each={ev().counts ?? []}>
                    {(c: any) => (
                      <span class={`chip chip-${taskStatusTone(c.status)}`}>
                        {taskStatusLabel(c.status)}: {c.n}
                      </span>
                    )}
                  </For>
                </div>
                <Show
                  when={(ev().outcomes ?? []).length > 0}
                  fallback={
                    <div class="empty-state" style={{ padding: "12px" }}>
                      <img
                        src={mascotTired}
                        alt=""
                        class="mascot-img"
                        width="72"
                        height="72"
                      />
                      <div class="muted">Belum ada laporan dari kader.</div>
                    </div>
                  }
                >
                  <For each={ev().outcomes ?? []}>
                    {(o: any) => (
                      <div
                        style={{
                          display: "flex",
                          "justify-content": "space-between",
                          padding: "8px 0",
                          "border-bottom": "1px solid var(--line)",
                        }}
                      >
                        <span>{outcomeLabel(o.outcome_code)}</span>
                        <strong class="num">{o.n}</strong>
                      </div>
                    )}
                  </For>
                </Show>
              </>
            )}
          </Show>
        </div>

        <div class="panel">
          <h2>Tindak lanjut orang tua</h2>
          <Show
            when={(evalData()?.task_outcomes ?? []).length > 0}
            fallback={
              <p class="small muted" style={{ margin: 0 }}>
                Tidak ada hasil kunjungan untuk ditindaklanjuti.
              </p>
            }
          >
            <For each={evalData()?.task_outcomes ?? []}>
              {(o: any) => {
                const makeDraft = () =>
                  draftFollowUpMessage({
                    outcomeCode: o.outcome_code,
                    motherName: o.mother_name,
                    childName: o.child_name,
                    posyanduName: data().posyandu?.name,
                    reasonFlags: parseJson(o.reason_flags),
                  });
                return (
                  <div
                    style={{
                      padding: "10px 0",
                      "border-bottom": "1px solid var(--line)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        "align-items": "center",
                        gap: "10px",
                        "flex-wrap": "wrap",
                      }}
                    >
                      <BabyAvatar child={o} size={40} />
                      <div style={{ flex: "1", "min-width": "160px" }}>
                        <strong>{childDisplayName(o)}</strong>
                        <div class="small muted">
                          {motherLabel(o)} · {o.rt_rw} · kader {o.kader_label}
                        </div>
                      </div>
                      <span class="chip chip-teal">
                        {outcomeLabel(o.outcome_code)}
                      </span>
                      <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        onClick={() =>
                          setDraftFor(
                            draftFor() === o.task_id ? null : o.task_id,
                          )
                        }
                      >
                        {draftFor() === o.task_id ? "Tutup draf" : "Draf WA"}
                      </button>
                    </div>
                    <Show when={draftFor() === o.task_id}>
                      <div style={{ "margin-top": "10px" }}>
                        <textarea
                          rows={4}
                          style={{
                            width: "100%",
                            padding: "10px",
                            border: "1px solid var(--line-strong)",
                            "border-radius": "10px",
                            "font-family": "inherit",
                            "font-size": "13.5px",
                            background: "var(--surface)",
                          }}
                          value={draftTexts()[o.task_id] ?? makeDraft()}
                          onInput={(e) =>
                            setDraftTexts({
                              ...draftTexts(),
                              [o.task_id]: e.currentTarget.value,
                            })
                          }
                        />
                        <div
                          style={{
                            display: "flex",
                            "align-items": "center",
                            gap: "8px",
                            "margin-top": "8px",
                            "flex-wrap": "wrap",
                          }}
                        >
                          <button
                            type="button"
                            class="btn btn-sm"
                            disabled={busy()}
                            onClick={() =>
                              act(
                                async () =>
                                  bidanApi.sendFollowUp(
                                    o.task_id,
                                    draftTexts()[o.task_id] ?? makeDraft(),
                                  ),
                                `Pesan tindak lanjut diproses untuk ${motherLabel(o)}.`,
                              )
                            }
                          >
                            Kirim via WhatsApp
                          </button>
                          <span class="small muted">
                            Draf agen — periksa &amp; ubah dulu sebelum kirim.
                          </span>
                        </div>
                      </div>
                    </Show>
                  </div>
                );
              }}
            </For>
          </Show>
        </div>

        <WaLogPanel messages={messages()} onOpenTask={props.onOpenTask} />
      </div>

      <aside>
        <div class="panel">
          <h2>Siklus</h2>
          <Show
            when={confirmClose()}
            fallback={
              <button
                class="btn btn-lg"
                disabled={busy() || data().cycle?.status === "CLOSED"}
                onClick={() => props.onConfirmCloseChange(true)}
              >
                {data().cycle?.status === "CLOSED"
                  ? "Siklus Ditutup"
                  : "Tutup Siklus"}
              </button>
            }
          >
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                class="btn btn-amber btn-sm"
                disabled={busy()}
                onClick={() =>
                  act(
                    async () => bidanApi.closeCycle(data().cycle.id),
                    "Siklus ditutup.",
                  )
                }
              >
                Ya, Tutup
              </button>
              <button
                class="btn btn-outline btn-sm"
                onClick={() => props.onConfirmCloseChange(false)}
              >
                Batal
              </button>
            </div>
          </Show>

          <Show when={data().cycle?.id}>
            <div
              style={{
                "margin-top": "16px",
                "padding-top": "16px",
                "border-top": "1px solid var(--line)",
              }}
            >
              <a
                class="btn btn-outline btn-sm"
                href={`/api/cycles/${data().cycle.id}/export.csv`}
              >
                Unduh Hasil Kunjungan (CSV)
              </a>
              <p class="small muted" style={{ margin: "8px 0 0" }}>
                Alias anak, RT/dasawisma, kader, alasan, dan hasil kunjungan
                siklus ini — untuk dicatat kembali ke register/sistem sumber.
              </p>
            </div>
          </Show>

          <div
            style={{
              "margin-top": "16px",
              "padding-top": "16px",
              "border-top": "1px solid var(--line)",
            }}
          >
            <Show
              when={confirmReset()}
              fallback={
                <button
                  class="btn btn-outline btn-sm"
                  onClick={() => props.onConfirmResetChange(true)}
                >
                  Reset Demo
                </button>
              }
            >
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  class="btn btn-rose btn-sm"
                  disabled={busy()}
                  onClick={() =>
                    act(async () => bidanApi.resetDemo(), "Demo direset.")
                  }
                >
                  Konfirmasi Reset
                </button>
                <button
                  class="btn btn-outline btn-sm"
                  onClick={() => props.onConfirmResetChange(false)}
                >
                  Batal
                </button>
              </div>
            </Show>
          </div>
        </div>
      </aside>
    </div>
  );
}
