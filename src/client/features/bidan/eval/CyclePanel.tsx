import { Show } from "solid-js";
import { bidanApi } from "@client/api";
import { IconListOrdered, IconPlay } from "@client/components/Icons";
import type { ActFn } from "@client/features/bidan/shared/types";
import {
  cycleCloseConsequence,
  cycleCloseCounts,
} from "@client/lib/preReminder";

interface CyclePanelProps {
  cycle: any;
  busy: boolean;
  act: ActFn;
  confirmClose: boolean;
  confirmReset: boolean;
  onConfirmCloseChange: (value: boolean) => void;
  onConfirmResetChange: (value: boolean) => void;
  /** Reset demo hanya untuk akun demo; akun asli tidak melihat tombolnya. */
  isDemo?: boolean;
  /** Tugas siklus ini, untuk menyebut yang belum diputuskan saat tutup. */
  tasks?: Array<{ status?: string }>;
}

export default function CyclePanel(props: CyclePanelProps) {
  return (
    <div class="panel">
      <div class="cycle-head">
        <span class="cycle-head-icon" aria-hidden="true">
          <IconListOrdered size={16} />
        </span>
        <h2>Siklus</h2>
      </div>
      <Show
        when={props.confirmClose}
        fallback={
          <button
            class="btn btn-lg"
            disabled={props.busy || props.cycle?.status === "CLOSED"}
            onClick={() => props.onConfirmCloseChange(true)}
          >
            {props.cycle?.status === "CLOSED" ? (
              "Siklus Ditutup"
            ) : (
              <>
                <IconPlay /> Tutup Siklus
              </>
            )}
          </button>
        }
      >
        <div>
          <p class="small" role="status" style={{ margin: "0 0 10px" }}>
            {cycleCloseConsequence(cycleCloseCounts(props.tasks))}
          </p>
          <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}>
            <button
              class="btn btn-amber btn-sm"
              disabled={props.busy}
              onClick={() =>
                props.act(
                  async () => bidanApi.closeCycle(props.cycle.id),
                  "Siklus ditutup.",
                )
              }
            >
              Ya, Tutup
            </button>
            <button
              class="btn btn-outline btn-sm"
              onClick={() => props.onConfirmCloseChange(false)}
            >
              Batal
            </button>
          </div>
        </div>
      </Show>

      <Show when={props.cycle?.id}>
        <div
          style={{
            "margin-top": "16px",
            "padding-top": "16px",
            "border-top": "1px solid var(--line)",
          }}
        >
          <a
            class="btn btn-outline btn-sm"
            href={`/api/cycles/${props.cycle.id}/export.csv`}
          >
            Unduh Hasil Kunjungan (CSV)
          </a>
          <p class="small muted" style={{ margin: "8px 0 0" }}>
            Alias anak, RT/dasawisma, kader, alasan, dan hasil kunjungan siklus
            ini — untuk dicatat kembali ke register/sistem sumber.
          </p>
        </div>
      </Show>

      <Show when={props.isDemo}>
        <div
          style={{
            "margin-top": "16px",
            "padding-top": "16px",
            "border-top": "1px solid var(--line)",
          }}
        >
          <Show
            when={props.confirmReset}
            fallback={
              <button
                class="btn btn-outline btn-sm"
                onClick={() => props.onConfirmResetChange(true)}
              >
                Reset Demo
              </button>
            }
          >
            <div>
              <p class="small" role="status" style={{ margin: "0 0 10px" }}>
                Reset mengembalikan data contoh demo ke keadaan awal. Perubahan
                yang Anda buat selama mencoba demo akan hilang. Data asli tidak
                tersentuh.
              </p>
              <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}>
                <button
                  class="btn btn-rose btn-sm"
                  disabled={props.busy}
                  onClick={() =>
                    props.act(async () => bidanApi.resetDemo(), "Demo direset.")
                  }
                >
                  Konfirmasi Reset
                </button>
                <button
                  class="btn btn-outline btn-sm"
                  onClick={() => props.onConfirmResetChange(false)}
                >
                  Batal
                </button>
              </div>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}
