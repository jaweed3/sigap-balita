import { Show } from "solid-js";
import type { BidanSettings } from "@client/api";
import ScanConfigForm from "@client/features/bidan/settings/ScanConfigForm";
import type { ActFn } from "@client/features/bidan/shared/types";
import { SettingsSectionHead } from "@client/features/bidan/settings/settingsShared";

export default function ScanSettingsSection(props: {
  settings: BidanSettings | null;
  settingsError: string;
  act: ActFn;
  busy: boolean;
  onSaved: (next: BidanSettings) => void;
}) {
  return (
    <>
      <SettingsSectionHead
        id="settings-scan"
        title="Agen &amp; Pindaian"
        desc="Aturan yang dipakai agen saat menyusun antrean kunjungan."
      />
      <Show
        when={props.settings}
        fallback={
          <div class="panel">
            <p class="small muted" style={{ margin: 0 }}>
              {props.settingsError || "Memuat pengaturan bidan…"}
            </p>
          </div>
        }
      >
        {(s) => (
          <ScanConfigForm
            initial={s().scan_config}
            act={props.act}
            busy={props.busy}
            onSaved={props.onSaved}
          />
        )}
      </Show>
    </>
  );
}
