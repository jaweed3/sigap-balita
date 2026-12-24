import { For, Show } from "solid-js";

const FLAG_DOTS = ["var(--rose)", "var(--amber)", "#2563EB", "var(--violet)"];

/**
 * Panel penyebab gaya referensi: titik warna per alasan (urutan
 * terurut menurun mengikuti count), label manusia, bar proporsional,
 * dan count eksplisit.
 */
export default function FlagBreakdownPanel(props: { flagBreakdown: any[] }) {
  const rows = () =>
    [...(props.flagBreakdown ?? [])].sort(
      (a, b) => (b.count ?? 0) - (a.count ?? 0),
    );
  const max = () => Math.max(1, ...rows().map((x: any) => x.count ?? 0));

  return (
    <div class="panel" style={{ "margin-bottom": "0" }}>
      <h2>Penyebab anak masuk daftar kunjungan</h2>
      <Show
        when={rows().length > 0}
        fallback={
          <p class="muted small" style={{ margin: 0 }}>
            Tidak ada anak yang masuk daftar bulan ini.
          </p>
        }
      >
        <For each={rows()}>
          {(f: any, i) => (
            <div class="flag-break-row">
              <div style={{ "min-width": "0" }}>
                <div class="flag-row-label">
                  <span
                    class="flag-dot"
                    style={{ background: FLAG_DOTS[i() % FLAG_DOTS.length] }}
                    aria-hidden="true"
                  />
                  <span class="small">{f.label}</span>
                </div>
                <div class="flag-bar">
                  <span
                    style={{
                      width: `${(f.count / max()) * 100}%`,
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
