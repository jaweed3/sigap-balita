import { createSignal, onMount, Show } from "solid-js";
import { api, unwrap } from "./api";
import type { PublicUser } from "../shared/types";
import BidanView from "./views/BidanView";
import KaderView from "./views/KaderView";
import mascotHello from "./assets/mascot-hello.png";
import mascotAngry from "./assets/mascot-angry.png";

export default function App() {
  const [user, setUser] = createSignal<PublicUser | null>(null);
  const [checking, setChecking] = createSignal(true);
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  async function login(u = username(), p = password()) {
    setBusy(true);
    setError("");
    try {
      const data = await unwrap(api.api.auth.login.post({ username: u, password: p }) as any);
      setUser(data.user as PublicUser);
    } catch (e: any) {
      setError(e?.message ?? "Username atau kata sandi salah.");
    } finally {
      setBusy(false);
    }
  }

  async function quickLogin(u: string) {
    setUsername(u);
    setPassword("demo1234");
    await login(u, "demo1234");
  }

  async function logout() {
    try {
      await unwrap(api.api.auth.logout.post() as any);
    } catch {
      /* abaikan */
    }
    setUser(null);
  }

  onMount(async () => {
    try {
      const data = await unwrap(api.api.auth.me.get() as any);
      setUser(data.user as PublicUser);
    } catch (e) {
      console.error("onMount error:", e);
    } finally {
      setChecking(false);
    }
  });

  return (
    <div>
      <Show when={!checking()} fallback={<div class="main-area muted">Memuat…</div>}>
        <Show
          when={user()}
          fallback={
            <main class="login-wrap">
              <section class="login-box">
                <div class="login-mascot-wrap">
                  <img src={mascotHello} alt="Maskot Melati SigapBalita melambai" class="mascot-img" width="112" height="112" />
                </div>
                <h1>SigapBalita</h1>
                <p class="login-sub">Posyandu Melati · Kunjungan Rumah</p>

                <div class="field">
                  <label for="login-user">Username</label>
                  <input
                    id="login-user"
                    type="text"
                    placeholder="bidan / kader1 / kader2"
                    value={username()}
                    onInput={(e) => setUsername(e.currentTarget.value)}
                  />
                </div>

                <div class="field">
                  <label for="login-pass">Kata sandi</label>
                  <input
                    id="login-pass"
                    type="password"
                    placeholder="demo1234"
                    value={password()}
                    onInput={(e) => setPassword(e.currentTarget.value)}
                    onKeyDown={(e) => e.key === "Enter" && login()}
                  />
                </div>

                <Show when={error()}>
                  <div class="alert alert-err">
                    <img src={mascotAngry} alt="" class="alert-mascot" width="38" height="38" />
                    <span>{error()}</span>
                  </div>
                </Show>

                <button class="btn btn-lg" disabled={busy()} onClick={() => login()}>
                  {busy() ? "Memproses…" : "Masuk"}
                </button>

                <div class="demo-divider">masuk cepat demo</div>

                <div class="demo-row">
                  <button class="demo-chip" disabled={busy()} onClick={() => quickLogin("bidan")}>
                    Bidan
                  </button>
                  <button class="demo-chip" disabled={busy()} onClick={() => quickLogin("kader1")}>
                    Kader Sari
                  </button>
                  <button class="demo-chip" disabled={busy()} onClick={() => quickLogin("kader2")}>
                    Kader Budi
                  </button>
                </div>
              </section>
            </main>
          }
        >
          {(u) =>
            u().role === "BIDAN" ? (
              <BidanView user={u()} onLogout={logout} />
            ) : (
              <KaderView user={u()} onLogout={logout} />
            )
          }
        </Show>
      </Show>
    </div>
  );
}
