import { For, Show } from "solid-js";
import mascotCalm from "../../../assets/mascot-calm.webp"; // tenang — tidak ada alasan terdeteksi
import { FlagIcon } from "../../../components/Icons";

export default function FlagBreakdownPanel(props: { flagBreakdown: any[] }) {
  return (
    <div class="panel">
      <h2>Kenapa anak masuk daftar kunjungan</h2>
      <Show
        when={(props.flagBreakdown ?? []).length > 0}
        fallback={
          <div
            style={{
              display: "flex",
              "align-items": "center",
              gap: "10px",
              padding: "8px 0",
            }}
          >
            <img
              src={mascotCalm}
              alt=""
              class="mascot-img"
              width="56"
              height="56"
            />
            <span class="muted small">Tidak ada alasan terflag.</span>
          </div>
        }
      >
        <For each={props.flagBreakdown ?? []}>
          {(f: any) => (
            <div class="flag-break-row">
              <span
                style={{
                  color:
                    f.code === "SOURCE_MARKER_BGM"
                      ? "var(--rose)"
                      : "var(--amber)",
                  display: "grid",
                  "place-items": "center",
                }}
              >
                <FlagIcon code={f.code} size={17} />
              </span>
              <div style={{ "min-width": "0" }}>
                <span class="small">{f.label}</span>
                <div class="flag-bar">
                  <span
                    style={{
                      width: `${(f.count / Math.max(1, ...(props.flagBreakdown ?? []).map((x: any) => x.count))) * 100}%`,
                    }}
                  />
                </div>
              </div>
              <strong class="num">{f.count}</strong>
            </div>
          )}
        </For>
      </Show>
    </div>
  );
}
