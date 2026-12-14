import UserProfileCards, {
  cycleProfileLabel,
  type ProfileRow,
} from "../../../components/UserProfileCards";
import type { PublicUser } from "../../../../shared/types";
import ChangePasswordForm from "../../../components/ChangePasswordForm";
import { SettingsSectionHead } from "./settingsShared";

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
          <button
            type="button"
            class="btn btn-outline"
            disabled
            title="Akun demo tidak bisa dihapus"
          >
            Hapus Akun
          </button>
        </div>
        <p class="small muted" style={{ "margin-top": "14px" }}>
          Aturan pindaian, template pesan, penugasan kader, dan koneksi WhatsApp
          posyandu diatur di seksi-seksi di bawah ini. Akun demo tidak bisa
          dihapus.
        </p>
        <ChangePasswordForm />
      </UserProfileCards>
    </>
  );
}
