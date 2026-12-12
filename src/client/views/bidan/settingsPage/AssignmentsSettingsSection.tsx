import type { BidanSettings } from "../../../api";
import KaderAssignmentsForm from "../KaderAssignmentsForm";
import type { ActFn } from "../types";
import { SettingsSectionHead } from "./settingsShared";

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
