import { createEffect, createSignal, For, Show } from "solid-js";
import BabyAvatar from "@client/components/BabyAvatar";
import Modal from "@client/components/Modal";
import FieldError, { RequiredMark } from "@client/components/FieldError";
import { describedBy, focusFirstError } from "@client/lib/formValidation";
import {
  ageLabel,
  childDisplayName,
  localTodayIso,
  fmtDateOnly,
  IMMUNIZATION_STATUS_LABEL,
  motherLabel,
} from "@client/lib/format";

function statusTone(status: string): string {
  return status === "GIVEN" ? "green" : status === "MISSED" ? "red" : "grey";
}

/**
 * Popup detail vaksinasi satu anak — HANYA soal vaksin: daftar dosis
 * beserta status/tanggal/tempat, dan editor ubah status dosis terpilih.
 * Profil, WhatsApp ibu, dan rujukan adalah concern lain (popup masing-masing).
 */
export default function VaccinationDetailModal(props: {
  child: any;
  busyImmId: string | null;
  onClose: () => void;
  onSetStatus: (
    child: any,
    imm: any,
    status: string,
    dateGiven?: string,
    place?: string,
  ) => void;
}) {
  const c = () => props.child;
  const counts = () =>
    c().immunization_counts ?? {
      given: 0,
      missed: 0,
      due: 0,
      total: (c().immunizations ?? []).length,
    };

  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const selected = () =>
    (c().immunizations ?? []).find((im: any) => im.id === selectedId()) ??
    (c().immunizations ?? []).find((im: any) => im.dose_status !== "GIVEN") ??
    (c().immunizations ?? [])[0] ??
    null;

  const [editorDate, setEditorDate] = createSignal("");
  const [editorPlace, setEditorPlace] = createSignal("");
  const [dateError, setDateError] = createSignal("");
  createEffect(() => {
    const im = selected();
    setEditorDate(
      im?.date_given ? fmtDateOnly(im.date_given) : localTodayIso(),
    );
    setEditorPlace(im?.place ?? "");
  });

  return (
    <Modal
      initialFocus="container"
      label={`Detail vaksinasi ${childDisplayName(c())}`}
      cardStyle={{ "max-height": "calc(100dvh - 40px)", "overflow-y": "auto" }}
      onClose={props.onClose}
    >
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
            </div>
            <h2 style={{ margin: 0 }}>{childDisplayName(c())}</h2>
            <div class="small muted">Usia {ageLabel(c().date_of_birth)}</div>
          </div>
        </div>
        <div class="vax-counts">
          <span class="chip chip-green num">
            ✓ {counts().given}/{counts().total} sudah
          </span>
          <Show when={counts().missed > 0}>
            <span class="chip chip-red num">! {counts().missed} terlewat</span>
          </Show>
          <Show when={counts().due > 0}>
            <span class="chip chip-grey num">○ {counts().due} terjadwal</span>
          </Show>
        </div>
      </div>

      <div class="monitor-section-title" style={{ "margin-top": "18px" }}>
        Semua vaksin
      </div>
      <Show
        when={(c().immunizations ?? []).length > 0}
        fallback={<p class="small muted">Belum ada catatan vaksin.</p>}
      >
        <div class="meas-table">
          <For each={c().immunizations ?? []}>
            {(im: any) => (
              <button
                type="button"
                class="meas-row"
                style={{
                  width: "100%",
                  background:
                    selected()?.id === im.id
                      ? "var(--emerald-soft)"
                      : undefined,
                  border: "none",
                  cursor: "pointer",
                  "font-family": "inherit",
                  "text-align": "left",
                }}
                onClick={() => setSelectedId(im.id)}
              >
                <strong class="small">{im.antigen}</strong>
                <span class={`chip chip-${statusTone(im.dose_status)}`}>
                  {IMMUNIZATION_STATUS_LABEL[im.dose_status] ?? im.dose_status}
                </span>
                <span class="small muted">
                  {im.dose_status === "GIVEN" && im.date_given
                    ? `diberikan ${fmtDateOnly(im.date_given)}${im.place ? ` di ${im.place}` : ""}`
                    : im.due_date
                      ? `jatuh tempo ${fmtDateOnly(im.due_date)}`
                      : ""}
                </span>
              </button>
            )}
          </For>
        </div>
      </Show>

      <Show when={selected()}>
        {(im) => (
          <div class="monitor-box" style={{ "margin-top": "14px" }}>
            <strong class="small num">{im().antigen}</strong>
            <span class="small muted"> untuk {childDisplayName(c())}</span>
            <div class="small muted num" style={{ "margin-top": "2px" }}>
              Status saat ini:{" "}
              <b>
                {IMMUNIZATION_STATUS_LABEL[im().dose_status] ??
                  im().dose_status}
              </b>
            </div>
            <div class="add-form-grid" style={{ "margin-top": "10px" }}>
              <div class="field" style={{ "margin-bottom": "0" }}>
                <label for={`vax-modal-date-${im().id}`}>
                  Tanggal diberikan
                  <RequiredMark />
                </label>
                <input
                  id={`vax-modal-date-${im().id}`}
                  class="add-input"
                  type="date"
                  required
                  aria-invalid={dateError() ? "true" : undefined}
                  aria-describedby={describedBy(
                    `vax-modal-date-${im().id}`,
                    dateError() || undefined,
                  )}
                  value={editorDate()}
                  onInput={(e) => {
                    setEditorDate(e.currentTarget.value);
                    if (dateError()) setDateError("");
                  }}
                />
                <FieldError
                  id={`vax-modal-date-${im().id}`}
                  error={dateError() || undefined}
                />
              </div>
              <div class="field" style={{ "margin-bottom": "0" }}>
                <label for={`vax-modal-place-${im().id}`}>
                  Tempat (opsional)
                </label>
                <input
                  id={`vax-modal-place-${im().id}`}
                  class="add-input"
                  type="text"
                  placeholder="Posyandu / Puskesmas"
                  value={editorPlace()}
                  onInput={(e) => setEditorPlace(e.currentTarget.value)}
                />
              </div>
            </div>
            <div
              style={{
                display: "flex",
                gap: "8px",
                "flex-wrap": "wrap",
                "margin-top": "12px",
              }}
            >
              <button
                type="button"
                class="btn btn-sm"
                disabled={
                  props.busyImmId === im().id || im().dose_status === "GIVEN"
                }
                onClick={() => {
                  if (!editorDate()) {
                    setDateError(
                      "Tanggal diberikan wajib diisi untuk status sudah vaksin.",
                    );
                    focusFirstError({ [`vax-modal-date-${im().id}`]: "x" }, [
                      `vax-modal-date-${im().id}`,
                    ]);
                    return;
                  }
                  setDateError("");
                  props.onSetStatus(
                    c(),
                    im(),
                    "GIVEN",
                    editorDate(),
                    editorPlace(),
                  );
                }}
              >
                ✓ Sudah vaksin
              </button>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={
                  props.busyImmId === im().id || im().dose_status === "DUE"
                }
                onClick={() => props.onSetStatus(c(), im(), "DUE")}
              >
                ○ Belum — terjadwal
              </button>
              <button
                type="button"
                class="btn btn-rose btn-sm"
                disabled={
                  props.busyImmId === im().id || im().dose_status === "MISSED"
                }
                onClick={() => props.onSetStatus(c(), im(), "MISSED")}
              >
                ! Terlewat
              </button>
            </div>
            <p class="small muted" style={{ margin: "10px 0 0" }}>
              Tandai “Sudah vaksin” hanya bila benar-benar sudah diberikan —
              perubahan tercatat atas nama bidan.
            </p>
          </div>
        )}
      </Show>

      <div style={{ "text-align": "right", "margin-top": "14px" }}>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={props.onClose}
        >
          Tutup
        </button>
      </div>
    </Modal>
  );
}
