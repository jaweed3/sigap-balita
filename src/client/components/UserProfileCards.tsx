import { For, Show, type JSX } from "solid-js";
import type { PublicUser } from "../../shared/types";
import { periodLabelHuman } from "../lib/format";

export interface ProfileRow {
  label: string;
  value: string;
}

const CYCLE_STATUS_LABEL: Record<string, string> = {
  PENDING_MIDWIFE_APPROVAL: "Menunggu persetujuan bidan",
  DISPATCHED: "Terkirim ke kader",
  CLOSED: "Ditutup",
  DRAFT: "Draf",
};

/** Label siklus berjalan untuk baris profil (periode + status bahasa manusia). */
export function cycleProfileLabel(
  cycle: { period_label: string; status: string } | null | undefined,
): string | null {
  if (!cycle) return null;
  const status = CYCLE_STATUS_LABEL[cycle.status];
  const period = periodLabelHuman(cycle.period_label);
  return status ? `${period} — ${status}` : period;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function roleLabel(role: string): string {
  return role === "BIDAN" ? "Bidan" : "Kader";
}

/**
 * Kartu profil pengguna (frame "profile" FigCraft): kartu identitas di kiri
 * (avatar inisial, nama, peran, @username), kartu rincian di kanan berbaris
 * label/nilai. Dipakai Pengaturan kader & bidan — isi baris dan aksi
 * (children, mis. tombol Keluar) diserahkan pemanggil sesuai data sungguhan
 * yang tersedia; tidak ada kontrol edit palsu untuk field yang dikelola
 * pihak lain.
 */
export default function UserProfileCards(props: {
  user: PublicUser;
  rows: ProfileRow[];
  children?: JSX.Element;
}) {
  return (
    <div class="user-profile-grid">
      <section class="panel user-profile-id">
        <div class="user-profile-avatar" aria-hidden="true">
          {initials(props.user.display_name)}
        </div>
        <h2 class="user-profile-name">{props.user.display_name}</h2>
        <div class="user-profile-role">{roleLabel(props.user.role)}</div>
        <div class="small muted num">@{props.user.username}</div>
      </section>

      <section class="panel user-profile-detail">
        <div class="user-profile-rows">
          <For each={props.rows}>
            {(row) => (
              <div class="user-profile-row">
                <span class="user-profile-label">{row.label}</span>
                <span class="user-profile-value">{row.value}</span>
              </div>
            )}
          </For>
        </div>
        <Show when={props.children}>{(kids) => kids()}</Show>
      </section>
    </div>
  );
}
