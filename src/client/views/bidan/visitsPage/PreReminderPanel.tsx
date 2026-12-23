import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import Modal from "../../../components/Modal";
import FieldError, { RequiredMark } from "../../../components/FieldError";
import { describedBy, focusFirstError } from "../../../lib/formValidation";
import type { PosyanduScheduleRule } from "../../../../shared/posyanduSchedule";
import { bidanApi, type PreReminderPreview } from "../../../api";
import {
  exactRecipientPreviewText,
  preReminderProviderText,
  recipientPreviewText,
  renderPreReminderExample,
} from "../../../lib/preReminder";

export interface KaderOverload {
  label: string;
  n: number;
}

/**
 * Strip pengingat posyandu: SATU baris status + jalan pintas, bukan panel
 * besar. Form kirim manual adalah urusan sekunder — tertutup secara
 * default dan terbuka sebagai kotak ringkas di bawah strip, supaya
 * antrean kunjungan (pekerjaan utama halaman ini) langsung terlihat.
 */
export default function PreReminderPanel(props: {
  scheduleRule: PosyanduScheduleRule | null;
  nextPosyanduLabel: string | null;
  onOpenSettings: () => void;
  showManual: boolean;
  onToggleManual: () => void;
  preDate: string;
  todayIso: string;
  onPreDateChange: (value: string) => void;
  preOffset: string;
  onPreOffsetChange: (value: string) => void;
  busy: boolean;
  onSendPreReminder: () => void;
  preResult: string;
  overloads: KaderOverload[];
  capacity: number;
  /** Total balita terdaftar: batas atas penerima (saringan persis di server). */
  childrenTotal?: number | null;
  /** Template pengingat dari Pengaturan; kosong = template bawaan. */
  messageTemplate?: string;
}) {
  const [dateError, setDateError] = createSignal("");
  // Pratinjau exact dari server (UNIDA-506); gagal = cadangan batas atas.
  const [preview, setPreview] = createSignal<PreReminderPreview | null>(null);
  const [previewState, setPreviewState] = createSignal<
    "idle" | "loading" | "ok" | "failed"
  >("idle");
  createEffect(() => {
    const open = props.showManual;
    const date = props.preDate;
    const offset = props.preOffset;
    void props.preResult; // muat ulang sesudah kirim: already_sent berubah
    if (!open || !date) {
      setPreview(null);
      setPreviewState("idle");
      return;
    }
    setPreviewState("loading");
    let cancelled = false;
    const timer = setTimeout(() => {
      bidanApi
        .previewPreReminders({
          posyandu_date: date,
          offset_days: Number(offset),
        })
        .then((r) => {
          if (cancelled) return;
          setPreview(r);
          setPreviewState("ok");
        })
        .catch(() => {
          if (cancelled) return;
          setPreview(null);
          setPreviewState("failed");
        });
    }, 300);
    onCleanup(() => {
      cancelled = true;
      clearTimeout(timer);
    });
  });
  const exact = () => (previewState() === "ok" ? preview() : null);
  const sendDisabled = () =>
    props.busy ||
    previewState() === "loading" ||
    (exact() ? exact()!.recipients === 0 : props.childrenTotal === 0);
  const sendLabel = () => {
    const p = exact();
    if (p) return `Kirim ke ${p.recipients} ibu`;
    return props.childrenTotal
      ? `Kirim ke hingga ${props.childrenTotal} ibu`
      : "Kirim pengingat ke ibu";
  };

  function send() {
    if (!props.preDate) {
      setDateError("Tanggal posyandu wajib diisi.");
      focusFirstError({ "pre-reminder-date": "x" }, ["pre-reminder-date"]);
      return;
    }
    setDateError("");
    props.onSendPreReminder();
  }

  return (
    <div class="reminder-wrap">
      <div class="reminder-strip">
        <span class="reminder-dot" aria-hidden="true" />
        <p class="reminder-strip-text">
          <Show
            when={props.scheduleRule}
            fallback={
              <>
                <b>Pengingat posyandu belum otomatis</b> — atur jadwalnya sekali
                agar ibu diingatkan H-2, H-1, dan hari-H.
              </>
            }
          >
            <>
              <b>Pengingat otomatis aktif.</b>{" "}
              <Show
                when={props.nextPosyanduLabel}
                fallback="H-2, H-1, dan hari-H via WhatsApp."
              >
                {(label) => (
                  <>Berikutnya {label} — H-2, H-1, dan hari-H via WhatsApp.</>
                )}
              </Show>
            </>
          </Show>
        </p>
        <Show when={!props.scheduleRule}>
          <button
            type="button"
            class="btn btn-outline btn-sm reminder-btn-primary"
            onClick={() => props.onOpenSettings()}
          >
            Atur di Pengaturan
          </button>
        </Show>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={() => props.onToggleManual()}
          aria-expanded={props.showManual}
        >
          {props.showManual ? "Tutup kirim manual" : "Kirim manual sekali"}
        </button>
      </div>

      <Show when={props.showManual}>
        <Modal
          label="Kirim pengingat manual sekali"
          onClose={props.onToggleManual}
        >
          <h2 style={{ margin: "0 0 4px" }}>Kirim pengingat manual sekali</h2>
          <p class="small muted" style={{ margin: 0 }}>
            Sekali kirim untuk tanggal pilihan — hanya ke ibu yang nomor WA-nya
            tercatat. Kegiatan beraturan diatur sekali di Pengaturan agar
            terkirim otomatis.
          </p>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <div class="reminder-modal-form">
              <div class="field reminder-field">
                <label for="pre-reminder-date">
                  Tanggal posyandu
                  <RequiredMark />
                </label>
                <input
                  id="pre-reminder-date"
                  type="date"
                  lang="id-ID"
                  value={props.preDate}
                  min={props.todayIso}
                  required
                  aria-invalid={dateError() ? "true" : undefined}
                  aria-describedby={describedBy(
                    "pre-reminder-date",
                    dateError() || undefined,
                  )}
                  onInput={(e) => {
                    props.onPreDateChange(e.currentTarget.value);
                    if (dateError()) setDateError("");
                  }}
                />
                <FieldError
                  id="pre-reminder-date"
                  error={dateError() || undefined}
                />
              </div>
              <div class="field reminder-field">
                <label for="pre-reminder-offset">
                  Kirim sebagai
                  <RequiredMark />
                </label>
                <select
                  id="pre-reminder-offset"
                  required
                  value={props.preOffset}
                  onChange={(e) =>
                    props.onPreOffsetChange(e.currentTarget.value)
                  }
                >
                  <option value="2">H-2 (2 hari sebelum)</option>
                  <option value="1">H-1 (sehari sebelum)</option>
                  <option value="0">Hari-H</option>
                </select>
              </div>
            </div>
            <div
              class="small"
              role="status"
              aria-label="Pratinjau penerima dan isi pesan"
              style={{
                "margin-top": "12px",
                padding: "10px 12px",
                border: "1px solid var(--line)",
                "border-radius": "10px",
                background: "var(--surface-alt)",
              }}
            >
              <b>Sebelum kirim, periksa dulu.</b>{" "}
              <Show when={previewState() === "loading"}>
                Menghitung penerima persis…
              </Show>
              <Show when={exact()}>
                {(p) => (
                  <>
                    {exactRecipientPreviewText(p())}{" "}
                    {preReminderProviderText(p().provider)}
                  </>
                )}
              </Show>
              <Show when={previewState() === "failed"}>
                Pratinjau persis belum bisa dimuat dari server, jadi ini
                perkiraan batas atas.{" "}
                {recipientPreviewText(props.childrenTotal)}
              </Show>
              <Show when={previewState() === "idle"}>
                {recipientPreviewText(props.childrenTotal)}
              </Show>
              <div style={{ "margin-top": "8px" }}>
                <span class="muted">
                  {exact()?.example_message
                    ? "Contoh isi pesan (penerima pertama):"
                    : "Contoh isi pesan:"}
                </span>
                <blockquote style={{ margin: "4px 0 0" }}>
                  {exact()?.example_message ??
                    renderPreReminderExample(
                      props.messageTemplate ?? "",
                      props.preDate,
                    )}
                </blockquote>
              </div>
            </div>
            <Show when={props.preResult}>
              <div class="small" role="status" style={{ "margin-top": "10px" }}>
                {props.preResult}
              </div>
            </Show>
            <div class="reminder-modal-actions">
              <button type="submit" class="btn" disabled={sendDisabled()}>
                {sendLabel()}
              </button>
              <button
                type="button"
                class="btn btn-outline"
                onClick={() => props.onToggleManual()}
              >
                Batal
              </button>
            </div>
          </form>
        </Modal>
      </Show>

      <For each={props.overloads}>
        {(o) => (
          <p class="reminder-overload" role="status">
            Beban {o.label}: {o.n} tugas belum selesai — melebihi kapasitas{" "}
            {props.capacity}/minggu.
          </p>
        )}
      </For>
    </div>
  );
}
