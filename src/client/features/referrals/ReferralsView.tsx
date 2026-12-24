import { createMemo, createSignal, For, Show } from "solid-js";
import ReferralStepper from "@client/components/ReferralStepper";
import ReferralDetailModal, {
  REFERRAL_STATUS_SHORT,
} from "@client/components/ReferralDetailModal";
import BabyAvatar from "@client/components/BabyAvatar";
import {
  ageLabel,
  childDisplayName,
  motherLabel,
  REFERRAL_STATUS_TONE,
} from "@client/lib/format";
import mascotCalm from "@client/assets/mascot-calm.webp"; // tenang — tahap tanpa rujukan
import mascotHuffCalm from "@client/assets/mascot-huffcalm.webp"; // lega — tahap Selesai ditangani

/**
 * Halaman Rujukan — container tipis di atas DTO backend.
 *
 * Alur (dihitung & dijaga di backend, domain/referral.ts):
 *  1 Kandidat terdeteksi → 2 Keputusan bidan → 3 Dikirim ke Puskesmas → 4 Selesai ditangani
 * Backend mengirim `step_index` dan `next_action` per rujukan; tabel di sini
 * hanya ringkasan yang bisa diklik — detail dan tombol aksi ada di popup
 * detail (ReferralDetailModal), mengikuti pola halaman Data Ibu & Balita.
 */
export default function ReferralsView(props: {
  referrals: any[];
  counts: any;
  busy: boolean;
  onDecide: (id: string, decision: "APPROVE" | "REJECT") => void;
  onSend: (id: string) => void;
  onResolve: (id: string, notes?: string) => void;
}) {
  const [filter, setFilter] = createSignal("all");
  const [detailId, setDetailId] = createSignal<string | null>(null);
  const selected = () =>
    props.referrals.find((r: any) => r.id === detailId()) ?? null;

  const filtered = createMemo(() =>
    filter() === "all"
      ? props.referrals
      : props.referrals.filter((r) => r.status === filter()),
  );

  const filterDefs = () =>
    [
      ["all", `Semua (${props.counts?.all ?? props.referrals.length})`],
      [
        "PENDING_MIDWIFE_APPROVAL",
        `1 · Kandidat (${props.counts?.pending ?? 0})`,
      ],
      ["APPROVED", `2 · Disetujui (${props.counts?.approved ?? 0})`],
      ["SENT", `3 · Terkirim (${props.counts?.sent ?? 0})`],
      ["RESOLVED", `4 · Selesai (${props.counts?.resolved ?? 0})`],
      ["REJECTED", `Ditolak (${props.counts?.rejected ?? 0})`],
    ] as const;

  return (
    <div>
      <div class="panel ref-flow-panel">
        <h2 style={{ "font-size": "18px", "margin-bottom": "8px" }}>
          Alur rujukan — selalu berakhir di Puskesmas
        </h2>
        <ReferralStepper stepIndex={3} />
        <p class="small muted" style={{ margin: "10px 0 0" }}>
          Kandidat muncul dari penanda BGM pada pindaian, laporan tanda bahaya
          kader, atau dibuat bidan dari detail ibu &amp; balita. Bidan
          menyetujui/menolak, rujukan dikirim ke Puskesmas binaan, lalu ditandai
          selesai setelah anak ditangani di sana. Rujukan yang ditolak berhenti
          di langkah keputusan — tidak dikirim ke mana pun.
        </p>
      </div>

      <div class="filter-row">
        <For each={filterDefs()}>
          {([f, label]) => (
            <button
              class={`pill-btn ${filter() === f ? "active" : ""}`}
              onClick={() => setFilter(f)}
            >
              {label}
            </button>
          )}
        </For>
      </div>

      <div class="list-card">
        <For each={filtered()}>
          {(r: any) => (
            <button
              type="button"
              class="ibu-row-btn"
              style={{
                display: "flex",
                gap: "12px",
                "align-items": "center",
              }}
              onClick={() => setDetailId(r.id)}
            >
              <BabyAvatar child={r} size={52} />
              <div style={{ flex: "1", "min-width": "0" }}>
                <div
                  style={{
                    display: "flex",
                    "justify-content": "space-between",
                    "align-items": "center",
                    gap: "8px",
                  }}
                >
                  <div class="row-title" style={{ "font-size": "15px" }}>
                    <span>{childDisplayName(r)}</span>
                  </div>
                  <span
                    class={`chip chip-${REFERRAL_STATUS_TONE[r.status] ?? "grey"}`}
                  >
                    {REFERRAL_STATUS_SHORT[r.status] ?? r.status}
                  </span>
                </div>
                <div
                  class="row-sub"
                  style={{
                    display: "flex",
                    "justify-content": "space-between",
                    gap: "8px",
                    "margin-top": "4px",
                    "flex-wrap": "wrap",
                  }}
                >
                  <span>
                    {motherLabel(r)} · {ageLabel(r.date_of_birth)} · {r.rt_rw}
                  </span>
                  <span class="muted">klik untuk detail →</span>
                </div>
              </div>
            </button>
          )}
        </For>
        <Show when={filtered().length === 0}>
          <div class="empty-state">
            <img
              src={filter() === "RESOLVED" ? mascotHuffCalm : mascotCalm}
              alt=""
              class="mascot-img"
              width="96"
              height="96"
            />
            <div class="muted">Tidak ada rujukan pada tahap ini.</div>
            <Show when={filter() !== "all"}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={() => setFilter("all")}
              >
                Lihat semua rujukan
              </button>
            </Show>
          </div>
        </Show>
      </div>

      <Show when={selected()} keyed>
        {(r) => (
          <ReferralDetailModal
            referral={r}
            busy={props.busy}
            onClose={() => setDetailId(null)}
            onDecide={props.onDecide}
            onSend={props.onSend}
            onResolve={props.onResolve}
          />
        )}
      </Show>
    </div>
  );
}
