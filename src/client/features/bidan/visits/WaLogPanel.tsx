import { createMemo, createSignal, For, Show } from "solid-js";
import mascotHaha from "@client/assets/mascot-haha.webp"; // santai — belum ada pesan WA
import { PARENT_REPLY_LABELS } from "@shared/types";
import { childDisplayName, fmtDateTimeId } from "@client/lib/format";
import {
  deliveryStatus,
  filterWaMessages,
  groupWaMessagesByDay,
  isDangerReply,
  isUnreplied,
  messageTime,
  templateLabel,
  waLogCounts,
  type WaLogFilter,
  type WaLogMessage,
} from "@client/features/bidan/visits/waLog";

interface WaLogPanelProps {
  messages: WaLogMessage[];
  /** Buka detail tugas terkait (dari halaman Perlu Kunjungan), bila tersedia. */
  onOpenTask?: (taskId: string) => void;
  /** Di dalam popup modal: tanpa chrome panel + judul/deskripsinya sendiri. */
  hideHeader?: boolean;
  /** Pemulihan empty state kosong total: muat ulang log dari server. */
  onReload?: () => void;
}

const FILTERS: { key: WaLogFilter; label: string; tone: string }[] = [
  { key: "all", label: "Semua", tone: "grey" },
  { key: "attention", label: "Perlu perhatian", tone: "red" },
  { key: "unreplied", label: "Belum dibalas", tone: "amber" },
  { key: "replied", label: "Sudah dibalas", tone: "teal" },
];

function recipientTitle(m: WaLogMessage): string {
  if (m.recipient_type === "KADER") {
    const name = m.recipient_kader_name || m.kader_name;
    return name ? `Kader ${name}` : "Kader";
  }
  const mother = m.recipient_pseudonym || m.child_mother_name;
  return mother ? `Ibu ${mother}` : "Ibu";
}

function contextLine(m: WaLogMessage): string {
  const parts: string[] = [];
  if (m.child_name) parts.push(childDisplayName(m));
  if (m.rt_rw) parts.push(m.rt_rw);
  if (m.recipient_type === "PARENT" && m.kader_name) {
    parts.push(`Kader ${m.kader_name}`);
  }
  return parts.join(" · ");
}

const BODY_PREVIEW_LIMIT = 180;

/**
 * Panel Komunikasi WhatsApp: pengecualian yang perlu perhatian bidan di
 * atas, arsip pesan yang bisa dicari di bawahnya. Isi pesan persis hanya
 * dibuka bila perlu (audit) — bukan ditampilkan semua di muka.
 */
export default function WaLogPanel(props: WaLogPanelProps) {
  const [filter, setFilter] = createSignal<WaLogFilter>("all");
  const [query, setQuery] = createSignal("");
  const [expanded, setExpanded] = createSignal<Record<string, boolean>>({});

  const counts = createMemo(() => waLogCounts(props.messages));
  const visible = createMemo(() =>
    filterWaMessages(props.messages, filter(), query()),
  );
  const groups = createMemo(() => groupWaMessagesByDay(visible()));

  const filterCount = (key: WaLogFilter) =>
    key === "all"
      ? counts().all
      : key === "attention"
        ? counts().attention
        : key === "unreplied"
          ? counts().unreplied
          : counts().replied;

  return (
    <div class={props.hideHeader ? undefined : "panel"}>
      <Show when={!props.hideHeader}>
        <h2>Komunikasi WhatsApp</h2>
        <p class="small muted" style={{ margin: "0 0 12px" }}>
          Pesan yang terkirim dan balasan ibu. Lihat yang perlu perhatian dulu;
          isi pesan dibuka bila ingin memeriksa.
        </p>
      </Show>

      <Show
        when={props.messages.length > 0}
        fallback={
          <div class="empty-state" style={{ padding: "12px" }}>
            <img
              src={mascotHaha}
              alt=""
              class="mascot-img"
              width="72"
              height="72"
            />
            <div class="muted">Belum ada pesan terkirim.</div>
            <Show when={props.onReload}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={() => props.onReload?.()}
              >
                Muat ulang
              </button>
            </Show>
          </div>
        }
      >
        <div class="wa-log-controls">
          <div class="wa-log-filters" role="group" aria-label="Saring pesan">
            <For each={FILTERS}>
              {(f) => (
                <button
                  type="button"
                  class={`chip chip-${f.tone} wa-filter-chip ${
                    filter() === f.key ? "is-active" : ""
                  }`}
                  aria-pressed={filter() === f.key}
                  onClick={() => setFilter(f.key)}
                >
                  {f.label}: {filterCount(f.key)}
                </button>
              )}
            </For>
          </div>
          <input
            type="search"
            class="search-input"
            placeholder="Cari nama ibu, anak, RT/RW, atau isi pesan…"
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
            aria-label="Cari pesan WhatsApp"
          />
        </div>

        <Show
          when={visible().length > 0}
          fallback={
            <div class="empty-state" style={{ padding: "12px" }}>
              <div class="muted">
                Tidak ada pesan yang cocok dengan saringan/pencarian ini.
              </div>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                }}
              >
                Hapus saringan &amp; pencarian
              </button>
            </div>
          }
        >
          <For each={groups()}>
            {(g) => (
              <>
                <h3 class="wa-day-label">{g.label}</h3>
                <For each={g.items}>
                  {(m) => {
                    const body = () => (m.rendered_body ?? "").trim();
                    const isLong = () => body().length > BODY_PREVIEW_LIMIT;
                    const isExpanded = () =>
                      Boolean(expanded()[m.id ?? ""]) || !isLong();
                    const shownBody = () =>
                      isExpanded()
                        ? body()
                        : `${body().slice(0, BODY_PREVIEW_LIMIT)}…`;
                    const replyLabel = () =>
                      m.reply_code
                        ? PARENT_REPLY_LABELS[m.reply_code]
                        : undefined;
                    const replyBody = () => m.reply_body?.trim() ?? "";
                    // Balasan lama tanpa reply_body: kode UNKNOWN berisi teks asli ibu.
                    const replyFallback = () =>
                      replyLabel() ?? (replyBody() ? "" : (m.reply_code ?? ""));
                    const status = deliveryStatus(m);
                    return (
                      <div class="msg-item">
                        <div class="wa-log-head">
                          <div>
                            <strong>{recipientTitle(m)}</strong>
                            <Show when={contextLine(m)}>
                              <span class="small muted">
                                {" · "}
                                {contextLine(m)}
                              </span>
                            </Show>
                          </div>
                          <div class="wa-log-head-right">
                            <span class="small muted num">
                              {fmtDateTimeId(messageTime(m))}
                            </span>
                            <span class={`chip chip-${status.tone}`}>
                              {status.label}
                            </span>
                          </div>
                        </div>
                        <div class="small muted">
                          {templateLabel(m.template_code)}
                        </div>

                        <Show when={m.reply_code}>
                          <div
                            class={`wa-reply ${isDangerReply(m) ? "wa-reply-danger" : ""}`}
                          >
                            <b>Balasan ibu:</b> {replyFallback() || "tercatat"}
                            <Show when={m.reply_at}>
                              <span class="muted num">
                                {" · "}
                                {fmtDateTimeId(m.reply_at)}
                              </span>
                            </Show>
                            <Show when={replyBody()}>
                              <div class="wa-reply-body">
                                &ldquo;{replyBody()}&rdquo;
                              </div>
                            </Show>
                          </div>
                        </Show>
                        <Show when={isUnreplied(m)}>
                          <div class="small muted wa-unreplied">
                            Belum dibalas ibu
                          </div>
                        </Show>

                        <Show when={body()}>
                          <div class="wa-log-body">{shownBody()}</div>
                          <Show when={isLong()}>
                            <button
                              type="button"
                              class="btn btn-outline btn-sm wa-body-toggle"
                              onClick={() =>
                                setExpanded({
                                  ...expanded(),
                                  [m.id ?? ""]: !isExpanded(),
                                })
                              }
                            >
                              {isExpanded()
                                ? "Tutup isi pesan"
                                : "Lihat isi pesan"}
                            </button>
                          </Show>
                        </Show>

                        <Show when={props.onOpenTask && m.task_id}>
                          <button
                            type="button"
                            class="btn btn-outline btn-sm wa-task-link"
                            onClick={() => props.onOpenTask?.(m.task_id!)}
                          >
                            Lihat tugas
                          </button>
                        </Show>
                      </div>
                    );
                  }}
                </For>
              </>
            )}
          </For>
        </Show>
      </Show>
    </div>
  );
}
