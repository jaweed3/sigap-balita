import { createSignal, Show } from "solid-js";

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

  async function submit(e: Event) {
    e.preventDefault();
    setError("");
    setDone(false);
    if (next() !== confirm()) {
      setError("Konfirmasi kata sandi baru tidak sama.");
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
      onSubmit={submit}
      style={{ "margin-top": "20px", "max-width": "360px" }}
    >
      <h3 style={{ "margin-top": "0" }}>Ganti kata sandi</h3>
      <div class="field">
        <label for="change-pw-current">Kata sandi saat ini</label>
        <input
          id="change-pw-current"
          type="password"
          autocomplete="current-password"
          value={current()}
          onInput={(e) => setCurrent(e.currentTarget.value)}
        />
      </div>
      <div class="field">
        <label for="change-pw-next">Kata sandi baru (minimal 8 karakter)</label>
        <input
          id="change-pw-next"
          type="password"
          autocomplete="new-password"
          value={next()}
          onInput={(e) => setNext(e.currentTarget.value)}
        />
      </div>
      <div class="field">
        <label for="change-pw-confirm">Ulangi kata sandi baru</label>
        <input
          id="change-pw-confirm"
          type="password"
          autocomplete="new-password"
          value={confirm()}
          onInput={(e) => setConfirm(e.currentTarget.value)}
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
