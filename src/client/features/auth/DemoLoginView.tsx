import { createSignal, For, onMount, Show } from "solid-js";
import type { PublicUser } from "@shared/types";
import {
  demoAccountDesc,
  demoAccountInitial,
  demoAccountLabel,
  type DemoAccount,
} from "@client/lib/demoAccounts";
import { IconChevron } from "@client/components/Icons";
import LoginCardFrame from "@client/features/auth/LoginCardFrame";
import mascotAsking from "@client/assets/mascot-asking.webp";
import mascotAngry from "@client/assets/mascot-angry.webp";

/**
 * Login Demo (pintu kedua, khusus demo): pilih peran Bidan/Kader, tanpa
 * kata sandi. Daftar akun dimuat dari server (GET /api/auth/demo-accounts)
 * dan sesi diterbitkan server (POST /api/auth/demo-login) — tidak ada
 * username/kata sandi demo yang tertanam di client.
 */
export default function DemoLoginView(props: {
  onLogin: (user: PublicUser) => void;
  onBackHome: () => void;
}) {
  const [accounts, setAccounts] = createSignal<DemoAccount[] | null>(null);
  const [loadError, setLoadError] = createSignal("");
  const [error, setError] = createSignal("");
  const [busyUsername, setBusyUsername] = createSignal<string | null>(null);

  onMount(async () => {
    try {
      const res = await fetch("/api/auth/demo-accounts", {
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error("Mode demo tidak tersedia.");
      const data = (await res.json()) as { accounts: DemoAccount[] };
      setAccounts(data.accounts);
    } catch {
      setLoadError("Mode demo tidak tersedia saat ini.");
      setAccounts([]);
    }
  });

  async function pick(a: DemoAccount) {
    setBusyUsername(a.username);
    setError("");
    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: a.username }),
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          data &&
          typeof data === "object" &&
          "error" in data &&
          typeof (data as { error: unknown }).error === "string"
            ? (data as { error: string }).error
            : "Gagal masuk demo. Coba lagi.";
        setError(message);
        return;
      }
      props.onLogin((data as { user: PublicUser }).user);
    } catch {
      setError("Tidak dapat terhubung ke server. Coba lagi.");
    } finally {
      setBusyUsername(null);
    }
  }

  return (
    <LoginCardFrame mascotSrc={mascotAsking} ariaLabel="Masuk demo">
      <div class="login-center">
        <span class="demo-badge">DATA CONTOH</span>
        <h1 class="demo-login-title">Pilih peran demo</h1>
        <p class="demo-login-desc">
          Masuk sebagai akun contoh berikut. Seluruh data bersifat sintetis dan
          bisa di-reset.
        </p>
      </div>

      <Show when={error()}>
        <div
          class="alert alert-err"
          role="alert"
          style={{ "margin-top": "16px" }}
        >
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

      <div class="demo-role-list">
        <Show
          when={accounts()}
          fallback={<p class="login-center muted">Memuat akun demo…</p>}
        >
          <Show
            when={(accounts() ?? []).length > 0}
            fallback={
              <p class="login-center muted">
                {loadError() || "Belum ada akun demo."}
              </p>
            }
          >
            <For each={accounts() ?? []}>
              {(a) => (
                <button
                  type="button"
                  class="demo-role-btn"
                  disabled={busyUsername() !== null}
                  onClick={() => pick(a)}
                >
                  <span
                    class={
                      a.role === "KADER"
                        ? "demo-role-avatar demo-role-avatar--kader"
                        : "demo-role-avatar"
                    }
                    aria-hidden="true"
                  >
                    {demoAccountInitial(a)}
                  </span>
                  <span class="demo-role-text">
                    <span class="demo-role-name">
                      {busyUsername() === a.username
                        ? "Memproses…"
                        : demoAccountLabel(a)}
                    </span>
                    <span class="demo-role-desc">{demoAccountDesc(a)}</span>
                  </span>
                  <span class="demo-role-chevron" aria-hidden="true">
                    <IconChevron right />
                  </span>
                </button>
              )}
            </For>
          </Show>
        </Show>
      </div>

      <p class="demo-login-note">
        Tidak ada kata sandi — sesi demo terpisah dari data asli.
      </p>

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
