import type { BidanSettings } from "../../../api";
import MessageTemplateForm from "../MessageTemplateForm";
import type { ActFn } from "../types";
import { SettingsSectionHead } from "./settingsShared";

export default function TemplateSettingsSection(props: {
  settings: BidanSettings;
  act: ActFn;
  busy: boolean;
  onSaved: (next: BidanSettings) => void;
}) {
  return (
    <>
      <SettingsSectionHead
        id="settings-template"
        title="Template Pesan"
        desc="Teks WhatsApp yang dikirim ke ibu — perubahan berlaku untuk pesan berikutnya."
      />
      <MessageTemplateForm
        initial={props.settings.message_templates.REMINDER_PARENT}
        act={props.act}
        busy={props.busy}
        onSaved={props.onSaved}
      />
      <div style={{ "margin-top": "14px" }}>
        <MessageTemplateForm
          initial={props.settings.message_templates.PRE_REMINDER_PARENT}
          code="PRE_REMINDER_PARENT"
          title="Template pengingat hari posyandu (H-2/H-1)"
          act={props.act}
          busy={props.busy}
          onSaved={props.onSaved}
        />
      </div>
    </>
  );
}
