import { createSignal, onCleanup, onMount } from "solid-js";
import type {
  NewMotherInput,
  WaDraftResult,
  WaRegisterDraft,
} from "@client/components/addMother/types";
import ModeSwitcher from "@client/components/addMother/ModeSwitcher";
import ModalFooter from "@client/components/addMother/ModalFooter";
import MotherChildFields from "@client/components/addMother/MotherChildFields";
import WhatsAppInviteSection from "@client/components/addMother/WhatsAppInviteSection";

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
      setError("Isi nomor WhatsApp ibu dulu ya.");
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
      setError("Isi nomor WhatsApp ibu dulu ya.");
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

  async function submit() {
    const required: Array<[string, string]> = [
      [motherName(), "Nama ibu belum diisi"],
      [phone(), "Nomor WhatsApp ibu belum diisi"],
      [childName(), "Nama anak belum diisi"],
      [dob(), "Tanggal lahir anak belum diisi"],
      [sex(), "Jenis kelamin anak belum dipilih"],
      [rtRw(), "RT/RW belum diisi"],
    ];
    const missing = required.find(([value]) => !value.trim());
    if (missing) {
      setError(missing[1]);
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

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });
  onCleanup(() => {
    stopPolling();
    stopDraftStream();
  });

  const busy = () =>
    props.busyRef || submitting() || sendingWa() || fetchingWa();

  return (
    <div
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Tambah data ibu dan balita"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div class="modal-card modal-wide-form">
        <div class="onboard-tag" style={{ "margin-bottom": "4px" }}>
          Pendaftaran baru
        </div>
        <h2>Tambah Data Ibu &amp; Balita</h2>
        <p class="small muted" style={{ "margin-top": "6px" }}>
          Daftarkan ibu yang baru datang. Isi langsung di sini bersama ibu, atau
          cukup kirim undangan WhatsApp — ibu membalas dari rumah (boleh voice
          note), lalu kolom di bawah terisi otomatis untuk Ibu periksa.
        </p>

        <ModeSwitcher mode={mode()} onSwitch={switchMode} />

        <WhatsAppInviteSection
          mode={mode()}
          phone={phone()}
          onPhoneInput={setPhone}
          busy={busy()}
          sendingWa={sendingWa()}
          fetchingWa={fetchingWa()}
          waMessage={waMessage()}
          onSendInvite={() => void sendInvite()}
          onCheckWaDraft={() => void checkWaDraft()}
        />

        <MotherChildFields
          motherName={motherName()}
          onMotherNameInput={setMotherName}
          childName={childName()}
          onChildNameInput={setChildName}
          dob={dob()}
          onDobInput={setDob}
          sex={sex()}
          onSexInput={setSex}
          rtRw={rtRw()}
          onRtRwInput={setRtRw}
          healthHistory={healthHistory()}
          onHealthHistoryInput={setHealthHistory}
          allergies={allergies()}
          onAllergiesInput={setAllergies}
          bloodType={bloodType()}
          onBloodTypeInput={setBloodType}
        />

        <ModalFooter
          error={error()}
          busy={busy()}
          submitting={submitting()}
          onClose={props.onClose}
          onSubmit={() => void submit()}
        />
      </div>
    </div>
  );
}
