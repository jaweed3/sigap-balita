import { For, Show } from "solid-js";
import WeightChart from "../../../components/WeightChart";
import VaccineChip from "../../../components/VaccineChip";
import {
  fmtDateOnly,
  outcomeLabel,
  periodLabelHuman,
} from "../../../lib/format";

export default function BriefHistorySection(props: {
  brief: any | null;
  loadingBrief?: boolean;
  taskId: string;
}) {
  const brief = () => props.brief;
  const measurements = () => brief()?.measurements ?? [];
  const immunizations = () => brief()?.immunizations ?? [];
  const previousOtherTaskOutcomes = () =>
    (brief()?.previous_outcomes ?? []).filter(
      (o: { task_id: string }) => o.task_id !== props.taskId,
    );

  return (
    <Show when={brief() || props.loadingBrief}>
      <section class="kader-detail-section">
        <h3>Riwayat singkat anak</h3>
        <Show
          when={props.loadingBrief && !brief()}
          fallback={
            <>
              <Show
                when={measurements().length > 0}
                fallback={
                  <div class="small muted">
                    Belum ada catatan penimbangan untuk anak ini.
                  </div>
                }
              >
                <WeightChart measurements={measurements()} />
                <div class="small muted">
                  Penanda BGM/berat tidak naik berasal dari pencatatan sumber —
                  diverifikasi bidan, bukan label baru.
                </div>
              </Show>
              <Show when={immunizations().length > 0}>
                <div style={{ "margin-top": "10px" }}>
                  <div class="small muted" style={{ "margin-bottom": "6px" }}>
                    Imunisasi: {brief()?.immunization_counts?.given ?? 0} sudah
                    · {brief()?.immunization_counts?.due ?? 0} terjadwal ·{" "}
                    {brief()?.immunization_counts?.missed ?? 0} terlewat
                  </div>
                  <div class="trace-facts">
                    <For each={immunizations()}>
                      {(im: any) => <VaccineChip imm={im} />}
                    </For>
                  </div>
                </div>
              </Show>
              <Show when={previousOtherTaskOutcomes().length > 0}>
                <div class="small muted" style={{ "margin-top": "10px" }}>
                  Hasil kunjungan sebelumnya:
                  <For each={previousOtherTaskOutcomes()}>
                    {(o: any) => (
                      <div>
                        · {outcomeLabel(o.outcome_code)} (
                        {fmtDateOnly(o.reported_at)}) — periode{" "}
                        {periodLabelHuman(o.period_label)}
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </>
          }
        >
          <div class="small muted">Memuat riwayat…</div>
        </Show>
      </section>
    </Show>
  );
}
