import { createSignal, onCleanup, onMount, Show } from "solid-js";

export interface NewMotherInput {
  mother_name: string;
  mother_phone: string;
  child_name: string;
  date_of_birth: string;
  sex: "L" | "P";
  rt_rw: string;
  source: "manual" | "whatsapp";
  health_history?: string | null;
  allergies?: string | null;
  blood_type?: string | null;
}

export interface WaRegisterDraft {
  motherName: string | null;
  childName: string | null;
  dateOfBirth: string | null;
  sex: "L" | "P" | null;
  rtRw: string | null;
  ageText: string | null;
}

export interface WaDraftResult {
  status: string;
  draft: WaRegisterDraft | null;
}

/** Umur otomatis dari tanggal lahir (dihitung sistem, tidak diisi bidan). */
function ageFromDob(dob: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  const by = Number(m[1]),
    bm = Number(m[2]),
    bd = Number(m[3]);
  const now = new Date();
  let months = (now.getFullYear() - by) * 12 + (now.getMonth() + 1 - bm);
  if (now.getDate() < bd) months--;
  if (months < 0) return null;
  const y = Math.floor(months / 12);
  const mo = months % 12;
  if (y > 0) return `${y} tahun ${mo} bulan`;
  return mo === 0 ? "baru lahir (kurang dari 1 bulan)" : `${mo} bulan`;
}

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
    if (!filled && !waMessage())
      setWaMessage(
        "Belum ada data dari WhatsApp untuk nomor ini. Kirim undangannya dulu, lalu tunggu balasan ibu.",
      );
  }

  function switchMode(next: "manual" | "whatsapp") {
    setMode(next);
    setError("");
    if (next === "manual") stopPolling();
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
  onCleanup(stopPolling);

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

        <div class="filter-row" role="tablist" aria-label="Cara pengisian">
          <button
            type="button"
            class={`pill-btn ${mode() === "manual" ? "active" : ""}`}
            onClick={() => switchMode("manual")}
          >
            Isi manual di sini
          </button>
          <button
            type="button"
            class={`pill-btn ${mode() === "whatsapp" ? "active" : ""}`}
            onClick={() => switchMode("whatsapp")}
          >
            Via WhatsApp ibu
          </button>
        </div>

        <div class="field">
          <label for="add-phone">Nomor WhatsApp ibu</label>
          <input
            id="add-phone"
            class="add-input"
            type="tel"
            inputmode="tel"
            placeholder="08xxxxxxxxxx"
            value={phone()}
            onInput={(e) => setPhone(e.currentTarget.value)}
          />
        </div>

        <Show when={mode() === "whatsapp"}>
          <div class="monitor-box" style={{ "margin-bottom": "14px" }}>
            <div class="small muted" style={{ "margin-bottom": "8px" }}>
              Cukup nomornya saja — undangan dikirim ke nomor ini. Ibu membalas
              dengan nama ibu, nama anak, tanggal lahir, jenis kelamin, dan
              RT/RW (teks atau voice note). Bot akan membacakan ulang datanya
              untuk diklarifikasi sebelum masuk ke sini.
            </div>
            <div class="postpone-row">
              <button
                type="button"
                class="btn btn-sm"
                disabled={busy() || !phone().trim()}
                onClick={() => void sendInvite()}
              >
                {sendingWa() ? "Mengirim…" : "Kirim undangan via WhatsApp"}
              </button>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={busy() || !phone().trim()}
                onClick={() => void checkWaDraft()}
              >
                {fetchingWa() ? "Memeriksa…" : "Cek balasan WhatsApp"}
              </button>
            </div>
            <Show when={waMessage()}>
              <div
                class="small"
                style={{ "margin-top": "8px", "font-weight": 600 }}
              >
                {waMessage()}
              </div>
            </Show>
          </div>
        </Show>

        <div class="add-form-grid">
          <div class="field">
            <label for="add-mother">Nama ibu</label>
            <input
              id="add-mother"
              class="add-input"
              type="text"
              placeholder="Nama ibu kandung"
              value={motherName()}
              onInput={(e) => setMotherName(e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="add-child">Nama anak</label>
            <input
              id="add-child"
              class="add-input"
              type="text"
              placeholder="Nama balita"
              value={childName()}
              onInput={(e) => setChildName(e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="add-dob">Tanggal lahir anak</label>
            <input
              id="add-dob"
              class="add-input"
              type="date"
              value={dob()}
              onInput={(e) => setDob(e.currentTarget.value)}
            />
            <Show when={ageFromDob(dob())}>
              <div class="small muted" style={{ "margin-top": "4px" }}>
                Umur otomatis: <b>{ageFromDob(dob())}</b>
              </div>
            </Show>
          </div>
          <div class="field">
            <label for="add-sex">Jenis kelamin anak</label>
            <select
              id="add-sex"
              class="add-input"
              value={sex()}
              onChange={(e) => setSex(e.currentTarget.value as "L" | "P" | "")}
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
              value={rtRw()}
              onInput={(e) => setRtRw(e.currentTarget.value)}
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
            value={healthHistory()}
            onInput={(e) => setHealthHistory(e.currentTarget.value)}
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
              value={allergies()}
              onInput={(e) => setAllergies(e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="add-blood">Golongan darah (opsional)</label>
            <select
              id="add-blood"
              class="add-input"
              value={bloodType()}
              onChange={(e) => setBloodType(e.currentTarget.value)}
            >
              <option value="">Belum diketahui</option>
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="AB">AB</option>
              <option value="O">O</option>
            </select>
          </div>
        </div>

        <Show when={error()}>
          <div class="alert alert-err" style={{ "margin-top": "4px" }}>
            <span>{error()}</span>
          </div>
        </Show>

        <div
          style={{
            display: "flex",
            "justify-content": "flex-end",
            gap: "8px",
            "margin-top": "6px",
          }}
        >
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => props.onClose()}
          >
            Batal
          </button>
          <button
            type="button"
            class="btn btn-sm"
            disabled={busy()}
            onClick={() => void submit()}
          >
            {submitting() ? "Menyimpan…" : "Simpan Data Ibu & Balita"}
          </button>
        </div>
      </div>
    </div>
  );
}
