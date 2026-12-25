import { For, Show } from "solid-js";
import { fmtDateOnly, parseJson } from "@client/lib/format";
import {
  REGISTER_FIELD_LABELS,
  registerFieldDisplay,
} from "@client/components/childDetail/registerFields";

interface RegisterUpdateProps {
  child: any;
  busyRef: boolean;
  onDecideRegisterUpdate?: (decision: "APPROVE" | "REJECT") => void;
}

/** Perubahan data register dari WhatsApp yang menunggu keputusan bidan. */
export default function RegisterUpdate(props: RegisterUpdateProps) {
  const c = () => props.child;
  const pendingReg = () => {
    const p = parseJson(c().pending_register_json);
    return p &&
      typeof p === "object" &&
      p.fields &&
      Object.keys(p.fields).length > 0
      ? p
      : null;
  };

  return (
    <Show when={pendingReg()}>
      {(p: any) => (
        <div class="monitor-box warn" style={{ "margin-top": "14px" }}>
          <div
            style={{
              display: "flex",
              "justify-content": "space-between",
              "align-items": "center",
              gap: "8px",
            }}
          >
            <strong class="small">Perubahan data dari WhatsApp</strong>
            <span class="chip chip-amber">Menunggu keputusan Ibu</span>
          </div>
          <div class="small" style={{ "margin-top": "8px" }}>
            <For each={Object.entries(p().fields ?? {})}>
              {([key, value]: any) => (
                <div
                  style={{
                    display: "flex",
                    gap: "6px",
                    "flex-wrap": "wrap",
                    "margin-bottom": "3px",
                  }}
                >
                  <span class="muted" style={{ "min-width": "96px" }}>
                    {REGISTER_FIELD_LABELS[key] ?? key}:
                  </span>
                  <Show
                    when={String(c()[key] ?? "") !== String(value)}
                    fallback={<span>{registerFieldDisplay(key, value)}</span>}
                  >
                    <span
                      class="muted"
                      style={{ "text-decoration": "line-through" }}
                    >
                      {key === "sex" && c()[key]
                        ? registerFieldDisplay(key, c()[key])
                        : (c()[key] ?? "—")}
                    </span>
                    <span>→</span>
                    <b>{registerFieldDisplay(key, value)}</b>
                  </Show>
                </div>
              )}
            </For>
          </div>
          <div class="small muted" style={{ "margin-top": "6px" }}>
            via {p().via === "voice" ? "voice note" : "teks WA"} ·{" "}
            {fmtDateOnly(p().submittedAt)}
          </div>
          <Show when={props.onDecideRegisterUpdate}>
            <div
              style={{
                display: "flex",
                gap: "8px",
                "margin-top": "10px",
                "flex-wrap": "wrap",
              }}
            >
              <button
                type="button"
                class="btn btn-sm"
                disabled={props.busyRef}
                onClick={() => props.onDecideRegisterUpdate?.("APPROVE")}
              >
                Setujui Perubahan
              </button>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={props.busyRef}
                onClick={() => props.onDecideRegisterUpdate?.("REJECT")}
              >
                Tolak
              </button>
            </div>
          </Show>
        </div>
      )}
    </Show>
  );
}
