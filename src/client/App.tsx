import {
  createEffect,
  createSignal,
  ErrorBoundary,
  lazy,
  onCleanup,
  onMount,
  Show,
  Suspense,
} from "solid-js";
import { api, typed } from "@client/api";
import type { PublicUser } from "@shared/types";
import {
  clearCachedUser,
  isCachedSessionUsable,
  readCachedUser,
  saveCachedUser,
} from "@client/lib/offline/session";
import { clearAllSnapshots } from "@client/lib/offline/snapshot";
const BidanView = lazy(() => import("@client/features/bidan/shell/BidanView"));
const KaderView = lazy(() => import("@client/features/kader/today/KaderView"));
import LandingView from "@client/features/landing/LandingView";
import LoadingOverlay from "@client/components/LoadingOverlay";
import ErrorPage from "@client/components/ErrorPage";
import EarlyAccessModal from "@client/components/EarlyAccessModal";
import MaintenancePage from "@client/components/MaintenancePage";
import CreditPage from "@client/components/CreditPage";
import ChangePasswordForm from "@client/components/ChangePasswordForm";
import AgentMode from "@client/components/AgentMode";
import LoginView from "@client/features/auth/LoginView";
import DemoLoginView from "@client/features/auth/DemoLoginView";
import {
  EARLY_ACCESS_KEY,
  earlyAccessSeen,
  titleForAppPage,
  titleForAuthScreen,
} from "@client/lib/documentTitle";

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
  // Tiga layar belum-login: beranda → login production → login demo.
  const [authScreen, setAuthScreen] = createSignal<
    "landing" | "login" | "demo"
  >("landing");
  const [earlyAccessOpen, setEarlyAccessOpen] = createSignal(false);
  const [user, setUser] = createSignal<PublicUser | null>(null);
  const [checking, setChecking] = createSignal(true);
  const [bootError, setBootError] = createSignal<string | null>(null);

  // Judul tab mengikuti layar; halaman dalam aplikasi menimpanya dengan
  // judul halaman + nama posyandu (BidanView/KaderView).
  createEffect(() => {
    const u = user();
    document.title = u
      ? titleForAppPage({
          pageTitle: u.role === "BIDAN" ? "Dashboard Bidan" : "Dashboard Kader",
          isDemo: u.is_demo,
        })
      : titleForAuthScreen(authScreen());
  });

  function goToScreen(screen: "landing" | "login" | "demo") {
    setAuthScreen(screen);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /** Coba Dulu = demo sungguhan; modal Early Access hanya sekali. */
  function tryDemo() {
    if (earlyAccessSeen((k) => localStorage.getItem(k))) {
      goToScreen("demo");
    } else {
      setEarlyAccessOpen(true);
    }
  }

  function rememberEarlyAccess() {
    try {
      localStorage.setItem(EARLY_ACCESS_KEY, "1");
    } catch {
      // penyimpanan tidak tersedia — modal bisa muncul lagi, alur tetap jalan
    }
  }

  /** Satu pintu masuk sesi: simpan identitas & buang snapshot pemakai lain. */
  function adoptUser(next: PublicUser) {
    const cached = readCachedUser();
    if (cached && cached.user.id !== next.id) clearAllSnapshots();
    saveCachedUser(next);
    setUser(next);
  }

  async function logout() {
    try {
      await typed<{ ok: boolean }>(api.api.auth.logout.post());
    } catch {
      // Invariant: sesi server bisa sudah tidak valid — logout lokal tetap sah dan tidak dibatalkan kegagalan jaringan.
    }
    // Data anak di perangkat tidak boleh terbaca sesudah keluar. Antrean
    // mutasi sengaja tidak dihapus: hasil kunjungan yang belum terkirim
    // masih milik kader yang sama saat ia masuk lagi di perangkat ini.
    clearCachedUser();
    clearAllSnapshots();
    setUser(null);
    setAuthScreen("landing");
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
        cached.user.role === "KADER" &&
        !cached.user.is_demo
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
          show={checking()}
          // Saat boot langsung tampilkan maskot — tanpa jeda layar kosong
          // sesudah fallback statis index.html dilepas.
          delayMs={0}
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
                  when={authScreen() === "login"}
                  fallback={
                    <Show
                      when={authScreen() === "demo"}
                      fallback={
                        <>
                          <LandingView onTryDemo={tryDemo} />
                          <EarlyAccessModal
                            open={earlyAccessOpen()}
                            onClose={() => setEarlyAccessOpen(false)}
                            onContinue={() => {
                              rememberEarlyAccess();
                              setEarlyAccessOpen(false);
                              goToScreen("demo");
                            }}
                            onLogin={() => {
                              rememberEarlyAccess();
                              setEarlyAccessOpen(false);
                              goToScreen("login");
                            }}
                          />
                        </>
                      }
                    >
                      <DemoLoginView
                        onLogin={adoptUser}
                        onBackHome={() => setAuthScreen("landing")}
                      />
                    </Show>
                  }
                >
                  <LoginView
                    onLogin={adoptUser}
                    onShowDemo={() => setAuthScreen("demo")}
                    onBackHome={() => setAuthScreen("landing")}
                  />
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
                  {/* Akun seed production wajib mengganti sandi awal:
                      server menolak semua endpoint lain untuk akun ini. */}
                  <Show
                    when={u().must_change_password}
                    fallback={
                      <>
                        <Suspense fallback={<LoadingOverlay show={true} />}>
                          {u().role === "BIDAN" ? (
                            <BidanView user={u()} onLogout={logout} />
                          ) : (
                            <KaderView user={u()} onLogout={logout} />
                          )}
                        </Suspense>
                        {/* Mode Agen (dashboard agen kosong) — tombol circle
                            pojok kanan bawah, untuk kedua peran. */}
                        <AgentMode
                          userName={u().display_name}
                          role={u().role}
                        />
                      </>
                    }
                  >
                    <main class="login-wrap">
                      <section class="login-box">
                        <h1>Ganti kata sandi dulu</h1>
                        <p class="login-sub">
                          Akun ini memakai kata sandi awal dari server. Ganti
                          dulu sebelum melanjutkan — sesudah diganti, halaman
                          ini terbuka otomatis.
                        </p>
                        <ChangePasswordForm
                          onSuccess={() => void revalidateSession()}
                        />
                        <button
                          type="button"
                          class="login-back-link"
                          onClick={() => void logout()}
                        >
                          Keluar
                        </button>
                      </section>
                    </main>
                  </Show>
                </ErrorBoundary>
              )}
            </Show>
          </Show>
        </Show>
      </Show>
    </div>
  );
}
