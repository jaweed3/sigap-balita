import { createSignal, Show } from "solid-js";
import UserProfileCards, {
  cycleProfileLabel,
  type ProfileRow,
} from "../../components/UserProfileCards";
import type { PublicUser } from "../../../shared/types";
import ChangePasswordForm from "../../components/ChangePasswordForm";
import { playSuccess, setSfxEnabled, sfxEnabled } from "../../lib/sfx";

interface Props {
  user: PublicUser;
  summary: any | null;
  onHelp: () => void;
  onLogout: () => void;
}

/**
 * Pengaturan kader: kartu profil (frame "profile" FigCraft) — identitas &
 * wilayah tugas. Koneksi WA/posyandu tetap milik bidan; nomor WA pribadi
 * kader tidak tersimpan di sistem sehingga tidak ada barisnya, dan tidak
 * ada tombol edit palsu untuk field yang diatur bidan.
 */
export default function KaderSettingsPage(props: Props) {
  const [sfxOn, setSfxOn] = createSignal(sfxEnabled());
  function toggleSfx() {
    const next = !sfxOn();
    setSfxOn(next);
    setSfxEnabled(next);
    if (next) playSuccess();
  }
  const assignments = () => props.summary?.assignments ?? [];
  const rts = () => (props.summary?.assignment_rts ?? []) as string[];

  const rows = (): ProfileRow[] => {
    const wilayah =
      assignments().length > 0
        ? assignments()
            .map(
              (a: any) => `${a.rt_rw}${a.dasawisma ? ` · ${a.dasawisma}` : ""}`,
            )
            .join(", ")
        : rts().length > 0
          ? rts().join(", ")
          : "Belum ada penugasan RT dari bidan";
    const p = props.summary?.posyandu;
    const list: ProfileRow[] = [
      { label: "Wilayah Tugas", value: wilayah },
      {
        label: "Posyandu",
        value: p?.name
          ? p.village
            ? `${p.name} · ${p.village}`
            : p.name
          : "—",
      },
    ];
    const cycle = cycleProfileLabel(props.summary?.cycle);
    if (cycle) list.push({ label: "Siklus Berjalan", value: cycle });
    return list;
  };

  return (
    <UserProfileCards user={props.user} rows={rows()}>
      <div class="user-profile-actions">
        <button type="button" class="btn" onClick={() => props.onLogout()}>
          Keluar
        </button>
        <button
          type="button"
          class="btn btn-outline"
          onClick={() => props.onHelp()}
        >
          Buka Panduan
        </button>
        <button
          type="button"
          class="btn btn-outline"
          aria-pressed={sfxOn()}
          onClick={toggleSfx}
        >
          Suara aksi: {sfxOn() ? "Nyala" : "Mati"}
        </button>
      </div>
      <p class="small muted" style={{ "margin-top": "10px" }}>
        Suara aplikasi mati secara bawaan; nyalakan hanya bila kamu mau.
      </p>
      <p class="small muted" style={{ "margin-top": "14px" }}>
        <Show
          when={props.user.is_demo}
          fallback="Koneksi WhatsApp posyandu, persetujuan tugas, dan rujukan dikelola bidan — wilayah tugasmu diatur oleh bidan di Pengaturan."
        >
          Mode demo: data contoh bersifat sintetis. Akun aslimu dikelola bidan
          dari sesi production.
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
  );
}
