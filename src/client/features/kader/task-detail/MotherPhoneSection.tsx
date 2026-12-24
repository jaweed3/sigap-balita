import { createSignal, Show } from "solid-js";
import FieldError, { RequiredMark } from "../../../components/FieldError";
import { describedBy, focusFirstError } from "../../../lib/formValidation";

export default function MotherPhoneSection(props: {
  task: any;
  replyLabel: string;
  busy: boolean;
  phoneInput: string;
  onPhoneInputChange: (value: string) => void;
  onSaveMotherPhone: (phone: string) => void;
}) {
  const task = () => props.task;
  const [phoneError, setPhoneError] = createSignal("");

  function savePhone() {
    if (!props.phoneInput.trim()) {
      setPhoneError("Nomor WhatsApp ibu wajib diisi.");
      focusFirstError({ "kader-mother-phone": "x" }, ["kader-mother-phone"]);
      return;
    }
    setPhoneError("");
    props.onSaveMotherPhone(props.phoneInput.trim());
  }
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
      <form
        noValidate
        style={{ "margin-top": "6px" }}
        onSubmit={(e) => {
          e.preventDefault();
          savePhone();
        }}
      >
        <div class="field">
          <label for="kader-mother-phone">
            Nomor WhatsApp ibu
            <RequiredMark />
          </label>
          <div class="postpone-row">
            <input
              id="kader-mother-phone"
              type="tel"
              inputmode="tel"
              required
              aria-invalid={phoneError() ? "true" : undefined}
              aria-describedby={describedBy(
                "kader-mother-phone",
                phoneError() || undefined,
              )}
              placeholder="08xxxxxxxxxx"
              value={props.phoneInput}
              onInput={(e) => {
                props.onPhoneInputChange(e.currentTarget.value);
                if (phoneError()) setPhoneError("");
              }}
            />
            <button
              type="submit"
              class="btn btn-outline btn-sm"
              disabled={props.busy}
            >
              Simpan Nomor
            </button>
          </div>
          <FieldError
            id="kader-mother-phone"
            error={phoneError() || undefined}
          />
        </div>
      </form>
    </div>
  );
}
