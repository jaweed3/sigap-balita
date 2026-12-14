import { For, Show } from "solid-js";

/** Breakdown alasan agregat: bar terurut menurun + count eksplisit, tanpa ikon per baris. */
export default function FlagBreakdownPanel(props: { flagBreakdown: any[] }) {
  const rows = () =>
    [...(props.flagBreakdown ?? [])].sort(
      (a, b) => (b.count ?? 0) - (a.count ?? 0),
    );
  const max = () => Math.max(1, ...rows().map((x: any) => x.count ?? 0));

  return (
    <div class="panel">
      <h2>Kenapa anak-anak ini masuk daftar</h2>
      <Show
        when={rows().length > 0}
        fallback={
          <p class="muted small" style={{ margin: 0 }}>
            Tidak ada anak yang masuk daftar bulan ini.
          </p>
        }
      >
        <For each={rows()}>
          {(f: any) => (
            <div class="flag-break-row">
              <div style={{ "min-width": "0" }}>
                <span class="small">{f.label}</span>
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
