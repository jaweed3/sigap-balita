import { createSignal, Show } from "solid-js";
import FieldError, { RequiredMark } from "../FieldError";
import { describedBy, focusFirstError } from "../../lib/formValidation";

interface HealthWhatsAppProps {
  child: any;
  phoneInput: string;
  onPhoneInputChange: (value: string) => void;
  busyRef: boolean;
  onSaveMotherPhone?: (phone: string) => void;
  onSendRegisterInvite?: () => void;
}

/** Kesehatan opsional tercatat + nomor WhatsApp ibu. */
export default function HealthWhatsApp(props: HealthWhatsAppProps) {
  const c = () => props.child;
  const phoneInput = () => props.phoneInput;
  const [phoneError, setPhoneError] = createSignal("");

  function savePhone() {
    if (!phoneInput().trim()) {
      setPhoneError("Nomor WhatsApp ibu wajib diisi.");
      focusFirstError({ "child-mother-phone": "x" }, ["child-mother-phone"]);
      return;
    }
    setPhoneError("");
    props.onSaveMotherPhone?.(phoneInput().trim());
  }

  return (
    <>
      <div class="monitor-section-title" style={{ "margin-top": "18px" }}>
        Kesehatan
      </div>
      <Show
        when={c().health_history || c().allergies || c().blood_type}
        fallback={
          <p class="small muted">
            Belum tercatat — lengkapi lewat Edit profil bila memang ada datanya
            (KIA/catatan pemeriksaan), jangan dikarang.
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
              Nomor belum tercatat — catat nomor yang diberikan ibu agar balasan
              WhatsApp-nya masuk ke sistem.
            </span>
          }
        >
          <span>
            Nomor tercatat{" "}
            <span class="num">62•••{String(c().mother_phone).slice(-4)}</span> —
            balasan WA ibu masuk ke bot posyandu.
          </span>
        </Show>
      </div>
      <Show when={props.onSaveMotherPhone}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            savePhone();
          }}
        >
          <div class="field">
            <label for="child-mother-phone">
              Nomor WhatsApp ibu
              <RequiredMark />
            </label>
            <div class="postpone-row">
              <input
                id="child-mother-phone"
                type="tel"
                inputmode="tel"
                required
                aria-invalid={phoneError() ? "true" : undefined}
                aria-describedby={describedBy(
                  "child-mother-phone",
                  phoneError() || undefined,
                )}
                placeholder="08xxxxxxxxxx"
                value={phoneInput()}
                onInput={(e) => {
                  props.onPhoneInputChange(e.currentTarget.value);
                  if (phoneError()) setPhoneError("");
                }}
              />
              <button type="submit" class="btn btn-sm" disabled={props.busyRef}>
                Simpan Nomor
              </button>
              <Show when={c().mother_phone && props.onSendRegisterInvite}>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  disabled={props.busyRef}
                  onClick={() => props.onSendRegisterInvite?.()}
                >
                  Kirim undangan isi data
                </button>
              </Show>
            </div>
            <FieldError
              id="child-mother-phone"
              error={phoneError() || undefined}
            />
          </div>
        </form>
      </Show>
    </>
  );
}
