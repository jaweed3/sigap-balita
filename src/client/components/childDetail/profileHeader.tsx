import { Show } from "solid-js";
import BabyAvatar from "@client/components/BabyAvatar";
import { ageLabel, childDisplayName, motherLabel } from "@client/lib/format";

interface ProfileHeaderProps {
  child: any;
  editing: boolean;
  canEdit: boolean;
  onStartEdit: () => void;
}

/** Kepala popup profil: identitas anak & ibu, status pantauan, tombol edit. */
export default function ProfileHeader(props: ProfileHeaderProps) {
  const c = () => props.child;
  const editing = () => props.editing;

  return (
    <div
      style={{
        display: "flex",
        "justify-content": "space-between",
        "align-items": "flex-start",
        gap: "12px",
      }}
    >
      <div
        style={{
          display: "flex",
          gap: "14px",
          "align-items": "center",
          "min-width": "0",
        }}
      >
        <BabyAvatar child={c()} size={68} />
        <div style={{ "min-width": "0" }}>
          <div class="onboard-tag" style={{ "margin-bottom": "4px" }}>
            {motherLabel(c())} · {c().rt_rw}
            {c().dasawisma ? ` · ${c().dasawisma}` : ""}
          </div>
          <h2 style={{ margin: 0 }}>{childDisplayName(c())}</h2>
          <div class="small muted">
            {c().sex === "L" ? "Laki-laki" : "Perempuan"} · usia{" "}
            {ageLabel(c().date_of_birth)}
            <Show when={c().birth_weight_kg}>
              {" "}
              · BB lahir {Number(c().birth_weight_kg).toFixed(2)} kg
            </Show>
            {" · "}
            {c().has_kia_book ? "Buku KIA ada" : "Tanpa Buku KIA"}
          </div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          gap: "8px",
          "flex-wrap": "wrap",
        }}
      >
        <span
          class={`chip ${c().needs_attention ? "chip-amber" : "chip-green"}`}
        >
          {c().needs_attention ? "Perlu Perhatian" : "Terpantau"}
        </span>
        <Show when={props.canEdit && !editing()}>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => props.onStartEdit()}
          >
            Edit profil
          </button>
        </Show>
      </div>
    </div>
  );
}
