import { fmtDateOnly, IMMUNIZATION_STATUS_LABEL } from "@client/lib/format";

/**
 * Chip status vaksin per antigen — komponen kecil presentasi murni.
 * Warna dari `dose_status` backend: GIVEN hijau (✓), DUE abu-abu (○),
 * MISSED merah (!). Klik = pilih antigen untuk diedit di halaman Vaksinasi.
 */
export default function VaccineChip(props: {
  imm: any;
  selected?: boolean;
  onSelect?: (imm: any) => void;
}) {
  const im = () => props.imm;
  const mark = () =>
    im().dose_status === "GIVEN"
      ? "✓"
      : im().dose_status === "MISSED"
        ? "!"
        : "○";
  const title =
    `${im().antigen} · ${IMMUNIZATION_STATUS_LABEL[im().dose_status] ?? im().dose_status}` +
    (im().date_given ? ` · ${fmtDateOnly(im().date_given)}` : "") +
    (im().due_date ? ` · jatuh tempo ${fmtDateOnly(im().due_date)}` : "");

  return (
    <button
      type="button"
      class={`vax-chip vax-chip-${im().dose_status.toLowerCase()} ${props.selected ? "selected" : ""}`}
      title={title}
      aria-pressed={props.selected ?? undefined}
      aria-label={title}
      onClick={() => props.onSelect?.(im())}
    >
      <span aria-hidden="true">{mark()}</span> {im().antigen}
    </button>
  );
}
