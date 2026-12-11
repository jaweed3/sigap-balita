import { For, Show } from "solid-js";
import type { PublicUser } from "../../../shared/types";

interface Props {
  user: PublicUser;
  summary: any | null;
  onHelp: () => void;
  onLogout: () => void;
}

/** Pengaturan kader: identitas & wilayah tugas saja — koneksi WA/posyandu tetap milik bidan. */
export default function KaderSettingsPage(props: Props) {
  const assignments = () => props.summary?.assignments ?? [];
  const rts = () => (props.summary?.assignment_rts ?? []) as string[];
  return (
    <div class="panel">
      <h2 style={{ margin: "0 0 12px" }}>Profil kader</h2>
      <div style={{ display: "grid", gap: "10px" }} class="small">
        <div>
          <span class="muted">Nama:</span> <b>{props.user.display_name}</b>
        </div>
        <div>
          <span class="muted">Username:</span>{" "}
          <span class="num">{props.user.username}</span>
        </div>
        <div>
          <span class="muted">Posyandu:</span>{" "}
          {props.summary?.posyandu?.name ?? "—"}
          {props.summary?.posyandu?.village
            ? ` · ${props.summary.posyandu.village}`
            : ""}
        </div>
        <div>
          <span class="muted">Wilayah tugas:</span>{" "}
          <Show
            when={assignments().length > 0}
            fallback={
              <span>
                {rts().length > 0
                  ? rts().join(", ")
                  : "belum ada penugasan RT dari bidan"}
              </span>
            }
          >
            <For each={assignments()}>
              {(a: any) => (
                <div>
                  · {a.rt_rw}
                  {a.dasawisma ? ` · ${a.dasawisma}` : ""}
                </div>
              )}
            </For>
          </Show>
        </div>
        <Show when={props.summary?.cycle}>
          <div>
            <span class="muted">Siklus berjalan:</span>{" "}
            {props.summary.cycle.period_label} ({props.summary.cycle.status})
          </div>
        </Show>
      </div>
      <div
        style={{
          display: "flex",
          gap: "8px",
          "margin-top": "18px",
          "flex-wrap": "wrap",
        }}
      >
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={props.onHelp}
        >
          Buka kembali panduan
        </button>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={props.onLogout}
        >
          Keluar
        </button>
      </div>
      <div class="small muted" style={{ "margin-top": "14px" }}>
        Koneksi WhatsApp posyandu, persetujuan tugas, dan rujukan dikelola bidan
        — halaman ini hanya untuk melihat profil dan wilayah tugasmu.
      </div>
    </div>
  );
}
