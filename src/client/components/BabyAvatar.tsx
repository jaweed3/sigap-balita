import female1 from "../assets/female1.webp";
import female2 from "../assets/female2.webp";
import male1 from "../assets/male1.webp";
import male2 from "../assets/male2.webp";
import { childDisplayName } from "../lib/format";

/**
 * Foto profil balita — komponen presentasi murni.
 * Jenis kelamin dari data (`sex`), varian 1/2 dipilih dari nomor
 * alias (BAL-001, BAL-002, …) supaya foto tiap anak konsisten
 * di semua layar tanpa perlu kolom foto baru di database.
 */
export default function BabyAvatar(props: {
  child: {
    sex?: string | null;
    child_alias?: string | null;
    child_name?: string | null;
  };
  size?: number;
}) {
  const alias = props.child.child_alias ?? "";
  const digits = /\d+/.exec(alias)?.[0];
  const num = digits ? parseInt(digits, 10) : 0;
  const second = num % 2 === 0;
  const src =
    props.child.sex === "P"
      ? second
        ? female2
        : female1
      : second
        ? male2
        : male1;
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
