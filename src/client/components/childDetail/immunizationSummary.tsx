import { Show } from "solid-js";

interface ImmunizationSummaryProps {
  counts: { given: number; missed: number; due: number; total: number };
  onOpenVaccines?: () => void;
}

/**
 * Ringkasan imunisasi saja di sini — detail dosis & pencatatannya
 * adalah concern halaman/modal Vaksinasi, bukan profil anak.
 */
export default function ImmunizationSummary(props: ImmunizationSummaryProps) {
  const counts = () => props.counts;

  return (
    <>
      <div class="monitor-section-title" style={{ "margin-top": "18px" }}>
        Imunisasi
      </div>
      <div class="vax-summary-row">
        <span class="small">
          <b>Vaksin:</b>{" "}
          <span class="num">
            {counts().given}/{counts().total} sudah
          </span>
          <Show when={counts().missed > 0}>
            {" "}
            ·{" "}
            <span
              class="num"
              style={{ color: "var(--rose)", "font-weight": 700 }}
            >
              {counts().missed} terlewat
            </span>
          </Show>
          <Show when={counts().due > 0}>
            {" "}
            · <span class="num muted">{counts().due} terjadwal</span>
          </Show>
        </span>
        <Show when={props.onOpenVaccines}>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => props.onOpenVaccines?.()}
          >
            Detail & catat vaksin di halaman Vaksinasi →
          </button>
        </Show>
      </div>
    </>
  );
}
