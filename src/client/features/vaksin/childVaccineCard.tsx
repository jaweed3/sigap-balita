import { For, Show } from "solid-js";
import BabyAvatar from "@client/components/BabyAvatar";
import VaccineChip from "@client/components/VaccineChip";
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  IMMUNIZATION_STATUS_LABEL,
  motherLabel,
} from "@client/lib/format";

interface ChildVaccineCardProps {
  child: any;
  visibleImms: any[];
  selectedKey: string | null;
  onSelectImm: (child: any, imm: any) => void;
  selectedImm: { child: any; imm: any } | null;
  editorDate: string;
  onEditorDateChange: (value: string) => void;
  editorPlace: string;
  onEditorPlaceChange: (value: string) => void;
  busyImmId: string | null;
  onSetStatus: (
    child: any,
    imm: any,
    status: string,
    dateGiven?: string,
    place?: string,
  ) => void;
  onOpenDetail: (child: any) => void;
}

/**
 * Kartu status imunisasi satu anak: hitungan dosis, grid chip vaksin,
 * dan editor status untuk chip yang dipilih.
 */
export default function ChildVaccineCard(props: ChildVaccineCardProps) {
  const c = props.child;
  const visibleImms = () => props.visibleImms;
  const selectedImm = () => props.selectedImm;
  const editorDate = () => props.editorDate;
  const editorPlace = () => props.editorPlace;
  const busyImmId = () => props.busyImmId;

  const counts = c.immunization_counts ?? {
    given: 0,
    missed: 0,
    due: 0,
    total: 0,
  };
  return (
    <section class="vax-card" aria-label={`Vaksin ${childDisplayName(c)}`}>
      <div class="vax-card-head">
        <button
          type="button"
          class="row-link"
          title="Buka detail vaksinasi"
          onClick={() => props.onOpenDetail(c)}
        >
          <BabyAvatar child={c} size={52} />
          <div style={{ "min-width": "0" }}>
            <div class="row-title" style={{ "font-size": "15px" }}>
              <span>{childDisplayName(c)}</span>
            </div>
            <div class="row-sub">
              {motherLabel(c)} · {ageLabel(c.date_of_birth)} · {c.rt_rw}
            </div>
          </div>
        </button>
        <div class="vax-counts">
          <span class="chip chip-green num">
            ✓ {counts.given}/{counts.total} sudah
          </span>
          <Show when={counts.missed > 0}>
            <span class="chip chip-red num">! {counts.missed} terlewat</span>
          </Show>
          <Show when={counts.due > 0}>
            <span class="chip chip-grey num">○ {counts.due} terjadwal</span>
          </Show>
        </div>
      </div>

      <div class="vax-chip-grid">
        <For each={visibleImms()}>
          {(im: any) => (
            <VaccineChip
              imm={im}
              selected={props.selectedKey === `${c.id}:${im.id}`}
              onSelect={(selected) => props.onSelectImm(c, selected)}
            />
          )}
        </For>
        <Show when={(c.immunizations ?? []).length === 0}>
          <span class="small muted">Belum ada catatan vaksin.</span>
        </Show>
        <Show
          when={
            (c.immunizations ?? []).length > 0 && visibleImms().length === 0
          }
        >
          <span
            class="small"
            style={{ color: "var(--green)", "font-weight": 600 }}
          >
            ✓ Semua vaksin sudah diberikan
          </span>
        </Show>
      </div>

      <Show when={selectedImm()}>
        {(sel) => (
          <Show when={sel().child.id === c.id}>
            <div class="vax-editor">
              <div style={{ "min-width": "0" }}>
                <strong class="small num">{sel().imm.antigen}</strong>{" "}
                <span class="small muted">untuk {childDisplayName(c)}</span>
                <div class="small muted num">
                  Status saat ini:{" "}
                  <b>
                    {IMMUNIZATION_STATUS_LABEL[sel().imm.dose_status] ??
                      sel().imm.dose_status}
                  </b>
                  <Show
                    when={
                      sel().imm.dose_status === "GIVEN" && sel().imm.date_given
                    }
                  >
                    {" "}
                    · diberikan {fmtDateOnly(sel().imm.date_given)}
                    {sel().imm.place ? ` di ${sel().imm.place}` : ""}
                  </Show>
                  <Show when={sel().imm.due_date}>
                    {" "}
                    · jatuh tempo {fmtDateOnly(sel().imm.due_date)}
                  </Show>
                </div>
              </div>
              <div class="vax-editor-fields">
                <div class="field" style={{ "margin-bottom": "0" }}>
                  <label for={`vax-ed-date-${sel().imm.id}`}>
                    Tanggal diberikan
                  </label>
                  <input
                    id={`vax-ed-date-${sel().imm.id}`}
                    class="add-input"
                    type="date"
                    value={editorDate()}
                    onInput={(e) =>
                      props.onEditorDateChange(e.currentTarget.value)
                    }
                  />
                </div>
                <div class="field" style={{ "margin-bottom": "0" }}>
                  <label for={`vax-ed-place-${sel().imm.id}`}>
                    Tempat (opsional)
                  </label>
                  <input
                    id={`vax-ed-place-${sel().imm.id}`}
                    class="add-input"
                    type="text"
                    placeholder="Posyandu / Puskesmas"
                    value={editorPlace()}
                    onInput={(e) =>
                      props.onEditorPlaceChange(e.currentTarget.value)
                    }
                  />
                </div>
              </div>
              <div class="vax-editor-actions">
                <button
                  type="button"
                  class="btn btn-sm"
                  disabled={
                    busyImmId() === sel().imm.id ||
                    sel().imm.dose_status === "GIVEN"
                  }
                  onClick={() =>
                    void props.onSetStatus(
                      c,
                      sel().imm,
                      "GIVEN",
                      editorDate(),
                      editorPlace(),
                    )
                  }
                >
                  ✓ Sudah vaksin
                </button>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  disabled={
                    busyImmId() === sel().imm.id ||
                    sel().imm.dose_status === "DUE"
                  }
                  onClick={() => props.onSetStatus(c, sel().imm, "DUE")}
                >
                  ○ Belum — terjadwal
                </button>
                <button
                  type="button"
                  class="btn btn-rose btn-sm"
                  disabled={
                    busyImmId() === sel().imm.id ||
                    sel().imm.dose_status === "MISSED"
                  }
                  onClick={() => props.onSetStatus(c, sel().imm, "MISSED")}
                >
                  ! Terlewat
                </button>
              </div>
              <div class="small muted" style={{ "flex-basis": "100%" }}>
                Tandai “Sudah vaksin” hanya bila benar-benar sudah diberikan —
                perubahan tercatat atas nama bidan.
              </div>
            </div>
          </Show>
        )}
      </Show>
    </section>
  );
}
