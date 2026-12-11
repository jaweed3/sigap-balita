import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  For,
  onMount,
  Show,
} from "solid-js";
import { api, unwrap } from "../api";
import ChildDetailModal, {
  type ChildProfileInput,
} from "../components/ChildDetailModal";
import Pagination from "../components/Pagination";
import VaccineChip from "../components/VaccineChip";
import BabyAvatar from "../components/BabyAvatar";
import LoadingOverlay from "../components/LoadingOverlay";
import ErrorPage from "../components/ErrorPage";
import FeedbackPopup, { type Feedback } from "../components/FeedbackPopup";
import {
  ageLabel,
  childDisplayName,
  fmtDateOnly,
  IMMUNIZATION_STATUS_LABEL,
  motherLabel,
} from "../lib/format";
import mascotCharming from "../assets/mascot-charming.webp";
import mascotSad from "../assets/mascot-sad.webp"; // sedih — gagal memuat data vaksin

/**
 * Halaman Vaksinasi — kelola pencatatan vaksin per balita dalam satu tempat:
 * ubah status, catat dosis baru, atur daftar jenis vaksin posyandu, dan
 * buka profil lengkap anak. Data daftar difilter/dipaginasi/dihitung
 * server (GET /api/vaccinations, payload ramping); profil lengkap diambil
 * dari endpoint Data Ibu saat dibuka supaya papan ini tetap ringan.
 */
export default function VaksinView() {
  const [children, setChildren] = createSignal<any[]>([]);
  const [pagination, setPagination] = createSignal<any>(null);
  const [totals, setTotals] = createSignal<any>(null);
  const [loading, setLoading] = createSignal(true);
  const [err, setErr] = createSignal("");
  const [feedback, setFeedback] = createSignal<Feedback | null>(null);
  const [query, setQuery] = createSignal("");
  const [filter, setFilter] = createSignal<"all" | "missed" | "incomplete">(
    "all",
  );
  const [page, setPage] = createSignal(1);
  const [perPage, setPerPage] = createSignal(10);
  const [onlyPending, setOnlyPending] = createSignal(true);
  const [selectedKey, setSelectedKey] = createSignal<string | null>(null);
  const [busyImm, setBusyImm] = createSignal<string | null>(null);
  const [busyProfile, setBusyProfile] = createSignal(false);
  const [profileChild, setProfileChild] = createSignal<any>(null);
  // Katalog antigen posyandu + editornya (issue #2)
  const [catalog, setCatalog] = createSignal<string[]>([]);
  const [catalogCustom, setCatalogCustom] = createSignal(false);
  const [showCatalogEditor, setShowCatalogEditor] = createSignal(false);
  const [catalogDraft, setCatalogDraft] = createSignal<string[]>([]);
  const [newAntigen, setNewAntigen] = createSignal("");
  // Form catat vaksin baru (issue #2)
  const [showAddForm, setShowAddForm] = createSignal(false);
  const [addChildId, setAddChildId] = createSignal("");
  const [addAntigen, setAddAntigen] = createSignal("");
  const [addStatus, setAddStatus] = createSignal<"GIVEN" | "DUE" | "MISSED">(
    "GIVEN",
  );
  const [addDate, setAddDate] = createSignal(
    new Date().toISOString().slice(0, 10),
  );
  const [addDueDate, setAddDueDate] = createSignal("");
  const [addPlace, setAddPlace] = createSignal("");
  const [addingVaccine, setAddingVaccine] = createSignal(false);
  // Editor chip terpilih: tanggal & tempat pemberian
  const [editorDate, setEditorDate] = createSignal("");
  const [editorPlace, setEditorPlace] = createSignal("");

  async function loadCatalog() {
    try {
      const res = await unwrap((api.api as any).antigens.get() as any);
      setCatalog(res.antigens ?? []);
      setCatalogCustom(res.is_custom ?? false);
      if (!addAntigen()) setAddAntigen((res.antigens ?? [])[0] ?? "");
    } catch {
      /* katalog gagal dimuat: form catat vaksin tetap bisa dibuka setelah retry halaman */
    }
  }
  onMount(() => void loadCatalog());

  async function load() {
    setErr("");
    try {
      const res = await unwrap(
        (api.api as any).vaccinations.get({
          query: {
            page: page(),
            perPage: perPage(),
            q: query().trim() || undefined,
            filter: filter(),
          },
        }) as any,
      );
      setChildren(res.children ?? []);
      setPagination(res.pagination ?? null);
      setTotals(res.totals ?? null);
      if (res.pagination && res.pagination.page !== page())
        setPage(res.pagination.page);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memuat data vaksinasi.");
    } finally {
      setLoading(false);
    }
  }

  createEffect(() => {
    page();
    perPage();
    query();
    filter();
    load();
  });

  // Anak terpilih form catat vaksin mengikuti halaman daftar berjalan.
  createEffect(() => {
    const list = children();
    if (list.length > 0 && !list.some((c) => c.id === addChildId())) {
      setAddChildId(list[0].id);
    }
  });

  const selectedImm = createMemo(() => {
    const key = selectedKey();
    if (!key) return null;
    for (const c of children()) {
      const im = (c.immunizations ?? []).find(
        (i: any) => `${c.id}:${i.id}` === key,
      );
      if (im) return { child: c, imm: im };
    }
    return null;
  });

  // Field editor mengikuti chip yang sedang dipilih.
  createEffect(() => {
    const sel = selectedImm();
    setEditorDate(
      sel?.imm.date_given
        ? fmtDateOnly(sel.imm.date_given)
        : new Date().toISOString().slice(0, 10),
    );
    setEditorPlace(sel?.imm.place ?? "");
  });

  /** Tampilan saja: sembunyikan chip GIVEN saat mode "hanya yang belum" aktif. */
  const visibleImms = (c: any) =>
    (c.immunizations ?? []).filter(
      (im: any) => !onlyPending() || im.dose_status !== "GIVEN",
    );

  async function setStatus(
    child: any,
    im: any,
    doseStatus: string,
    dateGiven?: string,
    place?: string,
  ) {
    setBusyImm(im.id);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          .immunizations({ id: im.id })
          .status.post({
            dose_status: doseStatus,
            ...(doseStatus === "GIVEN"
              ? {
                  date_given: dateGiven?.trim() || undefined,
                  place: place?.trim() || undefined,
                }
              : {}),
          }) as any,
      );
      setFeedback({
        kind: "success",
        message: `Vaksin ${im.antigen} untuk ${childDisplayName(child)} diubah menjadi "${IMMUNIZATION_STATUS_LABEL[doseStatus]}".`,
        key: Date.now(),
      });
      await load();
      // Mode "hanya yang belum": chip yang baru jadi GIVEN langsung hilang dari grid.
      if (doseStatus === "GIVEN" && onlyPending()) setSelectedKey(null);
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal mengubah status vaksin.",
        key: Date.now(),
      });
    } finally {
      setBusyImm(null);
    }
  }

  async function submitNewVaccine() {
    const childId = addChildId();
    const antigen = addAntigen();
    if (!childId) {
      setFeedback({
        kind: "error",
        message:
          "Pilih anaknya dulu ya — cari lewat pencarian bila tidak ada di daftar.",
        key: Date.now(),
      });
      return;
    }
    if (!antigen) {
      setFeedback({
        kind: "error",
        message: "Pilih jenis vaksinnya dulu ya.",
        key: Date.now(),
      });
      return;
    }
    setAddingVaccine(true);
    try {
      await unwrap(
        (api.api as any).children({ childId }).immunizations.post({
          antigen,
          dose_status: addStatus(),
          date_given:
            addStatus() === "GIVEN" ? addDate().trim() || undefined : null,
          due_date:
            addStatus() !== "GIVEN" ? addDueDate().trim() || null : null,
          place: addStatus() === "GIVEN" ? addPlace().trim() || null : null,
        }) as any,
      );
      const child = children().find((c) => c.id === childId);
      setFeedback({
        kind: "success",
        message: `Vaksin ${antigen} untuk ${child ? childDisplayName(child) : "anak itu"} tercatat sebagai "${IMMUNIZATION_STATUS_LABEL[addStatus()]}".`,
        key: Date.now(),
      });
      setShowAddForm(false);
      await load();
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal mencatat vaksin baru.",
        key: Date.now(),
      });
    } finally {
      setAddingVaccine(false);
    }
  }

  function toggleCatalogEditor() {
    const next = !showCatalogEditor();
    setShowCatalogEditor(next);
    if (next) setCatalogDraft([...catalog()]);
  }

  function addCatalogDraft() {
    const name = newAntigen().trim().replace(/\s+/g, " ");
    if (name.length < 2) {
      setFeedback({
        kind: "error",
        message: "Nama jenis vaksin minimal 2 karakter.",
        key: Date.now(),
      });
      return;
    }
    if (catalogDraft().some((a) => a.toLowerCase() === name.toLowerCase())) {
      setFeedback({
        kind: "error",
        message: `Jenis vaksin "${name}" sudah ada di daftar.`,
        key: Date.now(),
      });
      return;
    }
    setCatalogDraft([...catalogDraft(), name]);
    setNewAntigen("");
  }

  async function saveCatalog() {
    setBusyProfile(true);
    try {
      const res = await unwrap(
        (api.api as any).antigens.put({ antigens: catalogDraft() }) as any,
      );
      setCatalog(res.antigens ?? []);
      setCatalogCustom(true);
      if (!catalog().includes(addAntigen()))
        setAddAntigen((res.antigens ?? [])[0] ?? "");
      setFeedback({
        kind: "success",
        message: `Daftar jenis vaksin posyandu disimpan (${(res.antigens ?? []).length} jenis).`,
        key: Date.now(),
      });
      setShowCatalogEditor(false);
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan daftar jenis vaksin.",
        key: Date.now(),
      });
    } finally {
      setBusyProfile(false);
    }
  }

  /** Profil lengkap diambil dari endpoint Data Ibu (payload papan tetap ramping). */
  async function openProfile(slimChild: any) {
    setBusyProfile(true);
    try {
      const res = await unwrap(
        (api.api as any).children.get({
          query: { q: slimChild.child_alias, perPage: 1 },
        }) as any,
      );
      const full = (res.children ?? []).find((c: any) => c.id === slimChild.id);
      setProfileChild(full ?? slimChild);
    } catch {
      setProfileChild(slimChild);
    } finally {
      setBusyProfile(false);
    }
  }

  async function refreshProfile() {
    const current = profileChild();
    if (current) await openProfile(current);
  }

  async function saveProfileFromVaccine(
    child: any,
    input: ChildProfileInput,
  ): Promise<boolean> {
    setBusyProfile(true);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          .profile.post(input) as any,
      );
      setFeedback({
        kind: "success",
        message: `Profil ${childDisplayName(child)} diperbarui.`,
        key: Date.now(),
      });
      await load();
      await refreshProfile();
      return true;
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan profil.",
        key: Date.now(),
      });
      return false;
    } finally {
      setBusyProfile(false);
    }
  }

  async function savePhoneFromVaccine(child: any, phone: string) {
    setBusyProfile(true);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          .phone.post({ phone }) as any,
      );
      setFeedback({
        kind: "success",
        message: `Nomor WA ibu ${childDisplayName(child)} tersimpan.`,
        key: Date.now(),
      });
      await refreshProfile();
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan nomor WA ibu.",
        key: Date.now(),
      });
    } finally {
      setBusyProfile(false);
    }
  }

  async function createReferralFromVaccine(child: any, reason: string) {
    setBusyProfile(true);
    try {
      await unwrap(
        (api.api as any).referrals.post({ child_id: child.id, reason }) as any,
      );
      setFeedback({
        kind: "success",
        message: `Kandidat rujukan ${childDisplayName(child)} dibuat — lanjutkan keputusan & pengirimannya di menu Rujukan.`,
        key: Date.now(),
      });
      await refreshProfile();
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal membuat kandidat rujukan.",
        key: Date.now(),
      });
    } finally {
      setBusyProfile(false);
    }
  }

  const pager = () => (
    <Show when={pagination()}>
      {(p) => (
        <Pagination
          page={p().page}
          totalPages={p().totalPages}
          from={p().from}
          to={p().to}
          total={p().total}
          noun="balita"
          onPage={(pg) => setPage(pg)}
        />
      )}
    </Show>
  );

  return (
    <div>
      <LoadingOverlay
        show={loading() || busyImm() !== null}
        message={busyImm() ? "Sebentar ya, lagi disimpan…" : undefined}
      />
      <FeedbackPopup feedback={feedback()} onClose={() => setFeedback(null)} />
      {/* Gagal muat pertama (belum ada data): overlay ErrorPage custom.
          Banner merah hanya untuk refresh gagal saat data sudah tampil. */}
      <Show when={err() && children().length === 0 && !loading()}>
        <ErrorPage embedded detail={err()} onRetry={() => load()} />
      </Show>
      <Show when={err() && children().length > 0}>
        <div class="alert alert-err">
          <img
            src={mascotSad}
            alt=""
            class="alert-mascot"
            width="38"
            height="38"
          />
          <span>{err()}</span>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => load()}
          >
            Coba lagi
          </button>
          <button class="alert-close" onClick={() => setErr("")}>
            ×
          </button>
        </div>
      </Show>

      <div class="toolbar">
        <input
          class="search-input"
          type="text"
          placeholder="Cari nama anak, nama ibu, atau RT…"
          value={query()}
          onInput={(e) =>
            batch(() => {
              setQuery(e.currentTarget.value);
              setPage(1);
            })
          }
        />
        <span class="small muted" style={{ "font-weight": 600 }}>
          Klik chip vaksin untuk mengubah status ·{" "}
          <span class="num">
            {pagination()?.total ?? 0} dari {totals()?.all ?? 0} balita
          </span>
        </span>
      </div>

      {/* Atas: pure search (di toolbar) + filter ini. Pagination hanya di bawah. */}
      <div class="filter-row">
        <button
          class={`pill-btn ${filter() === "all" ? "active" : ""}`}
          onClick={() =>
            batch(() => {
              setFilter("all");
              setPage(1);
            })
          }
        >
          Semua ({totals()?.all ?? 0})
        </button>
        <button
          class={`pill-btn ${filter() === "missed" ? "active" : ""}`}
          onClick={() =>
            batch(() => {
              setFilter("missed");
              setPage(1);
            })
          }
        >
          Ada terlewat ({totals()?.with_missed ?? 0})
        </button>
        <button
          class={`pill-btn ${filter() === "incomplete" ? "active" : ""}`}
          onClick={() =>
            batch(() => {
              setFilter("incomplete");
              setPage(1);
            })
          }
        >
          Belum lengkap ({totals()?.incomplete ?? 0})
        </button>
        <button
          class={`pill-btn ${onlyPending() ? "active" : ""}`}
          aria-pressed={onlyPending()}
          title="Sembunyikan vaksin yang sudah diberikan agar kartu tidak sesak"
          onClick={() => setOnlyPending(!onlyPending())}
        >
          Hanya yang belum (
          {(totals()?.immunization.missed ?? 0) +
            (totals()?.immunization.due ?? 0)}
          )
        </button>
      </div>

      <div class="vax-actions-row">
        <button
          type="button"
          class="btn btn-sm"
          onClick={() => setShowAddForm(!showAddForm())}
        >
          + Catat vaksin baru
        </button>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          onClick={toggleCatalogEditor}
        >
          Atur jenis vaksin
        </button>
        <Show when={catalogCustom()}>
          <span
            class="chip chip-teal"
            title="Daftar jenis vaksin diatur khusus posyandu ini"
          >
            Daftar vaksin kustom
          </span>
        </Show>
      </div>

      <Show when={showAddForm()}>
        <div class="panel vax-record-panel">
          <strong class="small">Catat vaksin untuk anak</strong>
          <span class="small muted">
            {" "}
            — pilih dari daftar di halaman ini (cari dulu bila anaknya tidak
            muncul).
          </span>
          <div class="add-form-grid" style={{ "margin-top": "10px" }}>
            <div class="field">
              <label for="vax-add-child">Anak</label>
              <select
                id="vax-add-child"
                class="add-input"
                value={addChildId()}
                onChange={(e) => setAddChildId(e.currentTarget.value)}
              >
                <For each={children()}>
                  {(c) => (
                    <option value={c.id}>
                      {childDisplayName(c)} · {c.rt_rw}
                    </option>
                  )}
                </For>
              </select>
            </div>
            <div class="field">
              <label for="vax-add-antigen">Jenis vaksin</label>
              <select
                id="vax-add-antigen"
                class="add-input"
                value={addAntigen()}
                onChange={(e) => setAddAntigen(e.currentTarget.value)}
              >
                <For each={catalog()}>
                  {(a) => <option value={a}>{a}</option>}
                </For>
              </select>
            </div>
            <div class="field">
              <label for="vax-add-status">Status</label>
              <select
                id="vax-add-status"
                class="add-input"
                value={addStatus()}
                onChange={(e) =>
                  setAddStatus(
                    e.currentTarget.value as "GIVEN" | "DUE" | "MISSED",
                  )
                }
              >
                <option value="GIVEN">Sudah vaksin</option>
                <option value="DUE">Belum — terjadwal</option>
                <option value="MISSED">Terlewat</option>
              </select>
            </div>
            <div class="field">
              <label for="vax-add-place">Tempat diberikan (opsional)</label>
              <input
                id="vax-add-place"
                class="add-input"
                type="text"
                placeholder="Posyandu / Puskesmas / RS"
                value={addPlace()}
                onInput={(e) => setAddPlace(e.currentTarget.value)}
              />
            </div>
            <Show when={addStatus() === "GIVEN"}>
              <div class="field">
                <label for="vax-add-date">Tanggal diberikan</label>
                <input
                  id="vax-add-date"
                  class="add-input"
                  type="date"
                  value={addDate()}
                  onInput={(e) => setAddDate(e.currentTarget.value)}
                />
              </div>
            </Show>
            <Show when={addStatus() !== "GIVEN"}>
              <div class="field">
                <label for="vax-add-due">Jatuh tempo (opsional)</label>
                <input
                  id="vax-add-due"
                  class="add-input"
                  type="date"
                  value={addDueDate()}
                  onInput={(e) => setAddDueDate(e.currentTarget.value)}
                />
              </div>
            </Show>
          </div>
          <div
            style={{
              display: "flex",
              "justify-content": "flex-end",
              gap: "8px",
            }}
          >
            <button
              type="button"
              class="btn btn-outline btn-sm"
              onClick={() => setShowAddForm(false)}
            >
              Batal
            </button>
            <button
              type="button"
              class="btn btn-sm"
              disabled={addingVaccine() || !addChildId() || !addAntigen()}
              onClick={() => void submitNewVaccine()}
            >
              {addingVaccine() ? "Mencatat…" : "Catat vaksin"}
            </button>
          </div>
        </div>
      </Show>

      <Show when={showCatalogEditor()}>
        <div class="panel vax-record-panel">
          <strong class="small">Jenis vaksin posyandu ini</strong>
          <span class="small muted">
            {" "}
            — daftar ini yang dipakai untuk mencatat vaksin baru. Hapus jenis
            yang tidak dilayani di sini; catatan lama anak tidak ikut terhapus.
          </span>
          <div class="vax-catalog-chips">
            <For each={catalogDraft()}>
              {(a) => (
                <button
                  type="button"
                  class="pill-btn"
                  title={`Hapus ${a} dari daftar`}
                  onClick={() =>
                    setCatalogDraft(catalogDraft().filter((x) => x !== a))
                  }
                >
                  {a} ×
                </button>
              )}
            </For>
          </div>
          <div class="postpone-row">
            <input
              type="text"
              placeholder="Nama jenis vaksin baru, contoh: JE 1"
              value={newAntigen()}
              onInput={(e) => setNewAntigen(e.currentTarget.value)}
            />
            <button
              type="button"
              class="btn btn-outline btn-sm"
              onClick={addCatalogDraft}
            >
              + Tambah jenis
            </button>
          </div>
          <div
            style={{
              display: "flex",
              "justify-content": "flex-end",
              gap: "8px",
              "margin-top": "10px",
            }}
          >
            <button
              type="button"
              class="btn btn-outline btn-sm"
              onClick={() => setShowCatalogEditor(false)}
            >
              Batal
            </button>
            <button
              type="button"
              class="btn btn-sm"
              disabled={busyProfile() || catalogDraft().length === 0}
              onClick={() => void saveCatalog()}
            >
              {busyProfile() ? "Menyimpan…" : "Simpan daftar vaksin"}
            </button>
          </div>
        </div>
      </Show>

      <Show when={!loading()} fallback={<div aria-hidden="true" />}>
        <div class="vax-list">
          <For each={children()}>
            {(c: any) => {
              const counts = c.immunization_counts ?? {
                given: 0,
                missed: 0,
                due: 0,
                total: 0,
              };
              return (
                <section
                  class="vax-card"
                  aria-label={`Vaksin ${childDisplayName(c)}`}
                >
                  <div class="vax-card-head">
                    <button
                      type="button"
                      class="row-link"
                      title="Buka profil lengkap"
                      onClick={() => void openProfile(c)}
                    >
                      <BabyAvatar child={c} size={52} />
                      <div style={{ "min-width": "0" }}>
                        <div class="row-title" style={{ "font-size": "15px" }}>
                          <span>{childDisplayName(c)}</span>
                        </div>
                        <div class="row-sub">
                          {motherLabel(c)} · {ageLabel(c.date_of_birth)} ·{" "}
                          {c.rt_rw}
                        </div>
                      </div>
                    </button>
                    <div class="vax-counts">
                      <span class="chip chip-green num">
                        ✓ {counts.given}/{counts.total} sudah
                      </span>
                      <Show when={counts.missed > 0}>
                        <span class="chip chip-red num">
                          ! {counts.missed} terlewat
                        </span>
                      </Show>
                      <Show when={counts.due > 0}>
                        <span class="chip chip-grey num">
                          ○ {counts.due} terjadwal
                        </span>
                      </Show>
                    </div>
                  </div>

                  <div class="vax-chip-grid">
                    <For each={visibleImms(c)}>
                      {(im: any) => (
                        <VaccineChip
                          imm={im}
                          selected={selectedKey() === `${c.id}:${im.id}`}
                          onSelect={(selected) =>
                            setSelectedKey(`${c.id}:${selected.id}`)
                          }
                        />
                      )}
                    </For>
                    <Show when={(c.immunizations ?? []).length === 0}>
                      <span class="small muted">Belum ada catatan vaksin.</span>
                    </Show>
                    <Show
                      when={
                        (c.immunizations ?? []).length > 0 &&
                        visibleImms(c).length === 0
                      }
                    >
                      <span
                        class="small"
                        style={{ color: "var(--green)", "font-weight": 600 }}
                      >
                        ✓ Semua vaksin sudah diberikan
                      </span>
                    </Show>
                  </div>

                  <Show when={selectedImm()}>
                    {(sel) => (
                      <Show when={sel().child.id === c.id}>
                        <div class="vax-editor">
                          <div style={{ "min-width": "0" }}>
                            <strong class="small num">
                              {sel().imm.antigen}
                            </strong>{" "}
                            <span class="small muted">
                              untuk {childDisplayName(c)}
                            </span>
                            <div class="small muted num">
                              Status saat ini:{" "}
                              <b>
                                {IMMUNIZATION_STATUS_LABEL[
                                  sel().imm.dose_status
                                ] ?? sel().imm.dose_status}
                              </b>
                              <Show
                                when={
                                  sel().imm.dose_status === "GIVEN" &&
                                  sel().imm.date_given
                                }
                              >
                                {" "}
                                · diberikan {fmtDateOnly(sel().imm.date_given)}
                                {sel().imm.place
                                  ? ` di ${sel().imm.place}`
                                  : ""}
                              </Show>
                              <Show when={sel().imm.due_date}>
                                {" "}
                                · jatuh tempo {fmtDateOnly(sel().imm.due_date)}
                              </Show>
                            </div>
                          </div>
                          <div class="vax-editor-fields">
                            <div class="field" style={{ "margin-bottom": "0" }}>
                              <label for={`vax-ed-date-${sel().imm.id}`}>
                                Tanggal diberikan
                              </label>
                              <input
                                id={`vax-ed-date-${sel().imm.id}`}
                                class="add-input"
                                type="date"
                                value={editorDate()}
                                onInput={(e) =>
                                  setEditorDate(e.currentTarget.value)
                                }
                              />
                            </div>
                            <div class="field" style={{ "margin-bottom": "0" }}>
                              <label for={`vax-ed-place-${sel().imm.id}`}>
                                Tempat (opsional)
                              </label>
                              <input
                                id={`vax-ed-place-${sel().imm.id}`}
                                class="add-input"
                                type="text"
                                placeholder="Posyandu / Puskesmas"
                                value={editorPlace()}
                                onInput={(e) =>
                                  setEditorPlace(e.currentTarget.value)
                                }
                              />
                            </div>
                          </div>
                          <div class="vax-editor-actions">
                            <button
                              type="button"
                              class="btn btn-sm"
                              disabled={
                                busyImm() === sel().imm.id ||
                                sel().imm.dose_status === "GIVEN"
                              }
                              onClick={() =>
                                void setStatus(
                                  c,
                                  sel().imm,
                                  "GIVEN",
                                  editorDate(),
                                  editorPlace(),
                                )
                              }
                            >
                              ✓ Sudah vaksin
                            </button>
                            <button
                              type="button"
                              class="btn btn-outline btn-sm"
                              disabled={
                                busyImm() === sel().imm.id ||
                                sel().imm.dose_status === "DUE"
                              }
                              onClick={() => setStatus(c, sel().imm, "DUE")}
                            >
                              ○ Belum — terjadwal
                            </button>
                            <button
                              type="button"
                              class="btn btn-rose btn-sm"
                              disabled={
                                busyImm() === sel().imm.id ||
                                sel().imm.dose_status === "MISSED"
                              }
                              onClick={() => setStatus(c, sel().imm, "MISSED")}
                            >
                              ! Terlewat
                            </button>
                          </div>
                          <div
                            class="small muted"
                            style={{ "flex-basis": "100%" }}
                          >
                            Tandai “Sudah vaksin” hanya bila benar-benar sudah
                            diberikan — perubahan tercatat atas nama bidan.
                          </div>
                        </div>
                      </Show>
                    )}
                  </Show>
                </section>
              );
            }}
          </For>
          <Show when={children().length === 0}>
            <div class="panel empty-state">
              <img
                src={mascotCharming}
                alt=""
                class="mascot-img"
                width="96"
                height="96"
              />
              <div class="muted">Tidak ada balita yang cocok.</div>
            </div>
          </Show>
        </div>

        {/* Pagination hanya di bawah list */}
        <div
          class="pagination-head"
          style={{ "margin-top": "14px", "margin-bottom": "0" }}
        >
          <label class="small muted">
            Per halaman{" "}
            <select
              class="imm-select page-size-select"
              aria-label="Jumlah data per halaman"
              value={String(perPage())}
              onChange={(e) =>
                batch(() => {
                  setPerPage(Number(e.currentTarget.value));
                  setPage(1);
                })
              }
            >
              <option value="10">10</option>
              <option value="15">15</option>
            </select>
          </label>
          {pager()}
        </div>
      </Show>

      <Show when={profileChild()}>
        {(pc) => (
          <ChildDetailModal
            child={pc()}
            busyRef={busyProfile()}
            onClose={() => setProfileChild(null)}
            onCreateReferral={(child, reason) =>
              void createReferralFromVaccine(child, reason)
            }
            onSaveMotherPhone={(child, phone) =>
              void savePhoneFromVaccine(child, phone)
            }
            onSaveProfile={saveProfileFromVaccine}
            onOpenVaccines={() => setProfileChild(null)}
          />
        )}
      </Show>
    </div>
  );
}
