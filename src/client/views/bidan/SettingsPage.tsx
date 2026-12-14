import { createSignal, onMount, Show } from "solid-js";
import { playSuccess, setSfxEnabled, sfxEnabled } from "../../lib/sfx";
import type { PublicUser } from "../../../shared/types";
import { bidanApi, type BidanSettings } from "../../api";
import type { ActFn } from "./types";
import AssignmentsSettingsSection from "./settingsPage/AssignmentsSettingsSection";
import OtherSettingsSection from "./settingsPage/OtherSettingsSection";
import ProfileSettingsSection from "./settingsPage/ProfileSettingsSection";
import ScanSettingsSection from "./settingsPage/ScanSettingsSection";
import SettingsCatBar from "./settingsPage/SettingsCatBar";
import type { SettingsCategory } from "./settingsPage/settingsShared";
import TemplateSettingsSection from "./settingsPage/TemplateSettingsSection";
import WhatsAppSettingsSection from "./settingsPage/WhatsAppSettingsSection";
import UsersSettingsSection from "./settingsPage/UsersSettingsSection";

interface SettingsPageProps {
  data: any;
  user: PublicUser;
  onLogout: () => void;
  act: ActFn;
  busy: boolean;
}

/**
 * Halaman Pengaturan bidan, terpisah per urusan:
 * Profil → Agen & Pindaian → Template Pesan → Penugasan Kader →
 * WhatsApp → Lainnya (mode agen, suara, riwayat).
 */
export default function SettingsPage(props: SettingsPageProps) {
  const data = () => props.data;
  const [sfxOn, setSfxOn] = createSignal(sfxEnabled());
  const [settings, setSettings] = createSignal<BidanSettings | null>(null);
  const [settingsError, setSettingsError] = createSignal("");
  const [activeCat, setActiveCat] = createSignal<SettingsCategory>("semua");
  const showCat = (id: SettingsCategory) =>
    activeCat() === "semua" || activeCat() === id;
  const [showAllAudit, setShowAllAudit] = createSignal(false);

  // Jejak audit dimuat halaman ini sendiri (dulu menumpang /summary).
  const [auditData, setAuditData] = createSignal<any[]>([]);
  const [auditTotal, setAuditTotal] = createSignal<number | undefined>(
    undefined,
  );
  onMount(async () => {
    try {
      const res = await bidanApi.auditTrail();
      setAuditData(res.audit_trail ?? []);
      setAuditTotal(res.audit_trail_total ?? res.audit_trail?.length);
    } catch {
      setAuditData([]);
      setAuditTotal(undefined);
    }
  });

  // Mode run agen terakhir juga dimuat sendiri dari /agent-trace — /summary
  // sejak pemecahan read-path tidak lagi membawa `agentRun`, jadi membaca
  // data().agentRun selalu undefined dan label mode selalu jatuh ke "AI".
  const [agentModeIsFallback, setAgentModeIsFallback] = createSignal(false);
  onMount(async () => {
    try {
      const trace = await bidanApi.agentTrace();
      setAgentModeIsFallback(trace.agentRun?.mode === "DETERMINISTIC_FALLBACK");
    } catch {
      setAgentModeIsFallback(false);
    }
  });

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

  const auditTrail = () => auditData() as any[];

  return (
    <>
      <SettingsCatBar activeCat={activeCat()} onSelect={setActiveCat} />

      <Show when={showCat("profil")}>
        <ProfileSettingsSection
          data={data()}
          user={props.user}
          onLogout={props.onLogout}
        />
      </Show>

      <Show when={showCat("agen")}>
        <ScanSettingsSection
          settings={settings()}
          settingsError={settingsError()}
          act={props.act}
          busy={props.busy}
          onSaved={(next) => setSettings(next)}
        />
      </Show>

      <Show when={settings()}>
        {(s) => (
          <>
            <Show when={showCat("template")}>
              <TemplateSettingsSection
                settings={s()}
                act={props.act}
                busy={props.busy}
                onSaved={(next) => setSettings(next)}
              />
            </Show>

            <Show when={showCat("penugasan")}>
              <Show when={!props.user.is_demo}>
                <UsersSettingsSection act={props.act} busy={props.busy} />
              </Show>
              <AssignmentsSettingsSection
                settings={s()}
                act={props.act}
                busy={props.busy}
                onSaved={(next) => setSettings(next)}
              />
            </Show>
          </>
        )}
      </Show>

      <Show when={showCat("whatsapp")}>
        <WhatsAppSettingsSection />
      </Show>

      <Show when={showCat("lainnya")}>
        <OtherSettingsSection
          agentRunModeIsFallback={agentModeIsFallback()}
          sfxOn={sfxOn()}
          onToggleSfx={toggleSfx}
          auditTrail={auditTrail()}
          auditTotal={auditTotal()}
          showAllAudit={showAllAudit()}
          onToggleShowAllAudit={() => setShowAllAudit(!showAllAudit())}
        />
      </Show>
    </>
  );
}
