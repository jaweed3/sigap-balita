import type { BidanSettings } from "@client/api";
import KaderAssignmentsForm from "@client/features/bidan/settings/KaderAssignmentsForm";
import type { ActFn } from "@client/features/bidan/shared/types";
import { SettingsSectionHead } from "@client/features/bidan/settings/settingsShared";

export default function AssignmentsSettingsSection(props: {
  settings: BidanSettings;
  act: ActFn;
  busy: boolean;
  onSaved: (next: BidanSettings) => void;
}) {
  return (
    <>
      <SettingsSectionHead
        id="settings-assignments"
        title="Penugasan Kader"
        desc="Wilayah RT/RW tiap kader untuk tugas kunjungan."
      />
      <KaderAssignmentsForm
        initial={props.settings.kader_assignments}
        act={props.act}
        busy={props.busy}
        onSaved={props.onSaved}
      />
    </>
  );
}
