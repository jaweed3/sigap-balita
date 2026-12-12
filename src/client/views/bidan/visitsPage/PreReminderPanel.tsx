import { For, Show } from "solid-js";
import {
  scheduleRuleLabel,
  type PosyanduScheduleRule,
} from "../../../../shared/posyanduSchedule";

export interface KaderOverload {
  label: string;
  n: number;
}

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
  return (
    <div class="panel" style={{ "margin-bottom": "14px" }}>
      <div
        style={{
          display: "flex",
          gap: "8px",
          "flex-wrap": "wrap",
          "align-items": "center",
        }}
      >
        <div class="small" style={{ flex: "1 1 320px" }}>
          <Show
            when={props.scheduleRule}
            fallback={
              <>
                <b>Pengingat hari posyandu belum otomatis.</b> Aturan jadwal
                posyandu ini belum diatur — atur di Pengaturan agar sistem
                mengirim pengingat H-2/H-1/hari-H via WhatsApp, atau kirim
                manual untuk tanggal tertentu.
              </>
            }
          >
            {(rule) => (
              <>
                <b>Pengingat hari posyandu otomatis via WhatsApp</b> (H-2, H-1,
                hari-H). Jadwal posyandu ini: {scheduleRuleLabel(rule())}
                <Show when={props.nextPosyanduLabel}>
                  {" "}
                  — berikutnya {props.nextPosyanduLabel}.
                </Show>
              </>
            )}
          </Show>
        </div>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={() => props.onOpenSettings()}
        >
          Ubah di Pengaturan
        </button>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={() => props.onToggleManual()}
        >
          {props.showManual ? "Tutup kirim manual" : "Kirim manual"}
        </button>
      </div>
      <Show when={props.showManual}>
        <div class="small muted" style={{ margin: "10px 0" }}>
          Kirim sekali untuk tanggal pilihan — hanya ke ibu balita yang nomor
          WA-nya tercatat. Kegiatan beraturan lebih baik diatur di Pengaturan
          agar terkirim otomatis.
        </div>
        <div
          style={{
            display: "flex",
            gap: "8px",
            "flex-wrap": "wrap",
            "align-items": "end",
          }}
        >
          <div class="field" style={{ margin: 0 }}>
            <label for="pre-reminder-date">Tanggal posyandu</label>
            <input
              id="pre-reminder-date"
              type="date"
              value={props.preDate}
              min={props.todayIso}
              onInput={(e) => props.onPreDateChange(e.currentTarget.value)}
            />
          </div>
          <div class="field" style={{ margin: 0 }}>
            <label for="pre-reminder-offset">Kirim sebagai</label>
            <select
              id="pre-reminder-offset"
              value={props.preOffset}
              onChange={(e) => props.onPreOffsetChange(e.currentTarget.value)}
            >
              <option value="2">H-2 (2 hari sebelum)</option>
              <option value="1">H-1 (sehari sebelum)</option>
              <option value="0">Hari-H</option>
            </select>
          </div>
          <button
            type="button"
            class="btn btn-sm"
            disabled={props.busy || !props.preDate}
            onClick={props.onSendPreReminder}
          >
            Kirim pengingat ke ibu
          </button>
        </div>
        <Show when={props.preResult}>
          <div class="small" style={{ "margin-top": "8px" }}>
            {props.preResult}
          </div>
        </Show>
      </Show>
      <Show when={props.overloads.length > 0}>
        <div
          style={{
            display: "flex",
            gap: "6px",
            "flex-wrap": "wrap",
            "margin-top": "10px",
          }}
        >
          <For each={props.overloads}>
            {(o) => (
              <span class="chip chip-rose">
                {o.label}: {o.n} tugas menunggu/disepakati (kapasitas{" "}
                {props.capacity}/minggu)
              </span>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
