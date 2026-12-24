import { Show } from "solid-js";
import ReferralStepper from "@client/components/ReferralStepper";
import {
  REFERRAL_STATUS_LABEL,
  REFERRAL_STATUS_TONE,
} from "@client/lib/format";

interface ReferralSectionProps {
  child: any;
  puskesmasName?: string | null;
  referralReason: string;
  onReferralReasonChange: (value: string) => void;
  busyRef: boolean;
  onCreateReferral: (reason: string) => void;
  onOpenReferrals?: () => void;
}

/** Rujukan aktif anak, atau form kandidat rujukan baru. */
export default function ReferralSection(props: ReferralSectionProps) {
  const c = () => props.child;
  const referralReason = () => props.referralReason;

  return (
    <>
      <div class="monitor-section-title" style={{ "margin-top": "18px" }}>
        Rujukan
      </div>
      <Show
        when={c().active_referral}
        fallback={
          <div>
            <p class="small muted" style={{ margin: "0 0 8px" }}>
              Belum ada rujukan aktif. Kandidat rujukan yang dibuat di sini
              diputuskan bidan di menu Rujukan, lalu dikirim ke{" "}
              {props.puskesmasName ?? "Puskesmas"}.
            </p>
            <div class="postpone-row">
              <input
                type="text"
                placeholder="Alasan rujukan… (mis. BB turun 2 bulan, penanda BGM)"
                value={referralReason()}
                onInput={(e) =>
                  props.onReferralReasonChange(e.currentTarget.value)
                }
              />
              <button
                class="btn btn-amber btn-sm"
                disabled={props.busyRef || !referralReason().trim()}
                onClick={() => {
                  props.onCreateReferral(referralReason().trim());
                  props.onReferralReasonChange("");
                }}
              >
                {props.busyRef ? "Membuat…" : "Buat Kandidat Rujukan"}
              </button>
            </div>
          </div>
        }
      >
        {(r: any) => (
          <div class="monitor-box warn">
            <div
              style={{
                display: "flex",
                "justify-content": "space-between",
                "align-items": "center",
                gap: "8px",
                "flex-wrap": "wrap",
              }}
            >
              <span
                class={`chip chip-${REFERRAL_STATUS_TONE[r().status] ?? "grey"}`}
              >
                {REFERRAL_STATUS_LABEL[r().status] ?? r().status}
              </span>
              <Show when={props.onOpenReferrals}>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  onClick={() => props.onOpenReferrals?.()}
                >
                  Buka menu Rujukan →
                </button>
              </Show>
            </div>
            <div class="small" style={{ "margin-top": "6px" }}>
              {r().reason}
            </div>
            <div class="small muted" style={{ "margin-top": "2px" }}>
              Tujuan:{" "}
              {r().destination_puskesmas ?? props.puskesmasName ?? "Puskesmas"}{" "}
              · Sumber: {r().source_label ?? "—"}
            </div>
            <div style={{ "margin-top": "8px" }}>
              <ReferralStepper
                stepIndex={r().step_index ?? -1}
                rejected={r().status === "REJECTED"}
              />
            </div>
          </div>
        )}
      </Show>
    </>
  );
}
