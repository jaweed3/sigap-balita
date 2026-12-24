import { Show } from "solid-js";
import { fieldErrorId, fieldHelperId } from "../lib/formValidation";

/** Penanda wajib di label: bintang terlihat + teks untuk pembaca layar. */
export function RequiredMark() {
  return (
    <>
      {" "}
      <span class="required-mark" aria-hidden="true">
        *
      </span>
      <span class="sr-only">(wajib diisi)</span>
    </>
  );
}

/** Teks bantuan dampak field, terhubung lewat aria-describedby. */
export function FieldHelper(props: { id: string; children: string }) {
  return (
    <p class="field-helper" id={fieldHelperId(props.id)}>
      {props.children}
    </p>
  );
}

/** Error inline tepat di bawah field-nya (UNIDA-504). */
export default function FieldError(props: {
  id: string;
  error: string | undefined;
}) {
  return (
    <Show when={props.error}>
      {(error) => (
        <p class="field-error" id={fieldErrorId(props.id)} role="alert">
          {error()}
        </p>
      )}
    </Show>
  );
}
