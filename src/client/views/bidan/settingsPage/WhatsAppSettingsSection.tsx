import WhatsAppConnectionPanel from "../../../components/WhatsAppConnectionPanel";
import { SettingsSectionHead } from "./settingsShared";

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
