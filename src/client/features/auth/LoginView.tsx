import { createSignal, onMount, Show } from "solid-js";
import { api, typed } from "@client/api";
import type { PublicUser } from "@shared/types";
import { IconEye, IconEyeOff } from "@client/components/Icons";
import LoginCardFrame from "@client/features/auth/LoginCardFrame";
import mascotHello from "@client/assets/mascot-hello.webp";
import mascotAngry from "@client/assets/mascot-angry.webp";

/**
 * Login production: email/username + kata sandi. Di bawah tombol Masuk
 * ada SATU button kecil "Demo" menuju Login Demo (pemilih peran) — hanya
 * bila server menghidupkan mode demo (GET /api/auth/config). Tidak ada
 * kredensial apa pun yang tertanam di client.
 */
export default function LoginView(props: {
  onLogin: (user: PublicUser) => void;
  onShowDemo: () => void;
  onBackHome: () => void;
}) {
  const [identifier, setIdentifier] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [showPassword, setShowPassword] = createSignal(false);
  const [remember, setRemember] = createSignal(false);
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [demoEnabled, setDemoEnabled] = createSignal(false);

  onMount(async () => {
    try {
      const res = await fetch("/api/auth/config", {
        credentials: "same-origin",
      });
      if (res.ok) {
        const data = (await res.json()) as { demo_enabled: boolean };
        setDemoEnabled(data.demo_enabled === true);
      }
    } catch {
      // Gagal cek config: tombol Demo disembunyikan, login asli tetap jalan.
    }
  });

  async function submit(e: Event) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await typed<{ user: PublicUser }>(
        api.api.auth.login.post({
          username: identifier(),
          password: password(),
          remember: remember(),
        }),
      );
      props.onLogin(data.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Email/username atau kata sandi salah.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <LoginCardFrame mascotSrc={mascotHello} tall ariaLabel="Masuk akun asli">
      <div class="login-card-head">
        <h1 class="login-brand">SigapBalita</h1>
        <p class="login-brand-sub">Posyandu · Kunjungan rumah</p>
      </div>

      <h2 class="login-title">Masuk akun Anda</h2>
      <p class="login-title-desc">Untuk bidan &amp; kader posyandu.</p>

      <form onSubmit={submit}>
        <div class="field">
          <label for="login-user">Email</label>
          <input
            id="login-user"
            type="text"
            inputmode="email"
            autocomplete="username"
            placeholder="bidan@posyandu.id"
            value={identifier()}
            onInput={(e) => setIdentifier(e.currentTarget.value)}
          />
          <div class="login-field-hint">atau pakai username posyandu Anda</div>
        </div>

        <div class="field">
          <label for="login-pass">Kata sandi</label>
          <div class="password-wrap">
            <input
              id="login-pass"
              type={showPassword() ? "text" : "password"}
              autocomplete="current-password"
              placeholder="Kata sandi Anda"
              value={password()}
              onInput={(e) => setPassword(e.currentTarget.value)}
            />
            <button
              type="button"
              class="password-eye-btn"
              aria-label={
                showPassword() ? "Sembunyikan kata sandi" : "Lihat kata sandi"
              }
              aria-pressed={showPassword()}
              onClick={() => setShowPassword((v) => !v)}
            >
              <Show when={showPassword()} fallback={<IconEye size={20} />}>
                <IconEyeOff size={20} />
              </Show>
            </button>
          </div>
        </div>

        <Show when={error()}>
          <div class="alert alert-err" role="alert">
            <img
              src={mascotAngry}
              alt=""
              class="alert-mascot"
              width="38"
              height="38"
            />
            <span>{error()}</span>
          </div>
        </Show>

        <div class="login-row">
          <label class="login-remember">
            <input
              type="checkbox"
              checked={remember()}
              onChange={(e) => setRemember(e.currentTarget.checked)}
            />
            Ingat saya
          </label>
          <span class="login-forgot-hint">Lupa kata sandi? Hubungi bidan.</span>
        </div>

        <button type="submit" class="btn btn-lg" disabled={busy()}>
          {busy() ? "Memproses…" : "Masuk"}
        </button>
      </form>

      <Show when={demoEnabled()}>
        <div class="login-demo-row">
          <button
            type="button"
            class="login-demo-btn"
            onClick={() => props.onShowDemo()}
          >
            Demo
          </button>
        </div>
      </Show>

      <div class="login-center">
        <button
          type="button"
          class="login-back-link"
          onClick={() => props.onBackHome()}
        >
          ← Kembali ke Beranda
        </button>
      </div>
    </LoginCardFrame>
  );
}
