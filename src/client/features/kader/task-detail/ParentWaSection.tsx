import { For, Show } from "solid-js";
import { PARENT_REPLY_LABELS } from "@shared/types";
import { fmtWhen } from "@client/features/kader/task-detail/kaderTaskShared";

export default function ParentWaSection(props: {
  taskStatus: string;
  busy: boolean;
  hasOutcomes: boolean;
  messages: any[];
  onSendParentMessage: (kind: "reminder" | "followup") => void;
}) {
  return (
    <section class="kader-detail-section">
      <h3>WhatsApp ke ibu</h3>
      <div class="small muted" style={{ "margin-bottom": "8px" }}>
        Hanya template resmi posyandu yang bisa dikirim dari sini — teks bebas
        tetap diperiksa bidan.
      </div>
      <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}>
        <Show
          when={["ASSIGNED", "IN_PROGRESS", "RESCHEDULED"].includes(
            props.taskStatus,
          )}
        >
          <button
            type="button"
            class="btn btn-outline btn-sm"
            disabled={props.busy}
            onClick={() => props.onSendParentMessage("reminder")}
          >
            Kirim pengingat kunjungan
          </button>
        </Show>
        <Show when={props.hasOutcomes}>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            disabled={props.busy}
            onClick={() => props.onSendParentMessage("followup")}
          >
            Kirim tindak lanjut (template)
          </button>
        </Show>
      </div>
      <Show when={props.messages.length > 0}>
        <div style={{ "margin-top": "12px" }}>
          <For each={props.messages}>
            {(m: any) => (
              <div class="msg-item">
                <div class="small muted">
                  {m.recipient_type === "PARENT" ? "Ke ibu" : "Ke kader"} ·{" "}
                  {m.template_code} · {fmtWhen(m.sent_at ?? m.created_at)}
                  {m.reply_code ? (
                    <>
                      {" "}
                      · balasan ibu:{" "}
                      {PARENT_REPLY_LABELS[m.reply_code] ?? m.reply_code}
                    </>
                  ) : null}
                </div>
                <Show when={m.rendered_body}>
                  <div class="small" style={{ "margin-top": "4px" }}>
                    {String(m.rendered_body).slice(0, 300)}
                  </div>
                </Show>
              </div>
            )}
          </For>
        </div>
      </Show>
    </section>
  );
}
