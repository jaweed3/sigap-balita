import { createSignal, For, onMount, Show } from "solid-js";
import WhatsAppConnectionPanel from "../../components/WhatsAppConnectionPanel";
import { fmtDateOnly } from "../../lib/format";
import { playSuccess, setSfxEnabled, sfxEnabled } from "../../lib/sfx";
import type { PublicUser } from "../../../shared/types";
import { bidanApi, type BidanSettings } from "../../api";
import ScanConfigForm from "./ScanConfigForm";
import MessageTemplateForm from "./MessageTemplateForm";
import KaderAssignmentsForm from "./KaderAssignmentsForm";
import type { ActFn } from "./types";

interface SettingsPageProps {
  data: any;
  user: PublicUser;
  onLogout: () => void;
  act: ActFn;
  busy: boolean;
}

const AUDIT_PREVIEW_COUNT = 5;

/**
 * Halaman Pengaturan: yang paling sering diubah bidan di atas
 * (aturan pindaian, template, penugasan), koneksi/akun/riwayat di bawah.
 */
export default function SettingsPage(props: SettingsPageProps) {
  const data = () => props.data;
  const [sfxOn, setSfxOn] = createSignal(sfxEnabled());
  const [settings, setSettings] = createSignal<BidanSettings | null>(null);
  const [settingsError, setSettingsError] = createSignal("");
  const [showAllAudit, setShowAllAudit] = createSignal(false);

  onMount(async () => {
    try {
      setSettings(await bidanApi.settings());
    } catch (e: unknown) {
      setSettingsError(
        e instanceof Error ? e.message : "Pengaturan belum bisa dimuat.",
      );
    }
  });

  function toggleSfx() {
    const next = !sfxOn();
    setSfxOn(next);
    setSfxEnabled(next);
    if (next) playSuccess();
  }

  const auditTrail = () => (data().audit_trail ?? []) as any[];

  /** Entri beruntun identik (aktor+aksi+tanggal) digabung dengan hitungan ×N. */
  const groupedAudit = () => {
    const groups: any[] = [];
    for (const a of auditTrail()) {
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
  };

  const visibleAudit = () =>
    showAllAudit()
      ? groupedAudit()
      : groupedAudit().slice(0, AUDIT_PREVIEW_COUNT);

  return (
    <>
      <Show
        when={settings()}
        fallback={
          <div class="panel" id="settings-scan">
            <h2>Aturan pindaian &amp; penugasan</h2>
            <p class="small muted" style={{ margin: 0 }}>
              {settingsError() || "Memuat pengaturan bidan…"}
            </p>
          </div>
        }
      >
        {(s) => (
          <>
            <div id="settings-scan" style={{ "scroll-margin-top": "64px" }}>
              <ScanConfigForm
                initial={s().scan_config}
                act={props.act}
                busy={props.busy}
                onSaved={(next) => setSettings(next)}
              />
            </div>
            <div class="split-2">
              <div
                id="settings-template"
                style={{ "scroll-margin-top": "64px" }}
              >
                <MessageTemplateForm
                  initial={s().message_templates.REMINDER_PARENT}
                  act={props.act}
                  busy={props.busy}
                  onSaved={(next) => setSettings(next)}
                />
              </div>
              <div
                id="settings-assignments"
                style={{ "scroll-margin-top": "64px" }}
              >
                <KaderAssignmentsForm
                  initial={s().kader_assignments}
                  act={props.act}
                  busy={props.busy}
                  onSaved={(next) => setSettings(next)}
                />
              </div>
            </div>
          </>
        )}
      </Show>

      <div class="split-2">
        <div id="settings-wa" style={{ "scroll-margin-top": "64px" }}>
          <WhatsAppConnectionPanel />
        </div>
        <div>
          <div class="panel">
            <h2>Akun saya</h2>
            <div style={{ display: "grid", gap: "6px" }}>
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
          </div>
        </div>
      </div>
      <div
        class="panel"
        id="settings-account"
        style={{ "scroll-margin-top": "64px" }}
      >
        <h2>Mode agen</h2>
        <p class="small muted" style={{ margin: "0 0 6px" }}>
          Pindaian terakhir berjalan{" "}
          <b>
            {data().agentRun?.mode === "DETERMINISTIC_FALLBACK"
              ? "dalam mode cadangan (tanpa AI)"
              : "dengan bantuan AI"}
          </b>
          .
        </p>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          style={{ "margin-top": "10px" }}
          onClick={toggleSfx}
        >
          Suara aksi: {sfxOn() ? "Nyala" : "Mati"}
        </button>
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
            when={auditTrail().length > 0}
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
                    <span class="small muted num">
                      {fmtDateOnly(a.created_at)}
                    </span>
                  </div>
                )}
              </For>
            </div>
            <Show when={groupedAudit().length > AUDIT_PREVIEW_COUNT}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                style={{ "margin-top": "10px" }}
                onClick={() => setShowAllAudit(!showAllAudit())}
              >
                {showAllAudit()
                  ? "Tampilkan lebih sedikit"
                  : `Lihat semua riwayat (${groupedAudit().length})`}
              </button>
            </Show>
          </Show>
        </div>
      </div>
    </>
  );
}
