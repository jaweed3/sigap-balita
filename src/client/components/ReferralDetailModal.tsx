import { createSignal, onCleanup, onMount, Show } from "solid-js";
import ReferralStepper from "@client/components/ReferralStepper";
import BabyAvatar from "@client/components/BabyAvatar";
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  REFERRAL_STATUS_LABEL,
  REFERRAL_STATUS_TONE,
} from "@client/lib/format";

/** Label status ringkas untuk chip (label panjang ada di REFERRAL_STATUS_LABEL). */
export const REFERRAL_STATUS_SHORT: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "Kandidat",
  APPROVED: "Disetujui",
  SENT: "Terkirim",
  RESOLVED: "Selesai",
  REJECTED: "Ditolak",
};

/**
 * Popup detail rujukan: alasan lengkap, asal/tujuan, alur langkah,
 * dan aksi lanjutan sesuai next_action dari backend. Baris tabel di
 * halaman Rujukan hanya ringkasan — semua ini hidup di sini.
 */
export default function ReferralDetailModal(props: {
  referral: any;
  busy: boolean;
  onClose: () => void;
  onDecide: (id: string, decision: "APPROVE" | "REJECT") => void;
  onSend: (id: string) => void;
  onResolve: (id: string, notes?: string) => void;
}) {
  const r = () => props.referral;
  const [notes, setNotes] = createSignal("");

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  return (
    <div
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail rujukan ${childDisplayName(r())}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div class="modal-card">
        <div
          style={{
            display: "flex",
            "justify-content": "space-between",
            "align-items": "flex-start",
            gap: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              gap: "14px",
              "align-items": "center",
              "min-width": "0",
            }}
          >
            <BabyAvatar child={r()} size={68} />
            <div style={{ "min-width": "0" }}>
              <div class="onboard-tag" style={{ "margin-bottom": "4px" }}>
                {motherLabel(r())} · {r().rt_rw}
              </div>
              <h2 style={{ margin: 0 }}>{childDisplayName(r())}</h2>
              <div class="small muted">
                {r().sex === "L" ? "Laki-laki" : "Perempuan"} · usia{" "}
                {ageLabel(r().date_of_birth)}
              </div>
            </div>
          </div>
          <span
            class={`chip chip-${REFERRAL_STATUS_TONE[r().status] ?? "grey"}`}
          >
            {REFERRAL_STATUS_SHORT[r().status] ?? r().status}
          </span>
        </div>

        <p class="small" style={{ "margin-top": "10px" }}>
          {REFERRAL_STATUS_LABEL[r().status] ?? r().status}
        </p>

        <div style={{ "margin-top": "12px" }}>
          <ReferralStepper
            stepIndex={r().step_index ?? -1}
            rejected={r().status === "REJECTED"}
          />
        </div>

        <div class="monitor-box" style={{ "margin-top": "16px" }}>
          <div class="monitor-section-title">Alasan rujukan</div>
          <div>{r().reason}</div>
        </div>

        <div class="monitor-box">
          <div class="monitor-section-title">Asal & tujuan</div>
          <div class="small">
            Sumber: {r().source_label ?? "—"} · Tujuan:{" "}
            <b>{r().destination_puskesmas ?? "Puskesmas"}</b>
          </div>
          <div class="small muted" style={{ "margin-top": "4px" }}>
            Dibuat {fmtDateOnly(r().created_at)}
            <Show when={r().decided_at}>
              {" "}
              · Diputuskan {fmtDateOnly(r().decided_at)}
            </Show>
            <Show when={r().sent_at}>
              {" "}
              · Dikirim {fmtDateOnly(r().sent_at)}
            </Show>
          </div>
        </div>

        <Show when={r().resolution_notes}>
          <div class="monitor-box">
            <div class="monitor-section-title">Hasil penanganan</div>
            <div>{r().resolution_notes}</div>
          </div>
        </Show>

        <div
          style={{
            display: "flex",
            gap: "8px",
            "flex-wrap": "wrap",
            "align-items": "center",
            "margin-top": "16px",
          }}
        >
          <Show when={r().next_action === "decide"}>
            <button
              type="button"
              class="btn btn-amber btn-sm"
              disabled={props.busy}
              onClick={() => props.onDecide(r().id, "APPROVE")}
            >
              Setujui → siap dikirim
            </button>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              disabled={props.busy}
              onClick={() => props.onDecide(r().id, "REJECT")}
            >
              Tolak
            </button>
          </Show>
          <Show when={r().next_action === "send"}>
            <button
              type="button"
              class="btn btn-sm"
              disabled={props.busy}
              onClick={() => props.onSend(r().id)}
            >
              Kirim ke {r().destination_puskesmas ?? "Puskesmas"}
            </button>
          </Show>
          <Show when={r().next_action === "resolve"}>
            <input
              type="text"
              style={{ "min-width": "180px", flex: "1" }}
              placeholder="Catatan hasil (opsional)…"
              value={notes()}
              onInput={(e) => setNotes(e.currentTarget.value)}
              aria-label="Catatan hasil penanganan"
            />
            <button
              type="button"
              class="btn btn-sm"
              disabled={props.busy}
              onClick={() => props.onResolve(r().id, notes() || undefined)}
            >
              Tandai selesai ditangani
            </button>
          </Show>
          <Show when={!r().next_action}>
            <span class="small muted">
              {r().status === "REJECTED"
                ? "Rujukan ditolak — berhenti di langkah keputusan, tidak dikirim ke mana pun."
                : "Rujukan ini sudah selesai ditangani."}
            </span>
          </Show>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            style={{ "margin-left": "auto" }}
            onClick={props.onClose}
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
