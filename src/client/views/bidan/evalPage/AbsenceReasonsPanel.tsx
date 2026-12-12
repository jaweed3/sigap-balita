import { For, Show } from "solid-js";
import { ABSENCE_REASON_LABELS } from "../../../../shared/types";

export default function AbsenceReasonsPanel(props: { evalData: any }) {
  return (
    <div class="panel">
      <h2>Alasan Ibu Tidak Datang</h2>
      <Show
        when={(props.evalData?.absence_reasons ?? []).length > 0}
        fallback={
          <p class="small muted" style={{ margin: 0 }}>
            Belum ada alasan tercatat dari kunjungan bulan ini.
          </p>
        }
      >
        <For each={props.evalData?.absence_reasons ?? []}>
          {(r: any) => (
            <div
              style={{
                display: "flex",
                "justify-content": "space-between",
                padding: "8px 0",
                "border-bottom": "1px solid var(--line)",
              }}
            >
              <span>
                {ABSENCE_REASON_LABELS[
                  r.absence_reason as keyof typeof ABSENCE_REASON_LABELS
                ] ?? r.absence_reason}
              </span>
              <strong class="num">{r.n}</strong>
            </div>
          )}
        </For>
      </Show>
      <p class="small muted" style={{ "margin-bottom": 0 }}>
        Agregat ini sinyal untuk memperbaiki layanan (jam buka, antrean,
        pengingat) — bukan penilaian terhadap ibu.
      </p>
    </div>
  );
}
