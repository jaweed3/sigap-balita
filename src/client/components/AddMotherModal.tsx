import { createSignal, onCleanup } from "solid-js";
import type {
  NewMotherInput,
  WaDraftResult,
  WaRegisterDraft,
} from "@client/components/addMother/types";
import ModeSwitcher from "@client/components/addMother/ModeSwitcher";
import ModalFooter from "@client/components/addMother/ModalFooter";
import MotherChildFields from "@client/components/addMother/MotherChildFields";
import WhatsAppInviteSection from "@client/components/addMother/WhatsAppInviteSection";
import Modal from "@client/components/Modal";
import {
  focusFirstError,
  isDirtySnapshot,
  requiredErrors,
  snapshotOf,
  type FieldErrors,
} from "@client/lib/formValidation";

export type { NewMotherInput, WaDraftResult, WaRegisterDraft };

/**
 * Form Tambah Data Ibu & Balita — dua cara pengisian:
 * manual (bidan mengisi semua kolom di tempat), atau via WhatsApp
 * (cukup nomor: undangan dikirim, ibu membalas teks/voice note,
 * bot mengklarifikasi, lalu kolom-kolom di sini terisi otomatis
 * untuk diperiksa bidan sebelum disimpan).
 */
export default function AddMotherModal(props: {
  busyRef: boolean;
  onClose: () => void;
  onCreate: (data: NewMotherInput) => Promise<boolean>;
  onSendWaInvite: (phone: string) => Promise<boolean>;
  onFetchWaDraft: (phone: string) => Promise<WaDraftResult>;
}) {
  const [mode, setMode] = createSignal<"manual" | "whatsapp">("manual");
  const [motherName, setMotherName] = createSignal("");
  const [phone, setPhone] = createSignal("");
  const [childName, setChildName] = createSignal("");
  const [dob, setDob] = createSignal("");
  const [sex, setSex] = createSignal<"L" | "P" | "">("");
  const [rtRw, setRtRw] = createSignal("");
  const [healthHistory, setHealthHistory] = createSignal("");
  const [allergies, setAllergies] = createSignal("");
  const [bloodType, setBloodType] = createSignal("");
  const [error, setError] = createSignal("");
  const [fieldErrors, setFieldErrors] = createSignal<FieldErrors>({});
  const [waMessage, setWaMessage] = createSignal("");
  const [sendingWa, setSendingWa] = createSignal(false);
  const [fetchingWa, setFetchingWa] = createSignal(false);
  const [submitting, setSubmitting] = createSignal(false);

  let pollTimer: ReturnType<typeof setInterval> | undefined;
  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = undefined;
    }
  };

  async function fetchAndApplyWaDraft(forPhone: string): Promise<boolean> {
    const res = await props.onFetchWaDraft(forPhone);
    if (res.status === "submitted" && res.draft) {
      const d = res.draft;
      if (d.motherName) setMotherName(d.motherName);
      if (d.childName) setChildName(d.childName);
      if (d.dateOfBirth) setDob(d.dateOfBirth);
      if (d.sex) setSex(d.sex);
      if (d.rtRw) setRtRw(d.rtRw);
      setWaMessage(
        "Data dari WhatsApp ibu sudah masuk dan terkonfirmasi ibu ke bot — periksa kolom di bawah, lengkapi yang kurang, lalu Simpan." +
          (d.ageText && !d.dateOfBirth
            ? ` Catatan: ibu hanya menyebut umur ("${d.ageText}"), jadi tanggal lahirnya perlu dilengkapi.`
            : ""),
      );
      stopPolling();
      stopDraftStream();
      return true;
    }
    if (res.status === "confirm") {
      setWaMessage(
        'Ibu sudah membalas — menunggu ibu mengonfirmasi "ya" di WhatsApp (data dibacakan ulang bot untuk diklarifikasi)…',
      );
    } else if (res.status === "invited") {
      setWaMessage(
        "Undangan terkirim. Menunggu balasan ibu (teks/voice note berisi nama ibu, nama anak, tanggal lahir, jenis kelamin, RT/RW)…",
      );
    }
    return false;
  }

  function startPolling(forPhone: string) {
    stopPolling();
    pollTimer = setInterval(() => {
      void fetchAndApplyWaDraft(forPhone);
    }, 4000);
  }

  // Push SSE status draf: transisi invited→confirm→submitted tiba seketika
  // (polling di atas tetap jadi cadangan bila stream putus).
  let draftSource: EventSource | undefined;
  function stopDraftStream() {
    draftSource?.close();
    draftSource = undefined;
  }
  function startDraftStream(forPhone: string) {
    stopDraftStream();
    if (forPhone.replace(/\D/g, "").length < 10) return;
    try {
      draftSource = new EventSource(
        `/api/children/register-draft/stream?phone=${encodeURIComponent(forPhone)}`,
      );
      draftSource.addEventListener("draft", () => {
        void fetchAndApplyWaDraft(forPhone);
      });
    } catch {
      // EventSource tidak tersedia — polling tetap berjalan.
    }
  }

  async function sendInvite() {
    const p = phone().trim();
    if (!p) {
      const errs = { "add-phone": "Nomor WhatsApp ibu wajib diisi." };
      setFieldErrors(errs);
      focusFirstError(errs, ["add-phone"]);
      return;
    }
    setError("");
    setSendingWa(true);
    const ok = await props.onSendWaInvite(p);
    setSendingWa(false);
    if (!ok) return;
    setWaMessage(
      "Undangan terkirim ke WhatsApp ibu. Menunggu balasan ibu… kolom di bawah akan terisi otomatis setelah ibu mengonfirmasi datanya ke bot.",
    );
    startPolling(p);
    startDraftStream(p);
  }

  async function checkWaDraft() {
    const p = phone().trim();
    if (!p) {
      const errs = { "add-phone": "Nomor WhatsApp ibu wajib diisi." };
      setFieldErrors(errs);
      focusFirstError(errs, ["add-phone"]);
      return;
    }
    setError("");
    setFetchingWa(true);
    const filled = await fetchAndApplyWaDraft(p);
    setFetchingWa(false);
    if (!filled) startDraftStream(p);
    if (!filled && !waMessage())
      setWaMessage(
        "Belum ada data dari WhatsApp untuk nomor ini. Kirim undangannya dulu, lalu tunggu balasan ibu.",
      );
  }

  function switchMode(next: "manual" | "whatsapp") {
    setMode(next);
    setError("");
    if (next === "manual") {
      stopPolling();
      stopDraftStream();
    }
  }

  const currentValues = () => ({
    motherName: motherName(),
    phone: phone(),
    childName: childName(),
    dob: dob(),
    sex: sex(),
    rtRw: rtRw(),
    healthHistory: healthHistory(),
    allergies: allergies(),
    bloodType: bloodType(),
  });
  const initialSnapshot = snapshotOf({
    motherName: "",
    phone: "",
    childName: "",
    dob: "",
    sex: "",
    rtRw: "",
    healthHistory: "",
    allergies: "",
    bloodType: "",
  });
  const dirty = () => isDirtySnapshot(initialSnapshot, currentValues());

  function requestClose() {
    if (
      dirty() &&
      !window.confirm("Isian belum disimpan. Tutup dan buang isian ini?")
    )
      return;
    props.onClose();
  }

  function clearFieldError(id: string) {
    if (fieldErrors()[id]) setFieldErrors({ ...fieldErrors(), [id]: "" });
  }

  async function submit() {
    const errs = requiredErrors([
      { id: "add-phone", label: "Nomor WhatsApp ibu", value: phone() },
      { id: "add-mother", label: "Nama ibu", value: motherName() },
      { id: "add-child", label: "Nama anak", value: childName() },
      { id: "add-dob", label: "Tanggal lahir anak", value: dob() },
      { id: "add-sex", label: "Jenis kelamin anak", value: sex() },
      { id: "add-rt", label: "RT/RW", value: rtRw() },
    ]);
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      focusFirstError(errs, [
        "add-phone",
        "add-mother",
        "add-child",
        "add-dob",
        "add-sex",
        "add-rt",
      ]);
      return;
    }
    setError("");
    setSubmitting(true);
    stopPolling();
    stopDraftStream();
    const ok = await props.onCreate({
      mother_name: motherName().trim(),
      mother_phone: phone().trim(),
      child_name: childName().trim(),
      date_of_birth: dob(),
      sex: sex() as "L" | "P",
      rt_rw: rtRw().trim(),
      source: mode() === "whatsapp" ? "whatsapp" : "manual",
      health_history: healthHistory().trim() || null,
      allergies: allergies().trim() || null,
      blood_type: bloodType() || null,
    });
    setSubmitting(false);
    if (!ok)
      setError(
        "Gagal menyimpan — periksa kembali isian atau pesan kesalahan di layar.",
      );
  }

  onCleanup(() => {
    stopPolling();
    stopDraftStream();
  });

  const busy = () =>
    props.busyRef || submitting() || sendingWa() || fetchingWa();

  return (
    <Modal
      label="Tambah data ibu dan balita"
      cardClass="modal-card modal-wide-form"
      onClose={requestClose}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div class="onboard-tag" style={{ "margin-bottom": "4px" }}>
          Pendaftaran baru
        </div>
        <h2>Tambah Data Ibu &amp; Balita</h2>
        <p class="small muted" style={{ "margin-top": "6px" }}>
          Daftarkan ibu yang baru datang. Isi langsung di sini bersama ibu, atau
          cukup kirim undangan WhatsApp — ibu membalas dari rumah (boleh voice
          note), lalu kolom di bawah terisi otomatis untuk Ibu periksa.
        </p>
        <p class="small muted">
          Kolom bertanda <span class="required-mark">*</span> wajib diisi.
        </p>

        <ModeSwitcher mode={mode()} onSwitch={switchMode} />

        <WhatsAppInviteSection
          mode={mode()}
          phone={phone()}
          onPhoneInput={(v) => {
            setPhone(v);
            clearFieldError("add-phone");
          }}
          phoneError={fieldErrors()["add-phone"] || undefined}
          busy={busy()}
          sendingWa={sendingWa()}
          fetchingWa={fetchingWa()}
          waMessage={waMessage()}
          onSendInvite={() => void sendInvite()}
          onCheckWaDraft={() => void checkWaDraft()}
        />

        <MotherChildFields
          motherName={motherName()}
          onMotherNameInput={(v) => {
            setMotherName(v);
            clearFieldError("add-mother");
          }}
          childName={childName()}
          onChildNameInput={(v) => {
            setChildName(v);
            clearFieldError("add-child");
          }}
          dob={dob()}
          onDobInput={(v) => {
            setDob(v);
            clearFieldError("add-dob");
          }}
          sex={sex()}
          onSexInput={(v) => {
            setSex(v);
            clearFieldError("add-sex");
          }}
          rtRw={rtRw()}
          onRtRwInput={(v) => {
            setRtRw(v);
            clearFieldError("add-rt");
          }}
          healthHistory={healthHistory()}
          onHealthHistoryInput={setHealthHistory}
          allergies={allergies()}
          onAllergiesInput={setAllergies}
          bloodType={bloodType()}
          onBloodTypeInput={setBloodType}
          errors={fieldErrors()}
        />

        <ModalFooter
          error={error()}
          busy={busy()}
          submitting={submitting()}
          onClose={requestClose}
        />
      </form>
    </Modal>
  );
}
