import { For, Show } from "solid-js";
import { fmtDateOnly } from "../../../lib/format";

const AUDIT_PREVIEW_COUNT = 5;

/** Entri beruntun identik (aktor+aksi+tanggal) digabung dengan hitungan ×N. */
export function groupAuditTrail(auditTrail: any[]) {
  const groups: any[] = [];
  for (const a of auditTrail) {
    const last = groups[groups.length - 1];
    if (
      last &&
      last.actor_label === a.actor_label &&
      last.action_label === a.action_label &&
      fmtDateOnly(last.created_at) === fmtDateOnly(a.created_at)
    ) {
      last.count += 1;
    } else {
      groups.push({ ...a, count: 1 });
    }
  }
  return groups;
}

export default function AuditTrailList(props: {
  auditTrail: any[];
  totalAudit?: number;
  showAllAudit: boolean;
  onToggleShowAllAudit: () => void;
}) {
  const groupedAudit = () => groupAuditTrail(props.auditTrail);
  const visibleAudit = () =>
    props.showAllAudit
      ? groupedAudit()
      : groupedAudit().slice(0, AUDIT_PREVIEW_COUNT);
  // Server hanya mengirim potongan terbaru — label harus jujur terhadap
  // total di DB, bukan mengklaim "semua" untuk potongan yang dimuat.
  const totalAudit = () => props.totalAudit ?? props.auditTrail.length;
  const hasMoreBeyondFetch = () => totalAudit() > props.auditTrail.length;
  const expandLabel = () =>
    hasMoreBeyondFetch()
      ? `Lihat ${props.auditTrail.length} riwayat terbaru (dari ${totalAudit()})`
      : `Lihat semua riwayat (${groupedAudit().length})`;

  return (
    <Show
      when={props.auditTrail.length > 0}
      fallback={
        <p class="muted small" style={{ margin: 0 }}>
          Belum ada jejak perubahan.
        </p>
      }
    >
      <div
        style={{
          "max-height": "320px",
          "overflow-y": "auto",
          "padding-right": "4px",
        }}
      >
        <For each={visibleAudit()}>
          {(a: any) => (
            <div class="trace-item">
              <span
                class={`chip ${a.actor_label === "Bidan" ? "chip-teal" : a.actor_label === "Agen" ? "chip-violet" : a.actor_label === "Kader" ? "chip-green" : "chip-grey"}`}
              >
                {a.actor_label}
              </span>
              <div style={{ flex: "1", "min-width": "0" }}>
                <div class="small">
                  {a.action_label}{" "}
                  <Show when={a.count > 1}>
                    <span class="chip chip-grey">×{a.count}</span>
                  </Show>
                </div>
                <Show when={a.decision_reason}>
                  <div class="small muted">“{a.decision_reason}”</div>
                </Show>
              </div>
              <span class="small muted num">{fmtDateOnly(a.created_at)}</span>
            </div>
          )}
        </For>
      </div>
      <Show
        when={
          groupedAudit().length > AUDIT_PREVIEW_COUNT || hasMoreBeyondFetch()
        }
      >
        <button
          type="button"
          class="btn btn-outline btn-sm"
          style={{ "margin-top": "10px" }}
          onClick={props.onToggleShowAllAudit}
        >
          {props.showAllAudit ? "Tampilkan lebih sedikit" : expandLabel()}
        </button>
      </Show>
    </Show>
  );
}
