import { createSignal, For, Show } from "solid-js";
import FieldError, { RequiredMark } from "@client/components/FieldError";
import {
  describedBy,
  focusFirstError,
  requiredErrors,
  type FieldErrors,
} from "@client/lib/formValidation";
import { childDisplayName } from "@client/lib/format";

interface VaccineFormProps {
  childList: any[];
  catalog: string[];
  addChildId: string;
  onAddChildIdChange: (value: string) => void;
  addAntigen: string;
  onAddAntigenChange: (value: string) => void;
  addStatus: "GIVEN" | "DUE" | "MISSED";
  onAddStatusChange: (value: "GIVEN" | "DUE" | "MISSED") => void;
  addPlace: string;
  onAddPlaceChange: (value: string) => void;
  addDate: string;
  onAddDateChange: (value: string) => void;
  addDueDate: string;
  onAddDueDateChange: (value: string) => void;
  addingVaccine: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

/** Form catat vaksin baru untuk anak pada halaman daftar berjalan. */
export default function VaccineForm(props: VaccineFormProps) {
  const children = () => props.childList;
  const catalog = () => props.catalog;
  const addChildId = () => props.addChildId;
  const addAntigen = () => props.addAntigen;
  const addStatus = () => props.addStatus;
  const addPlace = () => props.addPlace;
  const addDate = () => props.addDate;
  const addDueDate = () => props.addDueDate;
  const addingVaccine = () => props.addingVaccine;
  const [errors, setErrors] = createSignal<FieldErrors>({});

  function submit() {
    const errs = requiredErrors([
      { id: "vax-add-child", label: "Anak", value: addChildId() },
      { id: "vax-add-antigen", label: "Jenis vaksin", value: addAntigen() },
      ...(addStatus() === "GIVEN"
        ? [
            {
              id: "vax-add-date",
              label: "Tanggal diberikan",
              value: addDate(),
            },
          ]
        : []),
    ]);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      focusFirstError(errs, [
        "vax-add-child",
        "vax-add-antigen",
        "vax-add-date",
      ]);
      return;
    }
    props.onSubmit();
  }

  return (
    <form
      class="panel vax-record-panel"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <strong class="small">Catat vaksin untuk anak</strong>
      <span class="small muted">
        {" "}
        — pilih dari daftar di halaman ini (cari dulu bila anaknya tidak
        muncul).
      </span>
      <div class="add-form-grid" style={{ "margin-top": "10px" }}>
        <div class="field">
          <label for="vax-add-child">
            Anak
            <RequiredMark />
          </label>
          <select
            id="vax-add-child"
            class="add-input"
            required
            aria-invalid={errors()["vax-add-child"] ? "true" : undefined}
            aria-describedby={describedBy(
              "vax-add-child",
              errors()["vax-add-child"] || undefined,
            )}
            value={addChildId()}
            onChange={(e) => props.onAddChildIdChange(e.currentTarget.value)}
          >
            <For each={children()}>
              {(c) => (
                <option value={c.id}>
                  {childDisplayName(c)} · {c.rt_rw}
                </option>
              )}
            </For>
          </select>
          <FieldError
            id="vax-add-child"
            error={errors()["vax-add-child"] || undefined}
          />
        </div>
        <div class="field">
          <label for="vax-add-antigen">
            Jenis vaksin
            <RequiredMark />
          </label>
          <select
            id="vax-add-antigen"
            class="add-input"
            required
            aria-invalid={errors()["vax-add-antigen"] ? "true" : undefined}
            aria-describedby={describedBy(
              "vax-add-antigen",
              errors()["vax-add-antigen"] || undefined,
            )}
            value={addAntigen()}
            onChange={(e) => props.onAddAntigenChange(e.currentTarget.value)}
          >
            <For each={catalog()}>{(a) => <option value={a}>{a}</option>}</For>
          </select>
          <FieldError
            id="vax-add-antigen"
            error={errors()["vax-add-antigen"] || undefined}
          />
        </div>
        <div class="field">
          <label for="vax-add-status">
            Status
            <RequiredMark />
          </label>
          <select
            id="vax-add-status"
            class="add-input"
            required
            aria-invalid={errors()["vax-add-status"] ? "true" : undefined}
            aria-describedby={describedBy(
              "vax-add-status",
              errors()["vax-add-status"] || undefined,
            )}
            value={addStatus()}
            onChange={(e) =>
              props.onAddStatusChange(
                e.currentTarget.value as "GIVEN" | "DUE" | "MISSED",
              )
            }
          >
            <option value="GIVEN">Sudah vaksin</option>
            <option value="DUE">Belum — terjadwal</option>
            <option value="MISSED">Terlewat</option>
          </select>
        </div>
        <div class="field">
          <label for="vax-add-place">Tempat diberikan (opsional)</label>
          <input
            id="vax-add-place"
            class="add-input"
            type="text"
            placeholder="Posyandu / Puskesmas / RS"
            value={addPlace()}
            onInput={(e) => props.onAddPlaceChange(e.currentTarget.value)}
          />
        </div>
        <Show when={addStatus() === "GIVEN"}>
          <div class="field">
            <label for="vax-add-date">
              Tanggal diberikan
              <RequiredMark />
            </label>
            <input
              id="vax-add-date"
              class="add-input"
              required
              aria-invalid={errors()["vax-add-date"] ? "true" : undefined}
              aria-describedby={describedBy(
                "vax-add-date",
                errors()["vax-add-date"] || undefined,
              )}
              type="date"
              value={addDate()}
              onInput={(e) => props.onAddDateChange(e.currentTarget.value)}
            />
            <FieldError
              id="vax-add-date"
              error={errors()["vax-add-date"] || undefined}
            />
          </div>
        </Show>
        <Show when={addStatus() !== "GIVEN"}>
          <div class="field">
            <label for="vax-add-due">Jatuh tempo (opsional)</label>
            <input
              id="vax-add-due"
              class="add-input"
              type="date"
              value={addDueDate()}
              onInput={(e) => props.onAddDueDateChange(e.currentTarget.value)}
            />
          </div>
        </Show>
      </div>
      <div
        style={{
          display: "flex",
          "justify-content": "flex-end",
          gap: "8px",
        }}
      >
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={() => props.onClose()}
        >
          Batal
        </button>
        <button type="submit" class="btn btn-sm" disabled={addingVaccine()}>
          {addingVaccine() ? "Mencatat…" : "Catat vaksin"}
        </button>
      </div>
    </form>
  );
}
