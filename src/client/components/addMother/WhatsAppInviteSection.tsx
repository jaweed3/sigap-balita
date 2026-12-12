import { Show } from "solid-js";

interface WhatsAppInviteSectionProps {
  mode: "manual" | "whatsapp";
  phone: string;
  onPhoneInput: (value: string) => void;
  busy: boolean;
  sendingWa: boolean;
  fetchingWa: boolean;
  waMessage: string;
  onSendInvite: () => void;
  onCheckWaDraft: () => void;
}

export default function WhatsAppInviteSection(
  props: WhatsAppInviteSectionProps,
) {
  return (
    <>
      <div class="field">
        <label for="add-phone">Nomor WhatsApp ibu</label>
        <input
          id="add-phone"
          class="add-input"
          type="tel"
          inputmode="tel"
          placeholder="08xxxxxxxxxx"
          value={props.phone}
          onInput={(e) => props.onPhoneInput(e.currentTarget.value)}
        />
      </div>

      <Show when={props.mode === "whatsapp"}>
        <div class="monitor-box" style={{ "margin-bottom": "14px" }}>
          <div class="small muted" style={{ "margin-bottom": "8px" }}>
            Cukup nomornya saja — undangan dikirim ke nomor ini. Ibu membalas
            dengan nama ibu, nama anak, tanggal lahir, jenis kelamin, dan RT/RW
            (teks atau voice note). Bot akan membacakan ulang datanya untuk
            diklarifikasi sebelum masuk ke sini.
          </div>
          <div class="postpone-row">
            <button
              type="button"
              class="btn btn-sm"
              disabled={props.busy || !props.phone.trim()}
              onClick={() => props.onSendInvite()}
            >
              {props.sendingWa ? "Mengirim…" : "Kirim undangan via WhatsApp"}
            </button>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              disabled={props.busy || !props.phone.trim()}
              onClick={() => props.onCheckWaDraft()}
            >
              {props.fetchingWa ? "Memeriksa…" : "Cek balasan WhatsApp"}
            </button>
          </div>
          <Show when={props.waMessage}>
            <div
              class="small"
              style={{ "margin-top": "8px", "font-weight": 600 }}
            >
              {props.waMessage}
            </div>
          </Show>
        </div>
      </Show>
    </>
  );
}
