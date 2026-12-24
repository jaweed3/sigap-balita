import { createSignal, For, onMount, Show } from "solid-js";
import { bidanApi, type ManagedUser } from "@client/api";
import type { ActFn } from "@client/features/bidan/shared/types";
import { SettingsSectionHead } from "@client/features/bidan/settings/settingsShared";
import FieldError, { RequiredMark } from "@client/components/FieldError";
import {
  describedBy,
  focusFirstError,
  requiredErrors,
  type FieldErrors,
} from "@client/lib/formValidation";

/**
 * Kelola kader posyandu ini (sesi production saja — seksi ini tidak
 * dirender untuk sesi demo). Bidan hanya bisa menambah kader; bidan
 * kedua tidak dibuat dari sini. Kata sandi sementara yang dibuatkan
 * server hanya tampil sekali dan kader wajib menggantinya saat login.
 */
export default function UsersSettingsSection(props: {
  act: ActFn;
  busy: boolean;
}) {
  const [users, setUsers] = createSignal<ManagedUser[] | null>(null);
  const [loadError, setLoadError] = createSignal("");
  const [nama, setNama] = createSignal("");
  const [username, setUsername] = createSignal("");
  const [email, setEmail] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [rtRw, setRtRw] = createSignal("");
  const [dasawisma, setDasawisma] = createSignal("");
  const [fieldErrors, setFieldErrors] = createSignal<FieldErrors>({});
  const [tempNotice, setTempNotice] = createSignal<{
    label: string;
    password: string;
  } | null>(null);

  async function load() {
    try {
      const res = await bidanApi.users();
      setUsers(res.users);
      setLoadError("");
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Gagal memuat daftar pengguna.",
      );
    }
  }

  onMount(() => void load());

  function create(e: Event) {
    e.preventDefault();
    const errs = requiredErrors([
      { id: "new-kader-name", label: "Nama kader", value: nama() },
      { id: "new-kader-username", label: "Username", value: username() },
    ]);
    if (!errs["new-kader-email"] && email().trim() && !email().includes("@"))
      errs["new-kader-email"] = "Email tidak valid.";
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      focusFirstError(errs, [
        "new-kader-name",
        "new-kader-username",
        "new-kader-email",
      ]);
      return;
    }
    void props.act(async () => {
      const res = await bidanApi.createKader({
        display_name: nama().trim(),
        username: username().trim(),
        email: email().trim() || null,
        password: password().trim() || null,
        rt_rw: rtRw().trim() || null,
        dasawisma: dasawisma().trim() || null,
      });
      if (res.temp_password) {
        setTempNotice({
          label: res.user.display_name,
          password: res.temp_password,
        });
      }
      setNama("");
      setUsername("");
      setEmail("");
      setPassword("");
      setRtRw("");
      setDasawisma("");
      await load();
      return res;
    }, "Kader ditambahkan. Kader wajib mengganti kata sandi sementara saat login pertama.");
  }

  function toggleActive(u: ManagedUser) {
    void props.act(
      async () => {
        const res = await bidanApi.setKaderActive(u.id, !u.is_active);
        await load();
        return res;
      },
      u.is_active
        ? `${u.display_name} dinonaktifkan.`
        : `${u.display_name} diaktifkan kembali.`,
    );
  }

  function resetPassword(u: ManagedUser) {
    void props.act(async () => {
      const res = await bidanApi.resetKaderPassword(u.id);
      if (res.temp_password) {
        setTempNotice({ label: u.display_name, password: res.temp_password });
      }
      await load();
      return res;
    }, `Kata sandi sementara ${u.display_name} dibuat — sampaikan sekarang, kader wajib menggantinya saat login.`);
  }

  function copyTemp() {
    const n = tempNotice();
    if (!n) return;
    void navigator.clipboard?.writeText(n.password).catch(() => {});
  }

  return (
    <>
      <SettingsSectionHead
        id="settings-users"
        title="Kader & Akun"
        desc="Tambah kader posyandu ini dan kelola kata sandinya. Akun bidan hanya satu — bidan baru berarti install baru."
      />
      <div class="panel">
        <Show when={tempNotice()}>
          {(n) => (
            <div class="alert alert-ok" role="status">
              <span>
                Kata sandi sementara <strong>{n().label}</strong>:{" "}
                <code>{n().password}</code> — hanya tampil sekali ini, sampaikan
                ke kader sekarang.
              </span>
              <button
                type="button"
                class="btn btn-sm btn-outline"
                onClick={copyTemp}
              >
                Salin
              </button>
            </div>
          )}
        </Show>

        <form onSubmit={create} noValidate>
          <div class="field">
            <label for="new-kader-name">
              Nama kader
              <RequiredMark />
            </label>
            <input
              id="new-kader-name"
              type="text"
              required
              value={nama()}
              aria-invalid={
                fieldErrors()["new-kader-name"] ? "true" : undefined
              }
              aria-describedby={describedBy(
                "new-kader-name",
                fieldErrors()["new-kader-name"] || undefined,
              )}
              onInput={(e) => {
                setNama(e.currentTarget.value);
                if (fieldErrors()["new-kader-name"])
                  setFieldErrors({ ...fieldErrors(), "new-kader-name": "" });
              }}
            />
            <FieldError
              id="new-kader-name"
              error={fieldErrors()["new-kader-name"] || undefined}
            />
          </div>
          <div class="field">
            <label for="new-kader-username">
              Username
              <RequiredMark />
            </label>
            <input
              id="new-kader-username"
              type="text"
              required
              placeholder="mis. sari"
              value={username()}
              aria-invalid={
                fieldErrors()["new-kader-username"] ? "true" : undefined
              }
              aria-describedby={describedBy(
                "new-kader-username",
                fieldErrors()["new-kader-username"] || undefined,
              )}
              onInput={(e) => {
                setUsername(e.currentTarget.value);
                if (fieldErrors()["new-kader-username"])
                  setFieldErrors({
                    ...fieldErrors(),
                    "new-kader-username": "",
                  });
              }}
            />
            <FieldError
              id="new-kader-username"
              error={fieldErrors()["new-kader-username"] || undefined}
            />
          </div>
          <div class="field">
            <label for="new-kader-email">Email (opsional)</label>
            <input
              id="new-kader-email"
              type="email"
              placeholder="sari@posyandu.id"
              value={email()}
              aria-invalid={
                fieldErrors()["new-kader-email"] ? "true" : undefined
              }
              aria-describedby={describedBy(
                "new-kader-email",
                fieldErrors()["new-kader-email"] || undefined,
              )}
              onInput={(e) => {
                setEmail(e.currentTarget.value);
                if (fieldErrors()["new-kader-email"])
                  setFieldErrors({ ...fieldErrors(), "new-kader-email": "" });
              }}
            />
            <FieldError
              id="new-kader-email"
              error={fieldErrors()["new-kader-email"] || undefined}
            />
          </div>
          <div class="field">
            <label for="new-kader-password">
              Kata sandi sementara (opsional)
            </label>
            <input
              id="new-kader-password"
              type="text"
              placeholder="Kosongkan untuk dibuatkan otomatis"
              value={password()}
              onInput={(e) => setPassword(e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="new-kader-rt">RT/RW tugas (opsional)</label>
            <input
              id="new-kader-rt"
              type="text"
              placeholder="RT 01/RW 05"
              value={rtRw()}
              onInput={(e) => setRtRw(e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="new-kader-dasa">Dasawisma (opsional)</label>
            <input
              id="new-kader-dasa"
              type="text"
              value={dasawisma()}
              onInput={(e) => setDasawisma(e.currentTarget.value)}
            />
          </div>
          <button type="submit" class="btn btn-sm" disabled={props.busy}>
            Tambah kader
          </button>
        </form>

        <div style={{ "margin-top": "18px" }}>
          <Show
            when={users()}
            fallback={
              <p class="small muted" style={{ margin: 0 }}>
                {loadError() || "Memuat daftar pengguna…"}
              </p>
            }
          >
            <For each={users() ?? []}>
              {(u) => (
                <div
                  style={{
                    display: "flex",
                    "align-items": "center",
                    gap: "10px",
                    "flex-wrap": "wrap",
                    "border-top": "1px solid var(--line)",
                    padding: "10px 0",
                  }}
                >
                  <strong>{u.display_name}</strong>
                  <span class="chip chip-grey">
                    {u.role === "BIDAN" ? "Bidan" : "Kader"}
                  </span>
                  <span
                    class={u.is_active ? "chip chip-green" : "chip chip-red"}
                  >
                    {u.is_active ? "Aktif" : "Nonaktif"}
                  </span>
                  <span class="small muted">
                    @{u.username}
                    {u.email ? ` · ${u.email}` : ""}
                    {u.rt_rw ? ` · ${u.rt_rw}` : ""}
                    {u.must_change_password ? " · wajib ganti sandi" : ""}
                  </span>
                  <Show when={u.role === "KADER"}>
                    <span
                      style={{
                        "margin-left": "auto",
                        display: "flex",
                        gap: "8px",
                      }}
                    >
                      <button
                        type="button"
                        class="btn btn-sm btn-outline"
                        disabled={props.busy}
                        onClick={() => resetPassword(u)}
                      >
                        Reset kata sandi
                      </button>
                      <button
                        type="button"
                        class="btn btn-sm btn-outline"
                        disabled={props.busy}
                        onClick={() => toggleActive(u)}
                      >
                        {u.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </span>
                  </Show>
                </div>
              )}
            </For>
          </Show>
        </div>
      </div>
    </>
  );
}
