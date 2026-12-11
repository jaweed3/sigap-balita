import { batch, createEffect, createSignal, For, Show } from "solid-js";
import { api, unwrap } from "../api";
import Pagination from "../components/Pagination";
import ChildDetailModal, {
  type ChildProfileInput,
} from "../components/ChildDetailModal";
import AddMotherModal, {
  type NewMotherInput,
} from "../components/AddMotherModal";
import BabyAvatar from "../components/BabyAvatar";
import LoadingOverlay from "../components/LoadingOverlay";
import ErrorPage from "../components/ErrorPage";
import FeedbackPopup, { type Feedback } from "../components/FeedbackPopup";
import {
  ageLabel,
  childDisplayName,
  fmtDelta,
  motherLabel,
} from "../lib/format";
import mascotAsking from "../assets/mascot-asking.webp"; // "?" — hasil pencarian tidak ditemukan
import mascotSad from "../assets/mascot-sad.webp"; // sedih — gagal memuat data

/**
 * Container Data Ibu & Balita.
 * Kepemilikan data ada di server: pencarian/filter/pagination/penilaian
 * semua dilakukan endpoint GET /api/children (query params).
 * View ini hanya menyimpan state UI (query, halaman, modal terbuka)
 * dan me-render DTO yang dikembalikan server.
 */
export default function IbuMonitorView(props: {
  puskesmasName?: string | null;
  onOpenReferrals?: () => void;
  onOpenVaccines?: () => void;
}) {
  const [children, setChildren] = createSignal<any[]>([]);
  const [pagination, setPagination] = createSignal<any>(null);
  const [totals, setTotals] = createSignal<any>({
    all: 0,
    attention: 0,
    ok: 0,
  });
  const [loading, setLoading] = createSignal(true);
  const [err, setErr] = createSignal("");
  const [feedback, setFeedback] = createSignal<Feedback | null>(null);
  const [query, setQuery] = createSignal("");
  const [statusFilter, setStatusFilter] = createSignal<
    "all" | "attention" | "ok"
  >("all");
  const [page, setPage] = createSignal(1);
  const [perPage] = createSignal(15);
  const [detailId, setDetailId] = createSignal<string | null>(null);
  const [showAdd, setShowAdd] = createSignal(false);
  const [busyRef, setBusyRef] = createSignal(false);

  async function load() {
    setErr("");
    try {
      const res = await unwrap(
        (api.api as any).children.get({
          query: {
            page: page(),
            perPage: perPage(),
            q: query().trim() || undefined,
            status: statusFilter(),
          },
        }) as any,
      );
      setChildren(res.children ?? []);
      setPagination(res.pagination ?? null);
      setTotals(res.totals ?? { all: 0, attention: 0, ok: 0 });
      if (res.pagination && res.pagination.page !== page())
        setPage(res.pagination.page);
    } catch (e: any) {
      setErr(e?.message ?? "Gagal memuat data ibu dan balita.");
    } finally {
      setLoading(false);
    }
  }

  createEffect(() => {
    // Satu-satunya pemicu fetch: perubahan state UI di atas.
    page();
    perPage();
    query();
    statusFilter();
    load();
  });

  const detail = () => children().find((c) => c.id === detailId()) ?? null;

  async function createReferral(child: any, reason: string) {
    if (!reason) return;
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any).referrals.post({ child_id: child.id, reason }) as any,
      );
      setFeedback({
        kind: "success",
        message: `Kandidat rujukan ${childDisplayName(child)} dibuat — lanjutkan keputusan & pengirimannya di menu Rujukan.`,
        key: Date.now(),
      });
      await load();
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal membuat kandidat rujukan.",
        key: Date.now(),
      });
    } finally {
      setBusyRef(false);
    }
  }

  async function saveProfile(
    child: any,
    input: ChildProfileInput,
  ): Promise<boolean> {
    setBusyRef(true);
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
      return true;
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan profil.",
        key: Date.now(),
      });
      return false;
    } finally {
      setBusyRef(false);
    }
  }

  async function saveMotherPhone(child: any, phone: string) {
    setBusyRef(true);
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
      await load();
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan nomor WA ibu.",
        key: Date.now(),
      });
    } finally {
      setBusyRef(false);
    }
  }

  async function sendRegisterInvite(child: any) {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          ["register-invite"].post() as any,
      );
      setFeedback({
        kind: "success",
        message: `Undangan isi data terkirim ke WhatsApp ibu ${childDisplayName(child)}.`,
        key: Date.now(),
      });
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal mengirim undangan isi data.",
        key: Date.now(),
      });
    } finally {
      setBusyRef(false);
    }
  }

  async function decideRegisterUpdate(
    child: any,
    decision: "APPROVE" | "REJECT",
  ) {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any)
          .children({ childId: child.id })
          ["register-update"].decide.post({ decision }) as any,
      );
      setFeedback({
        kind: "success",
        message:
          decision === "APPROVE"
            ? `Perubahan data WA untuk ${childDisplayName(child)} disetujui dan diterapkan.`
            : `Perubahan data WA untuk ${childDisplayName(child)} ditolak.`,
        key: Date.now(),
      });
      await load();
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal memutuskan perubahan data WA.",
        key: Date.now(),
      });
    } finally {
      setBusyRef(false);
    }
  }

  async function createChild(data: NewMotherInput): Promise<boolean> {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any).children.post({
          mother_name: data.mother_name,
          mother_phone: data.mother_phone,
          child_name: data.child_name,
          date_of_birth: data.date_of_birth,
          sex: data.sex,
          rt_rw: data.rt_rw,
          source: data.source,
          health_history: data.health_history ?? null,
          allergies: data.allergies ?? null,
          blood_type: data.blood_type ?? null,
        }) as any,
      );
      setFeedback({
        kind: "success",
        message: `Data Ibu ${data.mother_name} & balita ${data.child_name} tersimpan.`,
        key: Date.now(),
      });
      setShowAdd(false);
      await load();
      return true;
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal menyimpan data ibu & balita.",
        key: Date.now(),
      });
      return false;
    } finally {
      setBusyRef(false);
    }
  }

  async function sendNewWaInvite(phone: string): Promise<boolean> {
    setBusyRef(true);
    try {
      await unwrap(
        (api.api as any).children["register-invite-by-phone"].post({
          phone,
        }) as any,
      );
      setFeedback({
        kind: "success",
        message:
          "Undangan isi data terkirim ke WhatsApp ibu. Tunggu balasan ibu — kolom akan terisi otomatis setelah ia mengonfirmasi ke bot.",
        key: Date.now(),
      });
      return true;
    } catch (e: any) {
      setFeedback({
        kind: "error",
        message: e?.message ?? "Gagal mengirim undangan WhatsApp.",
        key: Date.now(),
      });
      return false;
    } finally {
      setBusyRef(false);
    }
  }

  async function fetchWaDraft(phone: string) {
    try {
      return await unwrap(
        (api.api as any).children["register-draft"].get({
          query: { phone },
        }) as any,
      );
    } catch {
      return { status: "none", draft: null };
    }
  }

  return (
    <div>
      <LoadingOverlay
        show={loading() || busyRef()}
        message={busyRef() ? "Sebentar ya, lagi dibuatkan rujukan…" : undefined}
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

      <div class="search-filterbar">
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
        <div class="filter-row">
          <button
            class={`pill-btn ${statusFilter() === "all" ? "active" : ""}`}
            onClick={() =>
              batch(() => {
                setStatusFilter("all");
                setPage(1);
              })
            }
          >
            Semua
          </button>
          <button
            class={`pill-btn ${statusFilter() === "attention" ? "active" : ""}`}
            onClick={() =>
              batch(() => {
                setStatusFilter("attention");
                setPage(1);
              })
            }
          >
            Perlu Perhatian ({totals().attention})
          </button>
          <button
            class={`pill-btn ${statusFilter() === "ok" ? "active" : ""}`}
            onClick={() =>
              batch(() => {
                setStatusFilter("ok");
                setPage(1);
              })
            }
          >
            Terpantau ({totals().ok})
          </button>
        </div>
        <button
          type="button"
          class="btn btn-sm"
          onClick={() => setShowAdd(true)}
        >
          + Tambah Data Ibu
        </button>
      </div>

      <Show when={!loading()} fallback={<div aria-hidden="true" />}>
        <div class="list-card">
          <For each={children()}>
            {(c: any) => {
              const last = c.latest_measurement;
              const delta = last?.assessment?.delta_kg as
                number | null | undefined;
              return (
                <button
                  type="button"
                  class="ibu-row-btn"
                  style={{
                    display: "flex",
                    gap: "12px",
                    "align-items": "center",
                  }}
                  onClick={() => setDetailId(c.id)}
                >
                  <BabyAvatar child={c} size={52} />
                  <div style={{ flex: "1", "min-width": "0" }}>
                    <div
                      style={{
                        display: "flex",
                        "justify-content": "space-between",
                        "align-items": "center",
                        gap: "8px",
                      }}
                    >
                      <div class="row-title" style={{ "font-size": "15px" }}>
                        <span>{childDisplayName(c)}</span>
                        <Show when={c.pending_register_json}>
                          <span class="chip chip-amber">Data WA menunggu</span>
                        </Show>
                      </div>
                      <span
                        class={`chip ${c.needs_attention ? "chip-amber" : "chip-green"}`}
                      >
                        {c.needs_attention ? "Perhatian" : "Terpantau"}
                      </span>
                    </div>
                    <div
                      class="row-sub"
                      style={{
                        display: "flex",
                        "justify-content": "space-between",
                        gap: "8px",
                        "margin-top": "4px",
                        "flex-wrap": "wrap",
                      }}
                    >
                      <span>
                        {motherLabel(c)} · {ageLabel(c.date_of_birth)} ·{" "}
                        {c.rt_rw}
                      </span>
                      <Show when={last}>
                        <span class="num" style={{ "font-weight": 600 }}>
                          {Number(last.weight_kg).toFixed(1)} kg
                          <Show when={delta !== null && delta !== undefined}>
                            {" "}
                            ({fmtDelta(delta!)})
                          </Show>
                          <span class="muted" style={{ "font-weight": 400 }}>
                            {" "}
                            · klik untuk detail →
                          </span>
                        </span>
                      </Show>
                    </div>
                  </div>
                </button>
              );
            }}
          </For>
          <Show when={children().length === 0}>
            <div class="empty-state">
              <img
                src={mascotAsking}
                alt=""
                class="mascot-img"
                width="96"
                height="96"
              />
              <div class="muted">Tidak ada ibu/balita yang cocok.</div>
            </div>
          </Show>
        </div>

        <Show when={pagination()}>
          {(p) => (
            <Pagination
              page={p().page}
              totalPages={p().totalPages}
              from={p().from}
              to={p().to}
              total={p().total}
              noun="ibu & balita"
              onPage={(pg) => setPage(pg)}
            />
          )}
        </Show>
      </Show>

      <Show when={detail()}>
        {(c) => (
          <ChildDetailModal
            child={c()}
            puskesmasName={props.puskesmasName}
            busyRef={busyRef()}
            onClose={() => setDetailId(null)}
            onCreateReferral={createReferral}
            onSaveMotherPhone={saveMotherPhone}
            onSaveProfile={saveProfile}
            onSendRegisterInvite={sendRegisterInvite}
            onDecideRegisterUpdate={decideRegisterUpdate}
            onOpenReferrals={
              props.onOpenReferrals
                ? () => {
                    setDetailId(null);
                    props.onOpenReferrals?.();
                  }
                : undefined
            }
            onOpenVaccines={
              props.onOpenVaccines
                ? () => {
                    setDetailId(null);
                    props.onOpenVaccines?.();
                  }
                : undefined
            }
          />
        )}
      </Show>

      <Show when={showAdd()}>
        <AddMotherModal
          busyRef={busyRef()}
          onClose={() => setShowAdd(false)}
          onCreate={createChild}
          onSendWaInvite={sendNewWaInvite}
          onFetchWaDraft={fetchWaDraft}
        />
      </Show>
    </div>
  );
}
