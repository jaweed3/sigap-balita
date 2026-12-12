import { Show, type JSX } from "solid-js";
import {
  IconBot,
  IconClipboard,
  IconEval,
  IconListOrdered,
  IconMapPin,
  IconSettings,
  IconUsers,
} from "../../../components/Icons";

export type SettingsCategory =
  | "semua"
  | "profil"
  | "agen"
  | "template"
  | "penugasan"
  | "whatsapp"
  | "lainnya";

/** Tab kategori ikon di atas Pengaturan (pola sidebar Settings referensi). */
export const SETTINGS_CATEGORIES: {
  id: SettingsCategory;
  label: string;
  icon: () => JSX.Element;
}[] = [
  { id: "semua", label: "Semua", icon: () => <IconListOrdered size={16} /> },
  { id: "profil", label: "Profil", icon: () => <IconUsers size={16} /> },
  { id: "agen", label: "Agen & Pindaian", icon: () => <IconBot size={16} /> },
  {
    id: "template",
    label: "Template Pesan",
    icon: () => <IconClipboard size={16} />,
  },
  { id: "penugasan", label: "Penugasan Kader", icon: () => <IconMapPin /> },
  { id: "whatsapp", label: "WhatsApp", icon: () => <IconEval /> },
  { id: "lainnya", label: "Lainnya", icon: () => <IconSettings /> },
];

/** Kepala seksi Pengaturan — satu urusan per seksi, bukan panel-panel campur. */
export function SettingsSectionHead(props: {
  title: string;
  desc?: string;
  id?: string;
  first?: boolean;
}) {
  return (
    <div
      class="settings-section-head"
      id={props.id}
      style={props.first ? { "margin-top": "0" } : undefined}
    >
      <h2>{props.title}</h2>
      <Show when={props.desc}>
        <p class="small muted">{props.desc}</p>
      </Show>
    </div>
  );
}
