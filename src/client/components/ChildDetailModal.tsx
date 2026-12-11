import {
  createEffect,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import WeightChart from "./WeightChart";
import BabyAvatar from "./BabyAvatar";
import ReferralStepper from "./ReferralStepper";
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  fmtDelta,
  IMMUNIZATION_STATUS_LABEL,
  motherLabel,
  parseJson,
  REFERRAL_STATUS_LABEL,
  REFERRAL_STATUS_TONE,
  taskStatusLabel,
  taskStatusTone,
} from "../lib/format";

/** Input edit profil penuh dari bidan (divalidasi ulang di server). */
export interface ChildProfileInput {
  mother_name: string;
  mother_phone: string;
  child_name: string;
  date_of_birth: string;
  sex: "L" | "P";
  rt_rw: string;
  dasawisma: string | null;
  health_history: string | null;
  allergies: string | null;
  blood_type: string | null;
}

const REGISTER_FIELD_LABELS: Record<string, string> = {
  mother_name: "Nama ibu",
  child_name: "Nama anak",
  date_of_birth: "Tanggal lahir",
  sex: "Jenis kelamin",
  rt_rw: "RT/RW",
};

/** Nilai field register untuk ditampilkan (sex disimpan L/P, tampil dibaca manusia). */
function registerFieldDisplay(key: string, value: unknown): string {
  if (key === "sex") return value === "P" ? "Perempuan" : "Laki-laki";
  return String(value);
}

/**
 * Popup profil ibu & balita — satu-satunya tampilan profil anak:
 * identitas, kesehatan opsional, grafik + riwayat penimbangan,
 * riwayat imunisasi, WhatsApp ibu, dan rujukan. Semua penilaian
 * sudah dihitung backend; modal hanya me-render — kecuali form
 * edit profil (issue #1) yang hanya muncul bila induk memberi
 * `onSaveProfile` (bidan), dan mengirim nilai mentah untuk
 * divalidasi server.
 */
export default function ChildDetailModal(props: {
  child: any;
  puskesmasName?: string | null;
  busyRef: boolean;
  onClose: () => void;
  onCreateReferral: (child: any, reason: string) => void;
  onSaveMotherPhone?: (child: any, phone: string) => void;
  onSaveProfile?: (child: any, input: ChildProfileInput) => Promise<boolean>;
  onSendRegisterInvite?: (child: any) => void;
  onDecideRegisterUpdate?: (child: any, decision: "APPROVE" | "REJECT") => void;
  onOpenReferrals?: () => void;
  onOpenVaccines?: () => void;
}) {
  const [referralReason, setReferralReason] = createSignal("");
  const pendingReg = () => {
    const p = parseJson(c().pending_register_json);
    return p &&
      typeof p === "object" &&
      p.fields &&
      Object.keys(p.fields).length > 0
      ? p
      : null;
  };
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
    setEditing(true);
  }

  async function submitEdit() {
    const required: Array<[string, string]> = [
      [editMother(), "Nama ibu belum diisi"],
      [editPhone(), "Nomor WhatsApp ibu belum diisi"],
      [editChild(), "Nama anak belum diisi"],
      [editDob(), "Tanggal lahir anak belum diisi"],
      [editSex(), "Jenis kelamin anak belum dipilih"],
      [editRt(), "RT/RW belum diisi"],
    ];
    const missing = required.find(([v]) => !v.trim());
    if (missing) {
      setEditError(missing[1]);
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

  // Shortcut Esc untuk menutup popup
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  return (
    <div
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail ${childDisplayName(c())}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div class="modal-card modal-wide">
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
                {c().dasawisma ? ` · ${c().dasawisma}` : ""}
              </div>
              <h2 style={{ margin: 0 }}>{childDisplayName(c())}</h2>
              <div class="small muted">
                {c().sex === "L" ? "Laki-laki" : "Perempuan"} · usia{" "}
                {ageLabel(c().date_of_birth)}
                <Show when={c().birth_weight_kg}>
                  {" "}
                  · BB lahir {Number(c().birth_weight_kg).toFixed(2)} kg
                </Show>
                {" · "}
                {c().has_kia_book ? "Buku KIA ada" : "Tanpa Buku KIA"}
              </div>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              "align-items": "center",
              gap: "8px",
              "flex-wrap": "wrap",
            }}
          >
            <span
              class={`chip ${c().needs_attention ? "chip-amber" : "chip-green"}`}
            >
              {c().needs_attention ? "Perlu Perhatian" : "Terpantau"}
            </span>
            <Show when={props.onSaveProfile && !editing()}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={startEdit}
              >
                Edit profil
              </button>
            </Show>
          </div>
        </div>

        <Show when={editing()}>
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
                  onInput={(e) => setEditMother(e.currentTarget.value)}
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
                  onInput={(e) => setEditPhone(e.currentTarget.value)}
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
                  onInput={(e) => setEditChild(e.currentTarget.value)}
                />
              </div>
              <div class="field">
                <label for="edit-dob">Tanggal lahir anak</label>
                <input
                  id="edit-dob"
                  class="add-input"
                  type="date"
                  value={editDob()}
                  onInput={(e) => setEditDob(e.currentTarget.value)}
                />
              </div>
              <div class="field">
                <label for="edit-sex">Jenis kelamin anak</label>
                <select
                  id="edit-sex"
                  class="add-input"
                  value={editSex()}
                  onChange={(e) =>
                    setEditSex(e.currentTarget.value as "L" | "P" | "")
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
                  onInput={(e) => setEditRt(e.currentTarget.value)}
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
                  onInput={(e) => setEditDasawisma(e.currentTarget.value)}
                />
              </div>
              <div class="field">
                <label for="edit-blood">Golongan darah (opsional)</label>
                <select
                  id="edit-blood"
                  class="add-input"
                  value={editBlood()}
                  onChange={(e) => setEditBlood(e.currentTarget.value)}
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
                onInput={(e) => setEditHealth(e.currentTarget.value)}
              />
            </div>
            <div class="field">
              <label for="edit-allergies">
                Alergi (opsional, bila tercatat)
              </label>
              <input
                id="edit-allergies"
                class="add-input"
                type="text"
                placeholder="Contoh: alergi susu sapi"
                value={editAllergies()}
                onInput={(e) => setEditAllergies(e.currentTarget.value)}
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
                onClick={() => setEditing(false)}
              >
                Batal
              </button>
              <button
                type="button"
                class="btn btn-sm"
                disabled={props.busyRef}
                onClick={() => void submitEdit()}
              >
                {props.busyRef ? "Menyimpan…" : "Simpan profil"}
              </button>
            </div>
          </div>
        </Show>

        <Show when={(c().attention_reasons ?? []).length > 0}>
          <div class="monitor-box warn" style={{ "margin-top": "14px" }}>
            <strong class="small">Kenapa perlu perhatian</strong>
            <ul
              class="small"
              style={{
                margin: "6px 0 0",
                "padding-left": "18px",
                color: "var(--ink-soft)",
              }}
            >
              <For each={c().attention_reasons}>
                {(r: string) => <li>{r}</li>}
              </For>
            </ul>
          </div>
        </Show>

        <Show when={c().active_task}>
          {(t) => (
            <div class="monitor-box warn" style={{ "margin-top": "14px" }}>
              <div
                style={{
                  display: "flex",
                  "justify-content": "space-between",
                  "align-items": "center",
                  gap: "8px",
                }}
              >
                <strong class="small">Kunjungan bulan ini</strong>
                <span class={`chip chip-${taskStatusTone(t().status)}`}>
                  {taskStatusLabel(t().status)}
                </span>
              </div>
              <div class="small" style={{ "margin-top": "4px" }}>
                {(parseJson(t().reason_flags) as any[])
                  .map((f: any) => f.detail)
                  .join(" · ")}
              </div>
            </div>
          )}
        </Show>

        <div class="monitor-section-title" style={{ "margin-top": "16px" }}>
          Grafik Berat Badan — naik / turun per bulan
        </div>
        <Show
          when={ms().length > 0}
          fallback={<p class="small muted">Belum ada catatan penimbangan.</p>}
        >
          <WeightChart measurements={ms()} />
        </Show>

        <Show when={ms().length > 0}>
          <div class="monitor-section-title" style={{ "margin-top": "14px" }}>
            Riwayat Penimbangan
          </div>
          <div class="meas-table">
            <For each={[...ms()].reverse()}>
              {(m: any) => (
                <div class="meas-row">
                  <span class="num">{fmtDateOnly(m.measured_date)}</span>
                  <span class="num">
                    <b>{Number(m.weight_kg).toFixed(2)} kg</b>
                  </span>
                  <Show when={m.height_cm}>
                    <span class="num muted">
                      {Number(m.height_cm).toFixed(1)} cm
                    </span>
                  </Show>
                  <span class="small muted">
                    {m.assessment?.label}
                    <Show when={m.assessment?.delta_kg != null}>
                      {" "}
                      ({fmtDelta(m.assessment.delta_kg)})
                    </Show>
                  </span>
                </div>
              )}
            </For>
          </div>
        </Show>

        {/* Vaksin: ringkasan + riwayat lengkap — pencatatan dosis baru di halaman Vaksinasi */}
        <div class="monitor-section-title" style={{ "margin-top": "18px" }}>
          Riwayat Imunisasi
        </div>
        <div class="vax-summary-row">
          <span class="small">
            <b>Vaksin:</b>{" "}
            <span class="num">
              {counts().given}/{counts().total} sudah
            </span>
            <Show when={counts().missed > 0}>
              {" "}
              ·{" "}
              <span
                class="num"
                style={{ color: "var(--rose)", "font-weight": 700 }}
              >
                {counts().missed} terlewat
              </span>
            </Show>
            <Show when={counts().due > 0}>
              {" "}
              · <span class="num muted">{counts().due} terjadwal</span>
            </Show>
          </span>
          <Show when={props.onOpenVaccines}>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              onClick={() => props.onOpenVaccines?.()}
            >
              Catat vaksin di halaman Vaksinasi →
            </button>
          </Show>
        </div>
        <Show
          when={(c().immunizations ?? []).length > 0}
          fallback={<p class="small muted">Belum ada catatan vaksin.</p>}
        >
          <div class="meas-table">
            <For each={c().immunizations ?? []}>
              {(im: any) => (
                <div class="meas-row">
                  <strong class="small">{im.antigen}</strong>
                  <span
                    class={`chip ${
                      im.dose_status === "GIVEN"
                        ? "chip-green"
                        : im.dose_status === "MISSED"
                          ? "chip-red"
                          : "chip-grey"
                    }`}
                  >
                    {IMMUNIZATION_STATUS_LABEL[im.dose_status] ??
                      im.dose_status}
                  </span>
                  <span class="small muted">
                    {im.dose_status === "GIVEN" && im.date_given
                      ? `diberikan ${fmtDateOnly(im.date_given)}${im.place ? ` di ${im.place}` : ""}`
                      : im.due_date
                        ? `jatuh tempo ${fmtDateOnly(im.due_date)}`
                        : ""}
                  </span>
                </div>
              )}
            </For>
          </div>
        </Show>

        <div class="monitor-section-title" style={{ "margin-top": "18px" }}>
          Kesehatan
        </div>
        <Show
          when={c().health_history || c().allergies || c().blood_type}
          fallback={
            <p class="small muted">
              Belum tercatat — lengkapi lewat Edit profil bila memang ada
              datanya (KIA/catatan pemeriksaan), jangan dikarang.
            </p>
          }
        >
          <div class="monitor-box" style={{ margin: 0 }}>
            <Show when={c().health_history}>
              <div class="small" style={{ "margin-bottom": "4px" }}>
                <span class="muted">Riwayat penyakit: </span>
                {c().health_history}
              </div>
            </Show>
            <Show when={c().allergies}>
              <div class="small" style={{ "margin-bottom": "4px" }}>
                <span class="muted">Alergi: </span>
                {c().allergies}
              </div>
            </Show>
            <Show when={c().blood_type}>
              <div class="small">
                <span class="muted">Golongan darah: </span>
                {c().blood_type}
              </div>
            </Show>
          </div>
        </Show>

        <div class="monitor-section-title" style={{ "margin-top": "18px" }}>
          WhatsApp Ibu
        </div>
        <div class="small muted" style={{ "margin-bottom": "8px" }}>
          <Show
            when={c().mother_phone}
            fallback={
              <span>
                Nomor belum tercatat — catat nomor yang diberikan ibu agar
                balasan WhatsApp-nya masuk ke sistem.
              </span>
            }
          >
            <span>
              Nomor tercatat{" "}
              <span class="num">62•••{String(c().mother_phone).slice(-4)}</span>{" "}
              — balasan WA ibu masuk ke bot posyandu.
            </span>
          </Show>
        </div>
        <Show when={props.onSaveMotherPhone}>
          <div class="postpone-row">
            <input
              type="tel"
              placeholder="08xxxxxxxxxx"
              value={phoneInput()}
              onInput={(e) => setPhoneInput(e.currentTarget.value)}
            />
            <button
              type="button"
              class="btn btn-sm"
              disabled={props.busyRef || !phoneInput().trim()}
              onClick={() =>
                props.onSaveMotherPhone?.(c(), phoneInput().trim())
              }
            >
              Simpan Nomor
            </button>
            <Show when={c().mother_phone && props.onSendRegisterInvite}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={props.busyRef}
                onClick={() => props.onSendRegisterInvite?.(c())}
              >
                Kirim undangan isi data
              </button>
            </Show>
          </div>
        </Show>

        <Show when={pendingReg()}>
          {(p: any) => (
            <div class="monitor-box warn" style={{ "margin-top": "14px" }}>
              <div
                style={{
                  display: "flex",
                  "justify-content": "space-between",
                  "align-items": "center",
                  gap: "8px",
                }}
              >
                <strong class="small">Perubahan data dari WhatsApp</strong>
                <span class="chip chip-amber">Menunggu keputusan Ibu</span>
              </div>
              <div class="small" style={{ "margin-top": "8px" }}>
                <For each={Object.entries(p().fields ?? {})}>
                  {([key, value]: any) => (
                    <div
                      style={{
                        display: "flex",
                        gap: "6px",
                        "flex-wrap": "wrap",
                        "margin-bottom": "3px",
                      }}
                    >
                      <span class="muted" style={{ "min-width": "96px" }}>
                        {REGISTER_FIELD_LABELS[key] ?? key}:
                      </span>
                      <Show
                        when={String(c()[key] ?? "") !== String(value)}
                        fallback={
                          <span>{registerFieldDisplay(key, value)}</span>
                        }
                      >
                        <span
                          class="muted"
                          style={{ "text-decoration": "line-through" }}
                        >
                          {key === "sex" && c()[key]
                            ? registerFieldDisplay(key, c()[key])
                            : (c()[key] ?? "—")}
                        </span>
                        <span>→</span>
                        <b>{registerFieldDisplay(key, value)}</b>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
              <div class="small muted" style={{ "margin-top": "6px" }}>
                via {p().via === "voice" ? "voice note" : "teks WA"} ·{" "}
                {fmtDateOnly(p().submittedAt)}
              </div>
              <Show when={props.onDecideRegisterUpdate}>
                <div
                  style={{
                    display: "flex",
                    gap: "8px",
                    "margin-top": "10px",
                    "flex-wrap": "wrap",
                  }}
                >
                  <button
                    type="button"
                    class="btn btn-sm"
                    disabled={props.busyRef}
                    onClick={() =>
                      props.onDecideRegisterUpdate?.(c(), "APPROVE")
                    }
                  >
                    Setujui Perubahan
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    disabled={props.busyRef}
                    onClick={() =>
                      props.onDecideRegisterUpdate?.(c(), "REJECT")
                    }
                  >
                    Tolak
                  </button>
                </div>
              </Show>
            </div>
          )}
        </Show>

        <div class="monitor-section-title" style={{ "margin-top": "18px" }}>
          Rujukan
        </div>
        <Show
          when={c().active_referral}
          fallback={
            <div>
              <p class="small muted" style={{ margin: "0 0 8px" }}>
                Belum ada rujukan aktif. Kandidat rujukan yang dibuat di sini
                diputuskan bidan di menu Rujukan, lalu dikirim ke{" "}
                {props.puskesmasName ?? "Puskesmas"}.
              </p>
              <div class="postpone-row">
                <input
                  type="text"
                  placeholder="Alasan rujukan… (mis. BB turun 2 bulan, penanda BGM)"
                  value={referralReason()}
                  onInput={(e) => setReferralReason(e.currentTarget.value)}
                />
                <button
                  class="btn btn-amber btn-sm"
                  disabled={props.busyRef || !referralReason().trim()}
                  onClick={() => {
                    props.onCreateReferral(c(), referralReason().trim());
                    setReferralReason("");
                  }}
                >
                  {props.busyRef ? "Membuat…" : "Buat Kandidat Rujukan"}
                </button>
              </div>
            </div>
          }
        >
          {(r: any) => (
            <div class="monitor-box warn">
              <div
                style={{
                  display: "flex",
                  "justify-content": "space-between",
                  "align-items": "center",
                  gap: "8px",
                  "flex-wrap": "wrap",
                }}
              >
                <span
                  class={`chip chip-${REFERRAL_STATUS_TONE[r().status] ?? "grey"}`}
                >
                  {REFERRAL_STATUS_LABEL[r().status] ?? r().status}
                </span>
                <Show when={props.onOpenReferrals}>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    onClick={() => props.onOpenReferrals?.()}
                  >
                    Buka menu Rujukan →
                  </button>
                </Show>
              </div>
              <div class="small" style={{ "margin-top": "6px" }}>
                {r().reason}
              </div>
              <div class="small muted" style={{ "margin-top": "2px" }}>
                Tujuan:{" "}
                {r().destination_puskesmas ??
                  props.puskesmasName ??
                  "Puskesmas"}{" "}
                · Sumber: {r().source_label ?? "—"}
              </div>
              <div style={{ "margin-top": "8px" }}>
                <ReferralStepper
                  stepIndex={r().step_index ?? -1}
                  rejected={r().status === "REJECTED"}
                />
              </div>
            </div>
          )}
        </Show>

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
            onClick={() => props.onClose()}
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
