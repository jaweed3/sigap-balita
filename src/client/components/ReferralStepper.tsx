import { For, Show } from "solid-js";

/**
 * Stepper 4 langkah rujukan — presentasi murni.
 * `stepIndex` (0–3, atau -1 bila ditolak) dihitung di backend
 * (domain/referral.ts); komponen ini hanya me-rendernya.
 */
const STEPS = [
  "Kandidat terdeteksi",
  "Keputusan bidan",
  "Dikirim ke Puskesmas",
  "Selesai ditangani",
];

export default function ReferralStepper(props: {
  stepIndex: number;
  rejected?: boolean;
}) {
  return (
    <Show
      when={!props.rejected}
      fallback={
        <div class="small muted">
          Alur berhenti di langkah keputusan bidan (ditolak — tidak dirujuk).
        </div>
      }
    >
      <ol class="ref-stepper" aria-label="Alur rujukan">
        <For each={STEPS}>
          {(label, i) => (
            <li
              class={`ref-step ${i() < props.stepIndex ? "done" : i() === props.stepIndex ? "current" : ""}`}
            >
              <span class="ref-step-dot">
                {i() < props.stepIndex ? "✓" : i() + 1}
              </span>
              <span>{label}</span>
            </li>
          )}
        </For>
      </ol>
    </Show>
  );
}
