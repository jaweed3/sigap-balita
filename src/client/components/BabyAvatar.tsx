import female1 from "@client/assets/female1.webp";
import female2 from "@client/assets/female2.webp";
import male1 from "@client/assets/male1.webp";
import male2 from "@client/assets/male2.webp";
import { avatarKindFor, type AvatarKind } from "@client/lib/avatarKind";
import { childDisplayName } from "@client/lib/format";

/** Siluet netral bila jenis kelamin belum terisi/tidak dikenal (issue #10). */
const NEUTRAL_AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23e9efe6'/%3E%3Ccircle cx='32' cy='24' r='11' fill='%238fa08f'/%3E%3Cpath d='M10 56c4-11 12-16 22-16s18 5 22 16z' fill='%238fa08f'/%3E%3C/svg%3E";

const AVATAR_SRC: Record<AvatarKind, string> = {
  female1,
  female2,
  male1,
  male2,
  neutral: NEUTRAL_AVATAR,
};

/**
 * Foto profil balita — komponen presentasi murni.
 * Avatar mengikuti jenis kelamin dari data (`sex` via avatarKindFor);
 * sex kosong/tak dikenal memakai siluet netral, bukan default laki-laki.
 * Varian 1/2 dipilih dari nomor alias supaya konsisten antar-layar
 * tanpa perlu kolom foto baru di database.
 */
export default function BabyAvatar(props: {
  child: {
    sex?: string | null;
    child_alias?: string | null;
    child_name?: string | null;
  };
  size?: number;
}) {
  const src = AVATAR_SRC[avatarKindFor(props.child)];
  const size = props.size ?? 48;
  return (
    <img
      src={src}
      alt={`Foto profil ${childDisplayName(props.child)}`}
      class="baby-avatar"
      width={size}
      height={size}
      loading="lazy"
      style={{ width: `${size}px`, height: `${size}px` }}
    />
  );
}
