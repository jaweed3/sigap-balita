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
  onMount(async () => {
    try {
      setAuditData((await bidanApi.auditTrail()).audit_trail ?? []);
    } catch {
      setAuditData([]);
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
          agentRunModeIsFallback={
            data().agentRun?.mode === "DETERMINISTIC_FALLBACK"
          }
          sfxOn={sfxOn()}
          onToggleSfx={toggleSfx}
          auditTrail={auditTrail()}
          showAllAudit={showAllAudit()}
          onToggleShowAllAudit={() => setShowAllAudit(!showAllAudit())}
        />
      </Show>
    </>
  );
}
