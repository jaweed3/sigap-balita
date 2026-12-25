import { createSignal, Show } from "solid-js";
import FieldError, { RequiredMark } from "./FieldError";
import {
  describedBy,
  focusFirstError,
  requiredErrors,
  type FieldErrors,
} from "../lib/formValidation";

/**
 * Form ganti kata sandi akun yang sedang login (dipakai Pengaturan bidan
 * dan kader). Kata sandi saat ini wajib benar; kata sandi baru minimal
 * 8 karakter. Sesi lain milik pengguna ini diputus server, sesi halaman
 * ini tetap hidup.
 */
export default function ChangePasswordForm(props?: { onSuccess?: () => void }) {
  const [current, setCurrent] = createSignal("");
  const [next, setNext] = createSignal("");
  const [confirm, setConfirm] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [done, setDone] = createSignal(false);
  const [fieldErrors, setFieldErrors] = createSignal<FieldErrors>({});

  async function submit(e: Event) {
    e.preventDefault();
    setError("");
    setDone(false);
    const errs = requiredErrors([
      {
        id: "change-pw-current",
        label: "Kata sandi saat ini",
        value: current(),
      },
      { id: "change-pw-next", label: "Kata sandi baru", value: next() },
      {
        id: "change-pw-confirm",
        label: "Ulangi kata sandi baru",
        value: confirm(),
      },
    ]);
    if (!errs["change-pw-next"] && next().length < 8)
      errs["change-pw-next"] = "Kata sandi baru minimal 8 karakter.";
    if (!errs["change-pw-confirm"] && next() !== confirm())
      errs["change-pw-confirm"] = "Konfirmasi kata sandi baru tidak sama.";
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      focusFirstError(errs, [
        "change-pw-current",
        "change-pw-next",
        "change-pw-confirm",
      ]);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          current_password: current(),
          new_password: next(),
        }),
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          data &&
          typeof data === "object" &&
          "error" in data &&
          typeof (data as { error: unknown }).error === "string"
            ? (data as { error: string }).error
            : "Ganti kata sandi gagal. Coba lagi.";
        setError(message);
        return;
      }
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone(true);
      props?.onSuccess?.();
    } catch {
      setError("Tidak dapat terhubung ke server. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      style={{ "margin-top": "20px", "max-width": "360px" }}
    >
      <h3 style={{ "margin-top": "0" }}>Ganti kata sandi</h3>
      <div class="field">
        <label for="change-pw-current">
          Kata sandi saat ini
          <RequiredMark />
        </label>
        <input
          id="change-pw-current"
          type="password"
          autocomplete="current-password"
          value={current()}
          required
          aria-invalid={fieldErrors()["change-pw-current"] ? "true" : undefined}
          aria-describedby={describedBy(
            "change-pw-current",
            fieldErrors()["change-pw-current"] || undefined,
          )}
          onInput={(e) => {
            setCurrent(e.currentTarget.value);
            if (fieldErrors()["change-pw-current"])
              setFieldErrors({ ...fieldErrors(), "change-pw-current": "" });
          }}
        />
        <FieldError
          id="change-pw-current"
          error={fieldErrors()["change-pw-current"] || undefined}
        />
      </div>
      <div class="field">
        <label for="change-pw-next">
          Kata sandi baru (minimal 8 karakter)
          <RequiredMark />
        </label>
        <input
          id="change-pw-next"
          type="password"
          autocomplete="new-password"
          value={next()}
          required
          aria-invalid={fieldErrors()["change-pw-next"] ? "true" : undefined}
          aria-describedby={describedBy(
            "change-pw-next",
            fieldErrors()["change-pw-next"] || undefined,
          )}
          onInput={(e) => {
            setNext(e.currentTarget.value);
            if (fieldErrors()["change-pw-next"])
              setFieldErrors({ ...fieldErrors(), "change-pw-next": "" });
          }}
        />
        <FieldError
          id="change-pw-next"
          error={fieldErrors()["change-pw-next"] || undefined}
        />
      </div>
      <div class="field">
        <label for="change-pw-confirm">
          Ulangi kata sandi baru
          <RequiredMark />
        </label>
        <input
          id="change-pw-confirm"
          type="password"
          autocomplete="new-password"
          value={confirm()}
          required
          aria-invalid={fieldErrors()["change-pw-confirm"] ? "true" : undefined}
          aria-describedby={describedBy(
            "change-pw-confirm",
            fieldErrors()["change-pw-confirm"] || undefined,
          )}
          onInput={(e) => {
            setConfirm(e.currentTarget.value);
            if (fieldErrors()["change-pw-confirm"])
              setFieldErrors({ ...fieldErrors(), "change-pw-confirm": "" });
          }}
        />
        <FieldError
          id="change-pw-confirm"
          error={fieldErrors()["change-pw-confirm"] || undefined}
        />
      </div>
      <Show when={error()}>
        <div class="alert alert-err" role="alert">
          <span>{error()}</span>
        </div>
      </Show>
      <Show when={done()}>
        <div class="alert alert-ok" role="status">
          <span>Kata sandi berhasil diganti. Sesi lain sudah dikeluarkan.</span>
        </div>
      </Show>
      <button type="submit" class="btn btn-outline" disabled={busy()}>
        {busy() ? "Memproses…" : "Ganti kata sandi"}
      </button>
    </form>
  );
}
