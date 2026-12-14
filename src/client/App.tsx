import {
  createSignal,
  ErrorBoundary,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { api, unwrap } from "./api";
import type { PublicUser } from "../shared/types";
import {
  clearCachedUser,
  isCachedSessionUsable,
  readCachedUser,
  saveCachedUser,
} from "./lib/offline/session";
import { clearAllSnapshots } from "./lib/offline/snapshot";
import BidanView from "./views/BidanView";
import KaderView from "./views/KaderView";
import LandingView from "./views/LandingView";
import LoadingOverlay from "./components/LoadingOverlay";
import ErrorPage from "./components/ErrorPage";
import EarlyAccessModal from "./components/EarlyAccessModal";
import MaintenancePage from "./components/MaintenancePage";
import CreditPage from "./components/CreditPage";
import AgentMode from "./components/AgentMode";
import mascotHello from "./assets/mascot-hello.webp";
import mascotAngry from "./assets/mascot-angry.webp";

export default function App() {
  const initialMaintenance =
    import.meta.env.VITE_MAINTENANCE === "true" ||
    new URLSearchParams(window.location.search).get("maintenance") === "1";

  // Halaman publik tanpa login (seperti maintenance): diputuskan dari
  // pathname sebelum pemeriksaan sesi, server sudah fallback SPA ke /.
  const initialCredit =
    window.location.pathname.replace(/\/+$/, "") === "/kredit";
  if (initialCredit) return <CreditPage />;

  const [maintenanceMode, setMaintenanceMode] =
    createSignal(initialMaintenance);
  const [showLogin, setShowLogin] = createSignal(false);
  const [earlyAccessOpen, setEarlyAccessOpen] = createSignal(false);
  const [user, setUser] = createSignal<PublicUser | null>(null);
  const [checking, setChecking] = createSignal(true);
  const [bootError, setBootError] = createSignal<string | null>(null);
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  /** Satu pintu masuk sesi: simpan identitas & buang snapshot pemakai lain. */
  function adoptUser(next: PublicUser) {
    const cached = readCachedUser();
    if (cached && cached.user.id !== next.id) clearAllSnapshots();
    saveCachedUser(next);
    setUser(next);
  }

  async function login(u = username(), p = password()) {
    setBusy(true);
    setError("");
    try {
      const data = await unwrap(
        api.api.auth.login.post({ username: u, password: p }) as any,
      );
      adoptUser(data.user as PublicUser);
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
      // Invariant: sesi server bisa sudah tidak valid — logout lokal tetap sah dan tidak dibatalkan kegagalan jaringan.
    }
    // Data anak di perangkat tidak boleh terbaca sesudah keluar. Antrean
    // mutasi sengaja tidak dihapus: hasil kunjungan yang belum terkirim
    // masih milik kader yang sama saat ia masuk lagi di perangkat ini.
    clearCachedUser();
    clearAllSnapshots();
    setUser(null);
    setShowLogin(false);
  }

  async function revalidateSession() {
    try {
      const res = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (res.status === 401) {
        clearCachedUser();
        clearAllSnapshots();
        setUser(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { user: PublicUser };
        adoptUser(data.user);
      }
    } catch {
      // Masih luring — cache tetap dipakai sampai jaringan kembali.
    }
  }

  onMount(async () => {
    window.addEventListener("online", revalidateSession);
    // 401 = belum login (jalur landing yang normal). Kegagalan jaringan /
    // 5xx saat memeriksa sesi BUKAN keadaan belum-login — tampilkan
    // ErrorPage penuh dengan retry, jangan diam-diam ke landing lalu
    // gagal lagi di form login. Pengecualian: kader yang pernah login di
    // perangkat ini boleh masuk mode luring dengan snapshot terakhir.
    const cached = readCachedUser();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch("/api/auth/me", {
        credentials: "same-origin",
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { user: PublicUser };
        adoptUser(data.user);
      } else if (res.status === 401) {
        clearCachedUser();
        clearAllSnapshots();
      } else {
        setBootError(
          `Server membalas ${res.status} saat memeriksa sesi. Coba muat ulang sebentar lagi.`,
        );
      }
    } catch (e) {
      if (
        cached &&
        isCachedSessionUsable(cached) &&
        cached.user.role === "KADER"
      ) {
        setUser(cached.user);
      } else {
        setBootError(
          e instanceof Error ? e.message : "Tidak dapat terhubung ke server.",
        );
      }
    } finally {
      clearTimeout(timeout);
      setChecking(false);
    }
  });

  onCleanup(() => window.removeEventListener("online", revalidateSession));

  return (
    <div>
      <Show
        when={!maintenanceMode()}
        fallback={
          <MaintenancePage
            onBackHome={() => {
              setMaintenanceMode(false);
              if (window.location.search.includes("maintenance=1")) {
                const url = new URL(window.location.href);
                url.searchParams.delete("maintenance");
                window.history.replaceState({}, "", url.toString());
              }
            }}
          />
        }
      >
        <LoadingOverlay
          show={checking() || busy()}
          // Saat boot langsung tampilkan maskot — tanpa jeda layar kosong
          // sesudah fallback statis index.html dilepas. Aksi biasa tetap 250ms.
          delayMs={checking() ? 0 : undefined}
          message={
            busy() && !checking() ? "Sebentar ya, lagi masuk…" : undefined
          }
        />
        <Show
          when={!checking()}
          fallback={<div class="main-area" aria-hidden="true" />}
        >
          <Show
            when={!bootError()}
            fallback={
              <ErrorPage
                detail={bootError() ?? undefined}
                retryLabel="Muat Ulang"
              />
            }
          >
            <Show
              when={user()}
              fallback={
                <Show
                  when={showLogin()}
                  fallback={
                    <>
                      <LandingView onTryDemo={() => setEarlyAccessOpen(true)} />
                      <EarlyAccessModal
                        open={earlyAccessOpen()}
                        onClose={() => setEarlyAccessOpen(false)}
                        onContinue={() => {
                          setEarlyAccessOpen(false);
                          setShowLogin(true);
                          window.scrollTo({ top: 0, behavior: "instant" });
                        }}
                      />
                    </>
                  }
                >
                  <main class="login-wrap">
                    <section class="login-box">
                      <div class="login-mascot-wrap">
                        <img
                          src={mascotHello}
                          alt="Maskot Melati SigapBalita melambai"
                          class="mascot-img"
                          width="112"
                          height="112"
                        />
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

                      <button
                        class="btn btn-lg"
                        disabled={busy()}
                        onClick={() => login()}
                      >
                        {busy() ? "Memproses…" : "Masuk"}
                      </button>

                      <div class="demo-divider">masuk cepat demo</div>

                      <div class="demo-row">
                        <button
                          class="demo-chip"
                          disabled={busy()}
                          onClick={() => quickLogin("bidan")}
                        >
                          Bidan
                        </button>
                        <button
                          class="demo-chip"
                          disabled={busy()}
                          onClick={() => quickLogin("kader1")}
                        >
                          Kader Sari
                        </button>
                        <button
                          class="demo-chip"
                          disabled={busy()}
                          onClick={() => quickLogin("kader2")}
                        >
                          Kader Rina
                        </button>
                      </div>

                      <button
                        type="button"
                        class="login-back-link"
                        onClick={() => setShowLogin(false)}
                      >
                        ← Kembali ke Beranda
                      </button>
                    </section>
                  </main>
                </Show>
              }
            >
              {(u) => (
                <ErrorBoundary
                  fallback={(err) => (
                    /* Tanpa onRetry: tombol tunggal "Muat Ulang" sudah reload penuh. */
                    <ErrorPage
                      detail={err?.message ?? String(err)}
                      retryLabel="Muat Ulang"
                    />
                  )}
                >
                  {u().role === "BIDAN" ? (
                    <BidanView user={u()} onLogout={logout} />
                  ) : (
                    <KaderView user={u()} onLogout={logout} />
                  )}
                  {/* Mode Agen (dashboard agen kosong) — tombol circle
                      pojok kanan bawah, untuk kedua peran. */}
                  <AgentMode userName={u().display_name} role={u().role} />
                </ErrorBoundary>
              )}
            </Show>
          </Show>
        </Show>
      </Show>
    </div>
  );
}
