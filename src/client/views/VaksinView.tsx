import { batch, createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { api, unwrap } from "../api";
import Pagination from "../components/Pagination";
import VaccineChip from "../components/VaccineChip";
import BabyAvatar from "../components/BabyAvatar";
import LoadingOverlay from "../components/LoadingOverlay";
import { ageLabel, childDisplayName, fmtDateOnly, IMMUNIZATION_STATUS_LABEL, motherLabel } from "../lib/format";
import mascotCharming from "../assets/mascot-charming.png";
import mascotSad from "../assets/mascot-sad.png";       // sedih — gagal memuat data vaksin
import mascotHeiyaa from "../assets/mascot-heiyaa.png"; // semangat — status vaksin berhasil diubah

/**
 * Halaman Vaksinasi — kelola status vaksin per balita dalam satu tempat.
 * Data difilter/dipaginasi/dihitung server (GET /api/vaccinations);
 * view hanya menyimpan state UI (query, filter, halaman, chip terpilih)
 * dan mengirim perubahan status lewat endpoint imunisasi yang sudah ada.
 */
export default function VaksinView() {
  const [children, setChildren] = createSignal<any[]>([]);
  const [pagination, setPagination] = createSignal<any>(null);
  const [totals, setTotals] = createSignal<any>(null);
  const [loading, setLoading] = createSignal(true);
  const [err, setErr] = createSignal("");
  const [msg, setMsg] = createSignal("");
  const [query, setQuery] = createSignal("");
  const [filter, setFilter] = createSignal<"all" | "missed" | "incomplete">("all");
  const [page, setPage] = createSignal(1);
  const [perPage, setPerPage] = createSignal(10);
  const [onlyPending, setOnlyPending] = createSignal(true);
  const [selectedKey, setSelectedKey] = createSignal<string | null>(null);
  const [busyImm, setBusyImm] = createSignal<string | null>(null);

  async function load() {
    setErr("");
    try {
      const res = await unwrap((api.api as any).vaccinations.get({
        query: {
          page: page(), perPage: perPage(),
          q: query().trim() || undefined,
          filter: filter(),
        },
      }) as any);
      setChildren(res.children ?? []);
      setPagination(res.pagination ?? null);
      setTotals(res.totals ?? null);
      if (res.pagination && res.pagination.page !== page()) setPage(res.pagination.page);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memuat data vaksinasi.");
    } finally {
      setLoading(false);
    }
  }

  createEffect(() => {
    page(); perPage(); query(); filter();
    load();
  });

  const selectedImm = createMemo(() => {
    const key = selectedKey();
    if (!key) return null;
    for (const c of children()) {
      const im = (c.immunizations ?? []).find((i: any) => `${c.id}:${i.id}` === key);
      if (im) return { child: c, imm: im };
    }
    return null;
  });

  /** Tampilan saja: sembunyikan chip GIVEN saat mode "hanya yang belum" aktif. */
  const visibleImms = (c: any) =>
    (c.immunizations ?? []).filter((im: any) => !onlyPending() || im.dose_status !== "GIVEN");

  async function setStatus(child: any, im: any, doseStatus: string) {
    setBusyImm(im.id);
    setErr("");
    setMsg("");
    try {
      await unwrap((api.api as any).children({ childId: child.id }).immunizations({ id: im.id }).status.post({ dose_status: doseStatus }) as any);
      setMsg(`Vaksin ${im.antigen} untuk ${childDisplayName(child)} diubah menjadi "${IMMUNIZATION_STATUS_LABEL[doseStatus]}".`);
      await load();
      // Mode "hanya yang belum": chip yang baru jadi GIVEN langsung hilang dari grid.
      if (doseStatus === "GIVEN" && onlyPending()) setSelectedKey(null);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal mengubah status vaksin.");
    } finally {
      setBusyImm(null);
    }
  }

  const pager = () => (
    <Show when={pagination()}>
      {(p) => (
        <Pagination
          page={p().page} totalPages={p().totalPages} from={p().from} to={p().to} total={p().total}
          noun="balita" onPage={(pg) => setPage(pg)}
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
      <Show when={err()}>
        <div class="alert alert-err"><img src={mascotSad} alt="" class="alert-mascot" width="38" height="38" /><span>{err()}</span><button type="button" class="btn btn-outline btn-sm" onClick={() => load()}>Coba lagi</button><button class="alert-close" onClick={() => setErr("")}>×</button></div>
      </Show>
      <Show when={msg()}>
        <div class="alert alert-ok"><img src={mascotHeiyaa} alt="" class="alert-mascot" width="38" height="38" /><span>{msg()}</span><button class="alert-close" onClick={() => setMsg("")}>×</button></div>
      </Show>

      <div class="toolbar">
        <input
          class="search-input"
          type="text"
          placeholder="Cari nama anak, nama ibu, atau RT…"
          value={query()}
          onInput={(e) => batch(() => { setQuery(e.currentTarget.value); setPage(1); })}
        />
        <span class="small muted" style={{ "font-weight": 600 }}>
          Klik chip vaksin untuk mengubah status · <span class="num">{pagination()?.total ?? 0} dari {totals()?.all ?? 0} balita</span>
        </span>
      </div>

      {/* Atas: pure search (di toolbar) + filter ini. Pagination hanya di bawah. */}
      <div class="filter-row">
        <button class={`pill-btn ${filter() === "all" ? "active" : ""}`} onClick={() => batch(() => { setFilter("all"); setPage(1); })}>
          Semua ({totals()?.all ?? 0})
        </button>
        <button class={`pill-btn ${filter() === "missed" ? "active" : ""}`} onClick={() => batch(() => { setFilter("missed"); setPage(1); })}>
          Ada terlewat ({totals()?.with_missed ?? 0})
        </button>
        <button class={`pill-btn ${filter() === "incomplete" ? "active" : ""}`} onClick={() => batch(() => { setFilter("incomplete"); setPage(1); })}>
          Belum lengkap ({totals()?.incomplete ?? 0})
        </button>
        <button
          class={`pill-btn ${onlyPending() ? "active" : ""}`}
          aria-pressed={onlyPending()}
          title="Sembunyikan vaksin yang sudah diberikan agar kartu tidak sesak"
          onClick={() => setOnlyPending(!onlyPending())}
        >
          Hanya yang belum ({(totals()?.immunization.missed ?? 0) + (totals()?.immunization.due ?? 0)})
        </button>
      </div>

      <Show when={!loading()} fallback={<div aria-hidden="true" />}>

        <div class="vax-list">
          <For each={children()}>
            {(c: any) => {
              const counts = c.immunization_counts ?? { given: 0, missed: 0, due: 0, total: 0 };
              return (
                <section class="vax-card" aria-label={`Vaksin ${childDisplayName(c)}`}>
                  <div class="vax-card-head">
                    <div style={{ display: "flex", gap: "12px", "align-items": "center", "min-width": "0" }}>
                      <BabyAvatar child={c} size={52} />
                      <div style={{ "min-width": "0" }}>
                        <div class="row-title" style={{ "font-size": "15px" }}>
                          <span>{childDisplayName(c)}</span>
                        </div>
                        <div class="row-sub">{motherLabel(c)} · {ageLabel(c.date_of_birth)} · {c.rt_rw}</div>
                      </div>
                    </div>
                    <div class="vax-counts">
                      <span class="chip chip-green num">✓ {counts.given}/{counts.total} sudah</span>
                      <Show when={counts.missed > 0}><span class="chip chip-red num">! {counts.missed} terlewat</span></Show>
                      <Show when={counts.due > 0}><span class="chip chip-grey num">○ {counts.due} terjadwal</span></Show>
                    </div>
                  </div>

                  <div class="vax-chip-grid">
                    <For each={visibleImms(c)}>
                      {(im: any) => (
                        <VaccineChip
                          imm={im}
                          selected={selectedKey() === `${c.id}:${im.id}`}
                          onSelect={(selected) => setSelectedKey(`${c.id}:${selected.id}`)}
                        />
                      )}
                    </For>
                    <Show when={(c.immunizations ?? []).length === 0}>
                      <span class="small muted">Belum ada catatan vaksin.</span>
                    </Show>
                    <Show when={(c.immunizations ?? []).length > 0 && visibleImms(c).length === 0}>
                      <span class="small" style={{ color: "var(--green)", "font-weight": 600 }}>✓ Semua vaksin sudah diberikan</span>
                    </Show>
                  </div>

                  <Show when={selectedImm()}>
                    {(sel) => (
                      <Show when={sel().child.id === c.id}>
                        <div class="vax-editor">
                          <div style={{ "min-width": "0" }}>
                            <strong class="small num">{sel().imm.antigen}</strong>{" "}
                            <span class="small muted">untuk {childDisplayName(c)}</span>
                            <div class="small muted num">
                              Status saat ini: <b>{IMMUNIZATION_STATUS_LABEL[sel().imm.dose_status] ?? sel().imm.dose_status}</b>
                              <Show when={sel().imm.dose_status === "GIVEN" && sel().imm.date_given}> · diberikan {fmtDateOnly(sel().imm.date_given)}{sel().imm.place ? ` di ${sel().imm.place}` : ""}</Show>
                              <Show when={sel().imm.due_date}> · jatuh tempo {fmtDateOnly(sel().imm.due_date)}</Show>
                            </div>
                          </div>
                          <div class="vax-editor-actions">
                            <button
                              type="button"
                              class="btn btn-sm"
                              disabled={busyImm() === sel().imm.id || sel().imm.dose_status === "GIVEN"}
                              onClick={() => setStatus(c, sel().imm, "GIVEN")}
                            >
                              ✓ Sudah vaksin
                            </button>
                            <button
                              type="button"
                              class="btn btn-outline btn-sm"
                              disabled={busyImm() === sel().imm.id || sel().imm.dose_status === "DUE"}
                              onClick={() => setStatus(c, sel().imm, "DUE")}
                            >
                              ○ Belum — terjadwal
                            </button>
                            <button
                              type="button"
                              class="btn btn-rose btn-sm"
                              disabled={busyImm() === sel().imm.id || sel().imm.dose_status === "MISSED"}
                              onClick={() => setStatus(c, sel().imm, "MISSED")}
                            >
                              ! Terlewat
                            </button>
                          </div>
                          <div class="small muted" style={{ "flex-basis": "100%" }}>
                            Tandai “Sudah vaksin” hanya bila benar-benar sudah diberikan — perubahan tercatat atas nama bidan.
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
              <img src={mascotCharming} alt="" class="mascot-img" width="96" height="96" />
              <div class="muted">Tidak ada balita yang cocok.</div>
            </div>
          </Show>
        </div>

        {/* Pagination hanya di bawah list */}
        <div class="pagination-head" style={{ "margin-top": "14px", "margin-bottom": "0" }}>
          <label class="small muted">
            Per halaman{" "}
            <select
              class="imm-select page-size-select"
              aria-label="Jumlah data per halaman"
              value={String(perPage())}
              onChange={(e) => batch(() => { setPerPage(Number(e.currentTarget.value)); setPage(1); })}
            >
              <option value="10">10</option>
              <option value="15">15</option>
            </select>
          </label>
          {pager()}
        </div>
      </Show>
    </div>
  );
}
