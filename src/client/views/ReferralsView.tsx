import { createMemo, createSignal, For, Show } from "solid-js";
import ReferralStepper from "../components/ReferralStepper";
import BabyAvatar from "../components/BabyAvatar";
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  motherLabel,
  REFERRAL_STATUS_LABEL,
  REFERRAL_STATUS_TONE,
} from "../lib/format";
import mascotCalm from "../assets/mascot-calm.webp"; // tenang — tahap tanpa rujukan
import mascotHuffCalm from "../assets/mascot-huffcalm.webp"; // lega — tahap Selesai ditangani

/**
 * Halaman Rujukan — container tipis di atas DTO backend.
 *
 * Alur (dihitung & dijaga di backend, domain/referral.ts):
 *  1 Kandidat terdeteksi → 2 Keputusan bidan → 3 Dikirim ke Puskesmas → 4 Selesai ditangani
 * Backend mengirim `step_index` dan `next_action` per rujukan; view ini
 * hanya menampilkan tombol sesuai `next_action` tersebut.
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
  const [resolveNotes, setResolveNotes] = createSignal<Record<string, string>>(
    {},
  );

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
            <div class="list-row">
              <div class="list-row-main">
                <BabyAvatar child={r} size={48} />
                <div style={{ flex: "1", "min-width": "0" }}>
                  <div class="row-title">
                    <span>{childDisplayName(r)}</span>
                    <span
                      class={`chip chip-${REFERRAL_STATUS_TONE[r.status] ?? "grey"}`}
                    >
                      {REFERRAL_STATUS_LABEL[r.status] ?? r.status}
                    </span>
                  </div>
                  <div class="row-sub">
                    {motherLabel(r)} · {ageLabel(r.date_of_birth)} · {r.rt_rw}
                  </div>
                  <div class="row-sub">{r.reason}</div>
                  <div class="small muted" style={{ "margin-top": "4px" }}>
                    Sumber: {r.source_label ?? "—"} · Tujuan:{" "}
                    <b>{r.destination_puskesmas ?? "Puskesmas"}</b>
                    <Show when={r.decided_at}>
                      {" "}
                      · Diputuskan {fmtDateOnly(r.decided_at)}
                    </Show>
                    <Show when={r.sent_at}>
                      {" "}
                      · Dikirim {fmtDateOnly(r.sent_at)}
                    </Show>
                  </div>
                  <Show when={r.resolution_notes}>
                    <div class="small" style={{ "margin-top": "2px" }}>
                      Hasil: {r.resolution_notes}
                    </div>
                  </Show>
                  <div style={{ "margin-top": "10px" }}>
                    <ReferralStepper
                      stepIndex={r.step_index ?? -1}
                      rejected={r.status === "REJECTED"}
                    />
                  </div>
                </div>

                <div class="row-actions ref-actions">
                  <Show when={r.next_action === "decide"}>
                    <button
                      class="btn btn-amber btn-sm"
                      disabled={props.busy}
                      onClick={() => props.onDecide(r.id, "APPROVE")}
                    >
                      Setujui → siap dikirim
                    </button>
                    <button
                      class="btn btn-outline btn-sm"
                      disabled={props.busy}
                      onClick={() => props.onDecide(r.id, "REJECT")}
                    >
                      Tolak
                    </button>
                  </Show>
                  <Show when={r.next_action === "send"}>
                    <button
                      class="btn btn-sm"
                      disabled={props.busy}
                      onClick={() => props.onSend(r.id)}
                    >
                      Kirim ke {r.destination_puskesmas ?? "Puskesmas"}
                    </button>
                  </Show>
                  <Show when={r.next_action === "resolve"}>
                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        "flex-wrap": "wrap",
                        "align-items": "center",
                      }}
                    >
                      <input
                        type="text"
                        style={{ "min-width": "180px", flex: "1" }}
                        placeholder="Catatan hasil (opsional)…"
                        value={resolveNotes()[r.id] ?? ""}
                        onInput={(e) =>
                          setResolveNotes({
                            ...resolveNotes(),
                            [r.id]: e.currentTarget.value,
                          })
                        }
                      />
                      <button
                        class="btn btn-sm"
                        disabled={props.busy}
                        onClick={() =>
                          props.onResolve(
                            r.id,
                            resolveNotes()[r.id] || undefined,
                          )
                        }
                      >
                        Tandai selesai ditangani
                      </button>
                    </div>
                  </Show>
                </div>
              </div>
            </div>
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
          </div>
        </Show>
      </div>
    </div>
  );
}
