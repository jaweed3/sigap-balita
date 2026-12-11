import { createSignal, For, Show } from "solid-js";
import WhatsAppConnectionPanel from "../../components/WhatsAppConnectionPanel";
import { fmtDateOnly } from "../../lib/format";
import { playApprove, setSfxEnabled, sfxEnabled } from "../../lib/sfx";
import type { PublicUser } from "../../../shared/types";

interface SettingsPageProps {
  data: any;
  user: PublicUser;
  onLogout: () => void;
}

/** Halaman Pengaturan: koneksi WhatsApp (Baileys), akun bidan, mode agen, dan riwayat audit. */
export default function SettingsPage(props: SettingsPageProps) {
  const data = () => props.data;
  const [sfxOn, setSfxOn] = createSignal(sfxEnabled());

  function toggleSfx() {
    const next = !sfxOn();
    setSfxOn(next);
    setSfxEnabled(next);
    if (next) playApprove();
  }

  return (
    <div class="split-2">
      <WhatsAppConnectionPanel />
      <div>
        <div class="panel">
          <h2>Akun saya</h2>
          <div style={{ display: "grid", gap: "6px", "margin-bottom": "14px" }}>
            <div
              style={{ display: "flex", "justify-content": "space-between" }}
            >
              <span class="muted">Nama</span>
              <strong>{props.user.display_name}</strong>
            </div>
            <div
              style={{ display: "flex", "justify-content": "space-between" }}
            >
              <span class="muted">Username</span>
              <span class="num">{props.user.username}</span>
            </div>
            <div
              style={{ display: "flex", "justify-content": "space-between" }}
            >
              <span class="muted">Peran</span>
              <span>Bidan</span>
            </div>
            <div
              style={{ display: "flex", "justify-content": "space-between" }}
            >
              <span class="muted">Posyandu</span>
              <span>{data().posyandu?.name ?? "—"}</span>
            </div>
            <div
              style={{ display: "flex", "justify-content": "space-between" }}
            >
              <span class="muted">Puskesmas</span>
              <span>{data().posyandu?.puskesmas_name ?? "—"}</span>
            </div>
          </div>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => props.onLogout()}
          >
            Keluar
          </button>
        </div>
        <div class="panel">
          <h2>Mode agen</h2>
          <p class="small muted" style={{ margin: "0 0 6px" }}>
            Pindaian terakhir berjalan dalam mode{" "}
            <b>
              {data().agentRun?.mode === "DETERMINISTIC_FALLBACK"
                ? "deterministik (fallback)"
                : "LLM"}
            </b>
            <Show when={data().agentRun?.model}>
              {" "}
              — model <span class="num">{data().agentRun.model}</span>
            </Show>
            .
          </p>
          <p class="small muted" style={{ margin: 0 }}>
            Agen dijalankan dari halaman Jejak Agen. Hasilnya selalu menunggu
            persetujuan bidan per anak.
          </p>
          <p style={{ margin: "10px 0 0" }}>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              onClick={toggleSfx}
            >
              Suara aksi: {sfxOn() ? "Nyala" : "Mati"}
            </button>
            <span class="small muted" style={{ "margin-left": "8px" }}>
              Bunyi pendek ala game saat menyetujui/menunda tugas.
            </span>
          </p>
          <div
            style={{
              "border-top": "1px solid var(--line)",
              "margin-top": "12px",
              "padding-top": "10px",
            }}
          >
            <div
              class="small"
              style={{ "font-weight": 700, "margin-bottom": "4px" }}
            >
              Riwayat perubahan
            </div>
            <Show
              when={(data().audit_trail ?? []).length > 0}
              fallback={
                <p class="muted small" style={{ margin: 0 }}>
                  Belum ada jejak audit.
                </p>
              }
            >
              <For each={data().audit_trail ?? []}>
                {(a: any) => (
                  <div class="trace-item">
                    <span
                      class={`chip ${a.actor_label === "Bidan" ? "chip-teal" : a.actor_label === "Agen" ? "chip-violet" : a.actor_label === "Kader" ? "chip-green" : "chip-grey"}`}
                    >
                      {a.actor_label}
                    </span>
                    <div style={{ flex: "1", "min-width": "0" }}>
                      <div class="small">{a.action_label}</div>
                      <Show when={a.decision_reason}>
                        <div class="small muted">“{a.decision_reason}”</div>
                      </Show>
                    </div>
                    <span class="small muted num">
                      {fmtDateOnly(a.created_at)}
                    </span>
                  </div>
                )}
              </For>
            </Show>
          </div>
        </div>
      </div>
    </div>
  );
}
