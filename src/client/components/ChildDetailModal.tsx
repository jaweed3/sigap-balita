import { createEffect, createSignal, Show } from "solid-js";
import { childDisplayName, fmtDateOnly } from "@client/lib/format";
import EditProfileForm from "@client/components/childDetail/editProfileForm";
import HealthWhatsApp from "@client/components/childDetail/healthWhatsApp";
import ImmunizationSummary from "@client/components/childDetail/immunizationSummary";
import ProfileHeader from "@client/components/childDetail/profileHeader";
import ReferralSection from "@client/components/childDetail/referralSection";
import RegisterUpdate from "@client/components/childDetail/registerUpdate";
import StatusAlerts from "@client/components/childDetail/statusAlerts";
import type { ChildDetailModalProps } from "@client/components/childDetail/types";
import WeightHistory from "@client/components/childDetail/weightHistory";
import Modal from "@client/components/Modal";
import {
  focusFirstError,
  isDirtySnapshot,
  requiredErrors,
  snapshotOf,
  type FieldErrors,
} from "@client/lib/formValidation";

export type { ChildProfileInput } from "@client/components/childDetail/types";

/**
 * Popup profil ibu & balita — satu-satunya tampilan profil anak:
 * identitas, kesehatan opsional, grafik + riwayat penimbangan,
 * riwayat imunisasi, WhatsApp ibu, dan rujukan. Semua penilaian
 * sudah dihitung backend; modal hanya me-render — kecuali form
 * edit profil (issue #1) yang hanya muncul bila induk memberi
 * `onSaveProfile` (bidan), dan mengirim nilai mentah untuk
 * divalidasi server. Section per concern ada di childDetail/ dan
 * menerima state bersama (edit, WA, rujukan) lewat props eksplisit.
 */
export default function ChildDetailModal(props: ChildDetailModalProps) {
  const [referralReason, setReferralReason] = createSignal("");
  const [phoneInput, setPhoneInput] = createSignal("");
  createEffect(() => {
    setPhoneInput(props.child?.mother_phone ?? "");
  });
  const c = () => props.child;
  const ms: () => any[] = () => c().measurements ?? [];
  const counts: () => {
    given: number;
    missed: number;
    due: number;
    total: number;
  } = () =>
    c().immunization_counts ?? {
      given: 0,
      missed: 0,
      due: 0,
      total: (c().immunizations ?? []).length,
    };

  // ── Edit profil oleh bidan (issue #1) ──
  const [editing, setEditing] = createSignal(false);
  const [editError, setEditError] = createSignal("");
  const [editMother, setEditMother] = createSignal("");
  const [editPhone, setEditPhone] = createSignal("");
  const [editChild, setEditChild] = createSignal("");
  const [editDob, setEditDob] = createSignal("");
  const [editSex, setEditSex] = createSignal<"L" | "P" | "">("");
  const [editRt, setEditRt] = createSignal("");
  const [editDasawisma, setEditDasawisma] = createSignal("");
  const [editHealth, setEditHealth] = createSignal("");
  const [editAllergies, setEditAllergies] = createSignal("");
  const [editBlood, setEditBlood] = createSignal("");
  const [editFieldErrors, setEditFieldErrors] = createSignal<FieldErrors>({});
  const [editSnapshot, setEditSnapshot] = createSignal("");

  const editValues = () => ({
    mother: editMother(),
    phone: editPhone(),
    child: editChild(),
    dob: editDob(),
    sex: editSex(),
    rt: editRt(),
    dasawisma: editDasawisma(),
    health: editHealth(),
    allergies: editAllergies(),
    blood: editBlood(),
  });
  const editDirty = () =>
    editing() && isDirtySnapshot(editSnapshot(), editValues());

  function confirmDiscardEdit(): boolean {
    return (
      !editDirty() ||
      window.confirm("Perubahan profil belum disimpan. Buang perubahan ini?")
    );
  }
  function requestClose() {
    if (confirmDiscardEdit()) props.onClose();
  }
  function cancelEdit() {
    if (confirmDiscardEdit()) setEditing(false);
  }
  function clearEditFieldError(id: string) {
    if (editFieldErrors()[id])
      setEditFieldErrors({ ...editFieldErrors(), [id]: "" });
  }

  function startEdit() {
    setEditMother(c().mother_name ?? "");
    setEditPhone(c().mother_phone ?? "");
    setEditChild(c().child_name ?? "");
    setEditDob(fmtDateOnly(c().date_of_birth));
    setEditSex(c().sex === "L" || c().sex === "P" ? c().sex : "");
    setEditRt(c().rt_rw ?? "");
    setEditDasawisma(c().dasawisma ?? "");
    setEditHealth(c().health_history ?? "");
    setEditAllergies(c().allergies ?? "");
    setEditBlood(c().blood_type ?? "");
    setEditError("");
    setEditFieldErrors({});
    setEditing(true);
    setEditSnapshot(snapshotOf(editValues()));
  }

  async function submitEdit() {
    const errs = requiredErrors([
      { id: "edit-mother", label: "Nama ibu", value: editMother() },
      { id: "edit-phone", label: "Nomor WhatsApp ibu", value: editPhone() },
      { id: "edit-child", label: "Nama anak", value: editChild() },
      { id: "edit-dob", label: "Tanggal lahir anak", value: editDob() },
      { id: "edit-sex", label: "Jenis kelamin anak", value: editSex() },
      { id: "edit-rt", label: "RT/RW", value: editRt() },
    ]);
    setEditFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      focusFirstError(errs, [
        "edit-mother",
        "edit-phone",
        "edit-child",
        "edit-dob",
        "edit-sex",
        "edit-rt",
      ]);
      return;
    }
    if (!props.onSaveProfile) return;
    setEditError("");
    const ok = await props.onSaveProfile(c(), {
      mother_name: editMother().trim(),
      mother_phone: editPhone().trim(),
      child_name: editChild().trim(),
      date_of_birth: editDob(),
      sex: editSex() as "L" | "P",
      rt_rw: editRt().trim(),
      dasawisma: editDasawisma().trim() || null,
      health_history: editHealth().trim() || null,
      allergies: editAllergies().trim() || null,
      blood_type: editBlood() || null,
    });
    if (ok) setEditing(false);
    else
      setEditError(
        "Perubahan belum tersimpan — periksa kembali isian atau pesan kesalahan di layar.",
      );
  }

  return (
    <Modal
      initialFocus="container"
      label={`Detail ${childDisplayName(c())}`}
      cardClass="modal-card modal-wide"
      onClose={requestClose}
    >
      <ProfileHeader
        child={c()}
        editing={editing()}
        canEdit={!!props.onSaveProfile}
        onStartEdit={startEdit}
      />

      <Show when={editing()}>
        <EditProfileForm
          editMother={editMother()}
          onEditMotherChange={(value) => {
            setEditMother(value);
            clearEditFieldError("edit-mother");
          }}
          editPhone={editPhone()}
          onEditPhoneChange={(value) => {
            setEditPhone(value);
            clearEditFieldError("edit-phone");
          }}
          editChild={editChild()}
          onEditChildChange={(value) => {
            setEditChild(value);
            clearEditFieldError("edit-child");
          }}
          editDob={editDob()}
          onEditDobChange={(value) => {
            setEditDob(value);
            clearEditFieldError("edit-dob");
          }}
          editSex={editSex()}
          onEditSexChange={(value) => {
            setEditSex(value);
            clearEditFieldError("edit-sex");
          }}
          editRt={editRt()}
          onEditRtChange={(value) => {
            setEditRt(value);
            clearEditFieldError("edit-rt");
          }}
          editDasawisma={editDasawisma()}
          onEditDasawismaChange={(value) => setEditDasawisma(value)}
          editBlood={editBlood()}
          onEditBloodChange={(value) => setEditBlood(value)}
          editHealth={editHealth()}
          onEditHealthChange={(value) => setEditHealth(value)}
          editAllergies={editAllergies()}
          onEditAllergiesChange={(value) => setEditAllergies(value)}
          editError={editError()}
          errors={editFieldErrors()}
          dirty={editDirty()}
          busy={props.busyRef}
          onCancel={cancelEdit}
          onSubmit={() => void submitEdit()}
        />
      </Show>

      <StatusAlerts child={c()} />

      <WeightHistory measurements={ms()} />

      <ImmunizationSummary
        counts={counts()}
        onOpenVaccines={
          props.onOpenVaccines ? () => props.onOpenVaccines?.() : undefined
        }
      />

      <HealthWhatsApp
        child={c()}
        phoneInput={phoneInput()}
        onPhoneInputChange={(value) => setPhoneInput(value)}
        busyRef={props.busyRef}
        onSaveMotherPhone={
          props.onSaveMotherPhone
            ? (phone) => props.onSaveMotherPhone?.(c(), phone)
            : undefined
        }
        onSendRegisterInvite={
          props.onSendRegisterInvite
            ? () => props.onSendRegisterInvite?.(c())
            : undefined
        }
      />

      <RegisterUpdate
        child={c()}
        busyRef={props.busyRef}
        onDecideRegisterUpdate={
          props.onDecideRegisterUpdate
            ? (decision) => props.onDecideRegisterUpdate?.(c(), decision)
            : undefined
        }
      />

      <ReferralSection
        child={c()}
        puskesmasName={props.puskesmasName}
        referralReason={referralReason()}
        onReferralReasonChange={(value) => setReferralReason(value)}
        busyRef={props.busyRef}
        onCreateReferral={(reason) => props.onCreateReferral(c(), reason)}
        onOpenReferrals={
          props.onOpenReferrals ? () => props.onOpenReferrals?.() : undefined
        }
      />

      <div
        style={{
          display: "flex",
          "justify-content": "flex-end",
          "align-items": "center",
          gap: "10px",
          "margin-top": "16px",
        }}
      >
        <span class="small muted">
          Tekan <b>Esc</b> untuk menutup
        </span>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={requestClose}
        >
          Tutup
        </button>
      </div>
    </Modal>
  );
}
