import { Show } from "solid-js";
import { ageFromDob } from "@client/components/addMother/ageFromDob";
import FieldError, { RequiredMark } from "@client/components/FieldError";
import { describedBy, type FieldErrors } from "@client/lib/formValidation";

interface MotherChildFieldsProps {
  motherName: string;
  onMotherNameInput: (value: string) => void;
  childName: string;
  onChildNameInput: (value: string) => void;
  dob: string;
  onDobInput: (value: string) => void;
  sex: "L" | "P" | "";
  onSexInput: (value: "L" | "P" | "") => void;
  rtRw: string;
  onRtRwInput: (value: string) => void;
  healthHistory: string;
  onHealthHistoryInput: (value: string) => void;
  allergies: string;
  onAllergiesInput: (value: string) => void;
  bloodType: string;
  onBloodTypeInput: (value: string) => void;
  errors: FieldErrors;
}

export default function MotherChildFields(props: MotherChildFieldsProps) {
  return (
    <>
      <div class="add-form-grid">
        <div class="field">
          <label for="add-mother">
            Nama ibu
            <RequiredMark />
          </label>
          <input
            id="add-mother"
            class="add-input"
            required
            aria-invalid={props.errors["add-mother"] ? "true" : undefined}
            aria-describedby={describedBy(
              "add-mother",
              props.errors["add-mother"] || undefined,
            )}
            type="text"
            placeholder="Nama ibu kandung"
            value={props.motherName}
            onInput={(e) => props.onMotherNameInput(e.currentTarget.value)}
          />
          <FieldError
            id="add-mother"
            error={props.errors["add-mother"] || undefined}
          />
        </div>
        <div class="field">
          <label for="add-child">
            Nama anak
            <RequiredMark />
          </label>
          <input
            id="add-child"
            class="add-input"
            required
            aria-invalid={props.errors["add-child"] ? "true" : undefined}
            aria-describedby={describedBy(
              "add-child",
              props.errors["add-child"] || undefined,
            )}
            type="text"
            placeholder="Nama balita"
            value={props.childName}
            onInput={(e) => props.onChildNameInput(e.currentTarget.value)}
          />
          <FieldError
            id="add-child"
            error={props.errors["add-child"] || undefined}
          />
        </div>
        <div class="field">
          <label for="add-dob">
            Tanggal lahir anak
            <RequiredMark />
          </label>
          <input
            id="add-dob"
            class="add-input"
            required
            aria-invalid={props.errors["add-dob"] ? "true" : undefined}
            aria-describedby={describedBy(
              "add-dob",
              props.errors["add-dob"] || undefined,
            )}
            type="date"
            value={props.dob}
            onInput={(e) => props.onDobInput(e.currentTarget.value)}
          />
          <FieldError
            id="add-dob"
            error={props.errors["add-dob"] || undefined}
          />
          <Show when={ageFromDob(props.dob)}>
            <div class="small muted" style={{ "margin-top": "4px" }}>
              Umur otomatis: <b>{ageFromDob(props.dob)}</b>
            </div>
          </Show>
        </div>
        <div class="field">
          <label for="add-sex">
            Jenis kelamin anak
            <RequiredMark />
          </label>
          <select
            id="add-sex"
            class="add-input"
            required
            aria-invalid={props.errors["add-sex"] ? "true" : undefined}
            aria-describedby={describedBy(
              "add-sex",
              props.errors["add-sex"] || undefined,
            )}
            value={props.sex}
            onChange={(e) =>
              props.onSexInput(e.currentTarget.value as "L" | "P" | "")
            }
          >
            <option value="">Pilih…</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>
          <FieldError
            id="add-sex"
            error={props.errors["add-sex"] || undefined}
          />
        </div>
        <div class="field">
          <label for="add-rt">
            RT/RW
            <RequiredMark />
          </label>
          <input
            id="add-rt"
            class="add-input"
            required
            aria-invalid={props.errors["add-rt"] ? "true" : undefined}
            aria-describedby={describedBy(
              "add-rt",
              props.errors["add-rt"] || undefined,
            )}
            type="text"
            placeholder="RT 01/RW 05"
            value={props.rtRw}
            onInput={(e) => props.onRtRwInput(e.currentTarget.value)}
          />
          <FieldError id="add-rt" error={props.errors["add-rt"] || undefined} />
        </div>
      </div>

      <div class="field">
        <label for="add-health">
          Riwayat penyakit (opsional — isi hanya bila memang tercatat)
        </label>
        <input
          id="add-health"
          class="add-input"
          type="text"
          placeholder="Contoh: pernah sesak, dirawat karena diare"
          value={props.healthHistory}
          onInput={(e) => props.onHealthHistoryInput(e.currentTarget.value)}
        />
      </div>
      <div class="add-form-grid">
        <div class="field">
          <label for="add-allergies">Alergi (opsional)</label>
          <input
            id="add-allergies"
            class="add-input"
            type="text"
            placeholder="Contoh: alergi susu sapi"
            value={props.allergies}
            onInput={(e) => props.onAllergiesInput(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="add-blood">Golongan darah (opsional)</label>
          <select
            id="add-blood"
            class="add-input"
            value={props.bloodType}
            onChange={(e) => props.onBloodTypeInput(e.currentTarget.value)}
          >
            <option value="">Belum diketahui</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="AB">AB</option>
            <option value="O">O</option>
          </select>
        </div>
      </div>
    </>
  );
}
