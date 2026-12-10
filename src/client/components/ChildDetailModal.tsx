import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import WeightChart from "./WeightChart";
import BabyAvatar from "./BabyAvatar";
import ReferralStepper from "./ReferralStepper";
import {
  ageLabel, childDisplayName, motherLabel,
  parseJson, REFERRAL_STATUS_LABEL, REFERRAL_STATUS_TONE, taskStatusLabel, taskStatusTone,
} from "../lib/format";

/**
 * Popup detail ibu & balita — presentasi murni, sengaja ringkas:
 * grafik BB (warna titik = penilaian backend) + ringkasan vaksin
 * satu baris (pengelolaannya di halaman Vaksinasi) + rujukan.
 * Semua penilaian sudah dihitung backend; modal hanya me-render.
 */
export default function ChildDetailModal(props: {
  child: any;
  puskesmasName?: string | null;
  busyRef: boolean;
  onClose: () => void;
  onCreateReferral: (child: any, reason: string) => void;
  onOpenReferrals?: () => void;
  onOpenVaccines?: () => void;
}) {
  const [referralReason, setReferralReason] = createSignal("");
  const c = () => props.child;
  const ms: () => any[] = () => c().measurements ?? [];
  const counts: () => { given: number; missed: number; due: number; total: number } =
    () => c().immunization_counts ?? { given: 0, missed: 0, due: 0, total: (c().immunizations ?? []).length };

  // Shortcut Esc untuk menutup popup
  onMount(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") props.onClose(); };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  return (
    <div
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail ${childDisplayName(c())}`}
      onClick={(e) => { if (e.target === e.currentTarget) props.onClose(); }}
    >
      <div class="modal-card modal-wide">
        <div style={{ display: "flex", "justify-content": "space-between", "align-items": "flex-start", gap: "12px" }}>
          <div style={{ display: "flex", gap: "14px", "align-items": "center", "min-width": "0" }}>
            <BabyAvatar child={c()} size={68} />
            <div style={{ "min-width": "0" }}>
            <div class="onboard-tag" style={{ "margin-bottom": "4px" }}>
              {motherLabel(c())} · {c().rt_rw}{c().dasawisma ? ` · ${c().dasawisma}` : ""}
            </div>
            <h2 style={{ margin: 0 }}>{childDisplayName(c())}</h2>
            <div class="small muted">
              {c().sex === "L" ? "Laki-laki" : "Perempuan"} · usia {ageLabel(c().date_of_birth)}
              <Show when={c().birth_weight_kg}> · BB lahir {Number(c().birth_weight_kg).toFixed(2)} kg</Show>
              {" · "}{c().has_kia_book ? "Buku KIA ada" : "Tanpa Buku KIA"}
            </div>
            </div>
          </div>
          <span class={`chip ${c().needs_attention ? "chip-amber" : "chip-green"}`}>
            {c().needs_attention ? "Perlu Perhatian" : "Terpantau"}
          </span>
        </div>

        <Show when={(c().attention_reasons ?? []).length > 0}>
          <div class="monitor-box warn" style={{ "margin-top": "14px" }}>
            <strong class="small">Kenapa perlu perhatian</strong>
            <ul class="small" style={{ margin: "6px 0 0", "padding-left": "18px", color: "var(--ink-soft)" }}>
              <For each={c().attention_reasons}>{(r: string) => <li>{r}</li>}</For>
            </ul>
          </div>
        </Show>

        <Show when={c().active_task}>
          {(t) => (
            <div class="monitor-box warn" style={{ "margin-top": "14px" }}>
              <div style={{ display: "flex", "justify-content": "space-between", "align-items": "center", gap: "8px" }}>
                <strong class="small">Kunjungan bulan ini</strong>
                <span class={`chip chip-${taskStatusTone(t().status)}`}>{taskStatusLabel(t().status)}</span>
              </div>
              <div class="small" style={{ "margin-top": "4px" }}>
                {(parseJson(t().reason_flags) as any[]).map((f: any) => f.detail).join(" · ")}
              </div>
            </div>
          )}
        </Show>

        <div class="monitor-section-title" style={{ "margin-top": "16px" }}>Grafik Berat Badan — naik / turun per bulan</div>
        <Show when={ms().length > 0} fallback={<p class="small muted">Belum ada catatan penimbangan.</p>}>
          <WeightChart measurements={ms()} />
        </Show>

        {/* Vaksin: ringkasan satu baris saja — pengelolaannya di halaman Vaksinasi */}
        <div class="vax-summary-row">
          <span class="small">
            <b>Vaksin:</b>{" "}
            <span class="num">{counts().given}/{counts().total} sudah</span>
            <Show when={counts().missed > 0}> · <span class="num" style={{ color: "var(--rose)", "font-weight": 700 }}>{counts().missed} terlewat</span></Show>
            <Show when={counts().due > 0}> · <span class="num muted">{counts().due} terjadwal</span></Show>
          </span>
          <Show when={props.onOpenVaccines}>
            <button type="button" class="btn btn-outline btn-sm" onClick={() => props.onOpenVaccines?.()}>
              Kelola di halaman Vaksinasi →
            </button>
          </Show>
        </div>

        <div class="monitor-section-title" style={{ "margin-top": "18px" }}>Rujukan</div>
        <Show
          when={c().active_referral}
          fallback={
            <div>
              <p class="small muted" style={{ margin: "0 0 8px" }}>
                Belum ada rujukan aktif. Kandidat rujukan yang dibuat di sini diputuskan bidan di menu Rujukan, lalu dikirim ke {props.puskesmasName ?? "Puskesmas"}.
              </p>
              <div class="postpone-row">
                <input
                  type="text"
                  placeholder="Alasan rujukan… (mis. BB turun 2 bulan, penanda BGM)"
                  value={referralReason()}
                  onInput={(e) => setReferralReason(e.currentTarget.value)}
                />
                <button
                  class="btn btn-amber btn-sm"
                  disabled={props.busyRef || !referralReason().trim()}
                  onClick={() => { props.onCreateReferral(c(), referralReason().trim()); setReferralReason(""); }}
                >
                  {props.busyRef ? "Membuat…" : "Buat Kandidat Rujukan"}
                </button>
              </div>
            </div>
          }
        >
          {(r: any) => (
            <div class="monitor-box warn">
              <div style={{ display: "flex", "justify-content": "space-between", "align-items": "center", gap: "8px", "flex-wrap": "wrap" }}>
                <span class={`chip chip-${REFERRAL_STATUS_TONE[r().status] ?? "grey"}`}>
                  {REFERRAL_STATUS_LABEL[r().status] ?? r().status}
                </span>
                <Show when={props.onOpenReferrals}>
                  <button type="button" class="btn btn-outline btn-sm" onClick={() => props.onOpenReferrals?.()}>
                    Buka menu Rujukan →
                  </button>
                </Show>
              </div>
              <div class="small" style={{ "margin-top": "6px" }}>{r().reason}</div>
              <div class="small muted" style={{ "margin-top": "2px" }}>
                Tujuan: {r().destination_puskesmas ?? props.puskesmasName ?? "Puskesmas"} · Sumber: {r().source_label ?? "—"}
              </div>
              <div style={{ "margin-top": "8px" }}>
                <ReferralStepper stepIndex={r().step_index ?? -1} rejected={r().status === "REJECTED"} />
              </div>
            </div>
          )}
        </Show>

        <div style={{ display: "flex", "justify-content": "flex-end", "align-items": "center", gap: "10px", "margin-top": "16px" }}>
          <span class="small muted">Tekan <b>Esc</b> untuk menutup</span>
          <button type="button" class="btn btn-outline btn-sm" onClick={() => props.onClose()}>Tutup</button>
        </div>
      </div>
    </div>
  );
}
