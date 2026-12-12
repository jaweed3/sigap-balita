import { Show } from "solid-js";

interface EditProfileFormProps {
  editMother: string;
  onEditMotherChange: (value: string) => void;
  editPhone: string;
  onEditPhoneChange: (value: string) => void;
  editChild: string;
  onEditChildChange: (value: string) => void;
  editDob: string;
  onEditDobChange: (value: string) => void;
  editSex: "L" | "P" | "";
  onEditSexChange: (value: "L" | "P" | "") => void;
  editRt: string;
  onEditRtChange: (value: string) => void;
  editDasawisma: string;
  onEditDasawismaChange: (value: string) => void;
  editBlood: string;
  onEditBloodChange: (value: string) => void;
  editHealth: string;
  onEditHealthChange: (value: string) => void;
  editAllergies: string;
  onEditAllergiesChange: (value: string) => void;
  editError: string;
  busy: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}

/** Form edit profil oleh bidan (issue #1) — nilai mentah divalidasi server. */
export default function EditProfileForm(props: EditProfileFormProps) {
  const editMother = () => props.editMother;
  const editPhone = () => props.editPhone;
  const editChild = () => props.editChild;
  const editDob = () => props.editDob;
  const editSex = () => props.editSex;
  const editRt = () => props.editRt;
  const editDasawisma = () => props.editDasawisma;
  const editBlood = () => props.editBlood;
  const editHealth = () => props.editHealth;
  const editAllergies = () => props.editAllergies;
  const editError = () => props.editError;

  return (
    <div class="monitor-box" style={{ "margin-top": "14px" }}>
      <strong class="small">Edit profil</strong>
      <span class="small muted">
        {" "}
        — koreksi data register langsung di sini (termasuk field kesehatan
        opsional, isi hanya bila memang tercatat).
      </span>
      <div class="add-form-grid" style={{ "margin-top": "10px" }}>
        <div class="field">
          <label for="edit-mother">Nama ibu</label>
          <input
            id="edit-mother"
            class="add-input"
            type="text"
            placeholder="Nama ibu kandung"
            value={editMother()}
            onInput={(e) => props.onEditMotherChange(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="edit-phone">Nomor WhatsApp ibu</label>
          <input
            id="edit-phone"
            class="add-input"
            type="tel"
            inputmode="tel"
            placeholder="08xxxxxxxxxx"
            value={editPhone()}
            onInput={(e) => props.onEditPhoneChange(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="edit-child">Nama anak</label>
          <input
            id="edit-child"
            class="add-input"
            type="text"
            placeholder="Nama balita"
            value={editChild()}
            onInput={(e) => props.onEditChildChange(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="edit-dob">Tanggal lahir anak</label>
          <input
            id="edit-dob"
            class="add-input"
            type="date"
            value={editDob()}
            onInput={(e) => props.onEditDobChange(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="edit-sex">Jenis kelamin anak</label>
          <select
            id="edit-sex"
            class="add-input"
            value={editSex()}
            onChange={(e) =>
              props.onEditSexChange(e.currentTarget.value as "L" | "P" | "")
            }
          >
            <option value="">Pilih…</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>
        </div>
        <div class="field">
          <label for="edit-rt">RT/RW</label>
          <input
            id="edit-rt"
            class="add-input"
            type="text"
            placeholder="RT 01/RW 05"
            value={editRt()}
            onInput={(e) => props.onEditRtChange(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="edit-dasawisma">Dasawisma (opsional)</label>
          <input
            id="edit-dasawisma"
            class="add-input"
            type="text"
            placeholder="Nama dasawisma"
            value={editDasawisma()}
            onInput={(e) => props.onEditDasawismaChange(e.currentTarget.value)}
          />
        </div>
        <div class="field">
          <label for="edit-blood">Golongan darah (opsional)</label>
          <select
            id="edit-blood"
            class="add-input"
            value={editBlood()}
            onChange={(e) => props.onEditBloodChange(e.currentTarget.value)}
          >
            <option value="">Belum diketahui</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="AB">AB</option>
            <option value="O">O</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label for="edit-health">
          Riwayat penyakit (opsional, bila tercatat)
        </label>
        <textarea
          id="edit-health"
          class="add-input"
          rows={2}
          value={editHealth()}
          onInput={(e) => props.onEditHealthChange(e.currentTarget.value)}
        />
      </div>
      <div class="field">
        <label for="edit-allergies">Alergi (opsional, bila tercatat)</label>
        <input
          id="edit-allergies"
          class="add-input"
          type="text"
          placeholder="Contoh: alergi susu sapi"
          value={editAllergies()}
          onInput={(e) => props.onEditAllergiesChange(e.currentTarget.value)}
        />
      </div>
      <Show when={editError()}>
        <div class="alert alert-err">
          <span>{editError()}</span>
        </div>
      </Show>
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
          onClick={() => props.onCancel()}
        >
          Batal
        </button>
        <button
          type="button"
          class="btn btn-sm"
          disabled={props.busy}
          onClick={() => props.onSubmit()}
        >
          {props.busy ? "Menyimpan…" : "Simpan profil"}
        </button>
      </div>
    </div>
  );
}
