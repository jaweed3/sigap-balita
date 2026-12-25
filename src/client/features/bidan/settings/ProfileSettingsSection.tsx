import { Show } from "solid-js";
import UserProfileCards, {
  cycleProfileLabel,
  type ProfileRow,
} from "@client/components/UserProfileCards";
import type { PublicUser } from "@shared/types";
import ChangePasswordForm from "@client/components/ChangePasswordForm";
import { SettingsSectionHead } from "@client/features/bidan/settings/settingsShared";

export default function ProfileSettingsSection(props: {
  data: any;
  user: PublicUser;
  onLogout: () => void;
}) {
  const profileRows = (): ProfileRow[] => {
    const p = props.data.posyandu;
    const rows: ProfileRow[] = [
      {
        label: "Posyandu",
        value: p?.name
          ? p.village
            ? `${p.name} · ${p.village}`
            : p.name
          : "—",
      },
      { label: "Puskesmas", value: p?.puskesmas_name ?? "—" },
    ];
    const cycle = cycleProfileLabel(props.data.cycle);
    if (cycle) rows.push({ label: "Siklus Berjalan", value: cycle });
    return rows;
  };

  return (
    <>
      <SettingsSectionHead
        first
        title="Profil"
        desc="Identitas akun dan posyandu binaan Anda."
      />
      <UserProfileCards user={props.user} rows={profileRows()}>
        <div class="user-profile-actions">
          <button type="button" class="btn" onClick={() => props.onLogout()}>
            Keluar
          </button>
        </div>
        <p class="small muted" style={{ "margin-top": "14px" }}>
          <Show
            when={props.user.is_demo}
            fallback="Aturan pindaian, template pesan, penugasan kader, dan koneksi WhatsApp posyandu diatur di seksi-seksi di bawah ini."
          >
            Mode demo: data contoh bersifat sintetis dan dapat di-reset dari
            Evaluasi &amp; WA. Pengelolaan akun asli hanya dari sesi production.
          </Show>
        </p>
        <Show
          when={!props.user.is_demo}
          fallback={
            <p class="small muted" style={{ "margin-top": "20px" }}>
              Akun demo tidak punya kata sandi untuk diganti — masuk lewat Login
              Demo.
            </p>
          }
        >
          <ChangePasswordForm />
        </Show>
      </UserProfileCards>
    </>
  );
}
