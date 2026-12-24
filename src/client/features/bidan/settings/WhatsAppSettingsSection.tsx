import WhatsAppConnectionPanel from "@client/components/WhatsAppConnectionPanel";
import { SettingsSectionHead } from "@client/features/bidan/settings/settingsShared";

export default function WhatsAppSettingsSection() {
  return (
    <>
      <SettingsSectionHead
        id="settings-wa"
        title="WhatsApp"
        desc="Koneksi WhatsApp posyandu untuk pesan ke kader dan ibu."
      />
      <WhatsAppConnectionPanel />
    </>
  );
}
