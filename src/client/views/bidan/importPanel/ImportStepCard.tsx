import { IconListOrdered } from "../../../components/Icons";
import type { ImportRunDetail } from "../../../api";

const STEP_LABELS = ["Unggah Data", "Validasi", "Selesai"];

/**
 * Kartu Alur Impor: tiga langkah bekerja bidan (unggah → validasi →
 * selesai/konfirmasi). Langkah aktif mengikuti status impor terakhir;
 * tanpa impor, langkah pertama yang aktif.
 */
export default function ImportStepCard(props: {
  detail: ImportRunDetail | null;
}) {
  const activeStep = () => {
    const s = props.detail?.importRun.status;
    if (!s) return 1;
    return s === "CONFIRMED" || s === "IMPORTED" ? 3 : 2;
  };

  return (
    <div class="panel" style={{ "margin-bottom": "0" }}>
      <div class="cycle-head">
        <span class="cycle-head-icon" aria-hidden="true">
          <IconListOrdered size={16} />
        </span>
        <h2 class="impor-card-title">Alur Impor</h2>
      </div>
      <div class="impor-stepper">
        {[1, 2, 3].map((n) => (
          <>
            <div class="impor-step">
              <span
                class={`impor-step-dot${activeStep() >= n ? " is-active" : ""}`}
              >
                {n}
              </span>
              <span
                class={`impor-step-label${activeStep() >= n ? " is-active" : ""}`}
              >
                {STEP_LABELS[n - 1]}
              </span>
            </div>
            {n < 3 && <span class="impor-step-line" aria-hidden="true" />}
          </>
        ))}
      </div>
      <p class="small muted" style={{ "margin-bottom": "0" }}>
        Di halaman validasi, periksa verdict per baris lalu tekan Konfirmasi
        impor. Agen hanya boleh memindai data yang sudah dikonfirmasi.
      </p>
    </div>
  );
}
