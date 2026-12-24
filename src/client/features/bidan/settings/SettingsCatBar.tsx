import { For } from "solid-js";
import {
  SETTINGS_CATEGORIES,
  type SettingsCategory,
} from "@client/features/bidan/settings/settingsShared";

export default function SettingsCatBar(props: {
  activeCat: SettingsCategory;
  onSelect: (id: SettingsCategory) => void;
}) {
  return (
    <div class="settings-catbar" role="group" aria-label="Kategori pengaturan">
      <For each={SETTINGS_CATEGORIES}>
        {(c) => (
          <button
            type="button"
            class={`settings-catbtn${props.activeCat === c.id ? " active" : ""}`}
            aria-pressed={props.activeCat === c.id}
            onClick={() => props.onSelect(c.id)}
          >
            {c.icon()}
            <span>{c.label}</span>
          </button>
        )}
      </For>
    </div>
  );
}
