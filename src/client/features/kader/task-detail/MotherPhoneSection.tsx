import { Show } from "solid-js";

export default function MotherPhoneSection(props: {
  task: any;
  replyLabel: string;
  busy: boolean;
  phoneInput: string;
  onPhoneInputChange: (value: string) => void;
  onSaveMotherPhone: (phone: string) => void;
}) {
  const task = () => props.task;
  return (
    <div style={{ "margin-top": "12px" }}>
      <div class="small muted">
        WA Ibu:{" "}
        {task().mother_phone ? (
          <span class="num">62•••{String(task().mother_phone).slice(-4)}</span>
        ) : (
          "belum ada nomor — tanyakan ke ibu saat kunjungan"
        )}
        <Show when={props.replyLabel}>
          <>
            {" "}
            ·{" "}
            <span
              style={{
                color:
                  task().reply_code === "DANGER"
                    ? "var(--rose)"
                    : "var(--emerald-deep)",
                "font-weight": 600,
              }}
            >
              Balasan WA: {props.replyLabel}
            </span>
          </>
        </Show>
      </div>
      <div class="postpone-row" style={{ "margin-top": "6px" }}>
        <input
          type="tel"
          placeholder="08xxxxxxxxxx"
          value={props.phoneInput}
          onInput={(e) => props.onPhoneInputChange(e.currentTarget.value)}
        />
        <button
          type="button"
          class="btn btn-outline btn-sm"
          disabled={props.busy || !props.phoneInput.trim()}
          onClick={() => props.onSaveMotherPhone(props.phoneInput.trim())}
        >
          Simpan Nomor
        </button>
      </div>
    </div>
  );
}
