import { For, Show } from "solid-js";
import type { AgentBrief } from "./types";

/**
 * Panel hasil pindaian — SATU panel di atas halaman Pindaian Agen:
 * kalimat hasil, 3 statistik berbahasa manusia, beban kader per RT
 * sebagai teks polos, tombol utama pindai ulang, dan pemicu popup
 * cara kerja agen. Saran beban kader tidak dirender di sini (tidak ada
 * aksi penugasan di halaman ini); data audit tetap di server.
 */
export default function AgentBriefPanel(props: {
  brief?: AgentBrief;
  scanLabel: string;
  scanDisabled: boolean;
  busy: boolean;
  onRescan: () => void;
  onShowFlow: () => void;
}) {
  const brief = () => props.brief;
  const resultTitle = () => {
    const b = brief();
    if (!b) return "Belum ada hasil pindaian";
    return b.tasks_total > 0
      ? `${b.tasks_total} anak perlu dikunjungi`
      : "Belum ada anak yang perlu dikunjungi";
  };
  const resultSubline = () => {
    const b = brief();
    if (!b)
      return "Jalankan pindaian untuk menyusun daftar anak yang perlu dikunjungi dari data terakhir.";
    return b.pending > 0
      ? "Belum dikirim ke kader — menunggu keputusan Anda per anak."
      : "Tidak ada yang menunggu keputusan Anda.";
  };
  const coveragePct = () => {
    const d = brief()?.summary?.dPerS;
    return d == null ? "—" : `${Math.round(d)}%`;
  };

  return (
    <section class="panel brief-panel" aria-label="Hasil pindaian terakhir">
      <div class="agent-hero-head">
        <div style={{ "min-width": "0" }}>
          <h2 class="agent-result-title">{resultTitle()}</h2>
          <p class="small muted agent-result-sub">{resultSubline()}</p>
        </div>
        <div class="agent-hero-actions">
          <button
            type="button"
            id="agent-flow-trigger"
            class="btn btn-outline btn-sm"
            onClick={() => props.onShowFlow()}
          >
            Cara agen menyusun daftar →
          </button>
          <button
            type="button"
            class="btn btn-sm"
            disabled={props.busy || props.scanDisabled}
            onClick={() => props.onRescan()}
          >
            {props.scanLabel}
          </button>
        </div>
      </div>

      <div class="brief-stats">
        <div>
          <div class="brief-value num">{brief()?.tasks_total ?? "—"}</div>
          <div class="small muted">anak perlu dikunjungi</div>
        </div>
        <div>
          <div class="brief-value num">{brief()?.pending ?? "—"}</div>
          <div class="small muted">menunggu keputusan Anda</div>
        </div>
        <div>
          <div class="brief-value num">{coveragePct()}</div>
          <div class="small muted">datang ditimbang bulan ini</div>
          <Show when={brief()?.summary}>
            {(s) => <div class="small muted">dari {s().S} anak terdaftar</div>}
          </Show>
        </div>
      </div>

      <Show when={brief()?.rt_drop}>
        {(rd) => (
          <p class="brief-warn small">
            Cakupan timbang paling turun di {rd().rt_rw}: {rd().rate_prev}% →{" "}
            {rd().rate_now}%.
          </p>
        )}
      </Show>

      <Show when={(brief()?.rt_load ?? []).length > 0}>
        <div class="brief-section-title">Beban kader per RT</div>
        <For each={brief()?.rt_load ?? []}>
          {(r) => (
            <p class="brief-rt-row">
              {r.rt_rw} — <span class="num">{r.pending}</span> tugas
              {r.kader_label ? ` · ${r.kader_label}` : ""}
            </p>
          )}
        </For>
      </Show>
    </section>
  );
}
