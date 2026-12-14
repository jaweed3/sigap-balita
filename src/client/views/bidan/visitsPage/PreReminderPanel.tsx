import { createEffect, For, onCleanup, Show } from "solid-js";
import type { PosyanduScheduleRule } from "../../../../shared/posyanduSchedule";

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
}) {
  createEffect(() => {
    if (!props.showManual) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onToggleManual();
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => window.removeEventListener("keydown", onKeyDown));
  });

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
        <div
          class="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Kirim pengingat manual sekali"
          onClick={(e) => {
            if (e.target === e.currentTarget) props.onToggleManual();
          }}
        >
          <div class="modal-card">
            <h2 style={{ margin: "0 0 4px" }}>Kirim pengingat manual sekali</h2>
            <p class="small muted" style={{ margin: 0 }}>
              Sekali kirim untuk tanggal pilihan — hanya ke ibu yang nomor
              WA-nya tercatat. Kegiatan beraturan diatur sekali di Pengaturan
              agar terkirim otomatis.
            </p>
            <div class="reminder-modal-form">
              <div class="field reminder-field">
                <label for="pre-reminder-date">Tanggal posyandu</label>
                <input
                  id="pre-reminder-date"
                  type="date"
                  lang="id-ID"
                  value={props.preDate}
                  min={props.todayIso}
                  onInput={(e) => props.onPreDateChange(e.currentTarget.value)}
                />
              </div>
              <div class="field reminder-field">
                <label for="pre-reminder-offset">Kirim sebagai</label>
                <select
                  id="pre-reminder-offset"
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
            <Show when={props.preResult}>
              <div class="small" style={{ "margin-top": "10px" }}>
                {props.preResult}
              </div>
            </Show>
            <div class="reminder-modal-actions">
              <button
                type="button"
                class="btn"
                disabled={props.busy || !props.preDate}
                onClick={props.onSendPreReminder}
              >
                Kirim pengingat ke ibu
              </button>
              <button
                type="button"
                class="btn btn-outline"
                onClick={() => props.onToggleManual()}
              >
                Batal
              </button>
            </div>
          </div>
        </div>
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
