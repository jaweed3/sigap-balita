import { Show } from "solid-js";
import { ageFromDob } from "@client/components/addMother/ageFromDob";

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
}

export default function MotherChildFields(props: MotherChildFieldsProps) {
  return (
    <>
      <div class="add-form-grid">
        <div class="field">
          <label for="add-mother">Nama ibu</label>
          <input
            id="add-mother"
            class="add-input"
            type="text"
            placeholder="Nama ibu kandung"
            value={props.motherName}
            onInput={(e) => props.onMotherNameInput(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="add-child">Nama anak</label>
          <input
            id="add-child"
            class="add-input"
            type="text"
            placeholder="Nama balita"
            value={props.childName}
            onInput={(e) => props.onChildNameInput(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="add-dob">Tanggal lahir anak</label>
          <input
            id="add-dob"
            class="add-input"
            type="date"
            value={props.dob}
            onInput={(e) => props.onDobInput(e.currentTarget.value)}
          />
          <Show when={ageFromDob(props.dob)}>
            <div class="small muted" style={{ "margin-top": "4px" }}>
              Umur otomatis: <b>{ageFromDob(props.dob)}</b>
            </div>
          </Show>
        </div>
        <div class="field">
          <label for="add-sex">Jenis kelamin anak</label>
          <select
            id="add-sex"
            class="add-input"
            value={props.sex}
            onChange={(e) =>
              props.onSexInput(e.currentTarget.value as "L" | "P" | "")
            }
          >
            <option value="">Pilih…</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>
        </div>
        <div class="field">
          <label for="add-rt">RT/RW</label>
          <input
            id="add-rt"
            class="add-input"
            type="text"
            placeholder="RT 01/RW 05"
            value={props.rtRw}
            onInput={(e) => props.onRtRwInput(e.currentTarget.value)}
          />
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
