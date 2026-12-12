import { createSignal, Show } from "solid-js";
import type { Accessor } from "solid-js";
import mascotLoading from "../../assets/mascot-loading.png";
import mascotSad from "../../assets/mascot-sad.webp";
import BabyAvatar from "../BabyAvatar";
import { childDisplayName, motherLabel } from "../../lib/format";

export interface AskAnswer {
  intent: string;
  title: string;
  lines: string[];
  children: any[];
}
export interface AskTurn {
  id: number;
  question: string;
  loading: boolean;
  answer?: AskAnswer;
  error?: string;
}

/** Sub-baris kartu hasil (frame "got a result."): alasan perhatian
 *  pertama, atau label timbangan terakhir, atau konsteks ibu/RT. */
export function childRowSub(c: any): string {
  if (c?.ask_hint) return c.ask_hint;
  const reason = Array.isArray(c?.attention_reasons)
    ? c.attention_reasons[0]
    : null;
  if (reason) return reason;
  const label = c?.latest_measurement?.assessment?.label;
  if (label) return label;
  const parts = [motherLabel(c), c?.rt_rw].filter(Boolean);
  return parts.join(" · ") || "—";
}

/**
 * Satu kartu tanya-jawab mengikuti frame "search page" FigCraft:
 * loading = maskot menunggu di tengah; fallback = maskot sedih;
 * jawaban = judul + baris (masuk bergantian) + kartu hasil abu per
 * anak dengan Next Page (4 per halaman).
 */
export function AskTurnView(props: {
  turn: AskTurn;
  onPickChild: (c: any) => void;
}) {
  const [page, setPage] = createSignal(0);
  const kids = (): any[] => props.turn.answer?.children ?? [];
  const perPage = 4;
  const pages = () => Math.max(1, Math.ceil(kids().length / perPage));
  const pageKids = () => kids().slice(page() * perPage, (page() + 1) * perPage);
  const isEmptyAnswer = () => props.turn.answer?.intent === "fallback";

  return (
    <article
      class="agent-ask-turn"
      classList={{
        "agent-ask-turn--loading": props.turn.loading,
        "agent-ask-turn--empty": isEmptyAnswer() && !props.turn.loading,
      }}
      data-ask-turn={props.turn.id}
    >
      <p class="agent-ask-q">{`Kamu bertanya: “${props.turn.question}”`}</p>
      <Show
        when={props.turn.loading}
        fallback={
          <Show
            when={props.turn.error}
            fallback={
              <Show when={props.turn.answer}>
                {(a) => {
                  const ans = a();
                  return ans.intent === "fallback" ? (
                    <div class="agent-ask-empty">
                      <img
                        class="agent-ask-empty-img mascot-bob"
                        src={mascotSad}
                        alt="Maskot Melati sedih"
                        width="190"
                        height="210"
                      />
                      <h3>{ans.title}</h3>
                      {ans.lines.map((line, i) => (
                        <p
                          class="agent-ask-line"
                          style={{ "animation-delay": `${i * 60}ms` }}
                        >
                          {line}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <>
                      <h3>
                        {ans.intent === "child" && ans.children?.[0] ? (
                          <button
                            type="button"
                            class="agent-ask-title-btn"
                            title="Buka biodata"
                            onClick={() => props.onPickChild(ans.children[0])}
                          >
                            {ans.title}
                          </button>
                        ) : (
                          ans.title
                        )}
                      </h3>
                      {ans.lines.map((line, i) => (
                        <p
                          class="agent-ask-line"
                          style={{ "animation-delay": `${i * 60}ms` }}
                        >
                          {line}
                        </p>
                      ))}
                      {/* Jawaban satu anak: judulnya yang bisa diklik —
                          baris hasil di bawahnya akan menduplikasi anak
                          yang sama, jadi tidak digambar untuk intent child. */}
                      <Show when={ans.intent !== "child" && kids().length > 0}>
                        <div class="agent-ask-result-rows">
                          {pageKids().map((c: any) => (
                            <button
                              type="button"
                              class="agent-result-row"
                              onClick={() => props.onPickChild(c)}
                            >
                              <span class="agent-result-row-avatar">
                                <BabyAvatar child={c} size={44} />
                              </span>
                              <span class="agent-result-text">
                                <span class="agent-result-title">
                                  {childDisplayName(c)}
                                </span>
                                <span class="agent-result-sub">
                                  {childRowSub(c)}
                                </span>
                              </span>
                            </button>
                          ))}
                        </div>
                        <Show when={pages() > 1}>
                          <div class="agent-ask-pager">
                            <span class="agent-ask-pager-label">
                              Halaman {page() + 1} dari {pages()}
                            </span>
                            <button
                              type="button"
                              class="agent-ask-next"
                              onClick={() => setPage((p) => (p + 1) % pages())}
                            >
                              Next Page →
                            </button>
                          </div>
                        </Show>
                      </Show>
                    </>
                  );
                }}
              </Show>
            }
          >
            <p class="agent-ask-error">{props.turn.error}</p>
          </Show>
        }
      >
        <div class="agent-ask-loading">
          <img
            class="agent-ask-loading-img mascot-bob"
            src={mascotLoading}
            alt="Maskot Melati menunggu"
            width="200"
            height="200"
          />
          <p class="agent-ask-loading-text">
            Sabar ya, Melati lagi nyari informasi lengkapnya…
          </p>
        </div>
      </Show>
    </article>
  );
}

/** Utas kartu tanya-jawab: tampil selama ada giliran yang diajukan. */
export function AskThread(props: {
  turns: Accessor<AskTurn[]>;
  onPickChild: (c: any) => void;
}) {
  return (
    <Show when={props.turns().length > 0}>
      <div class="agent-ask-thread">
        {props.turns().map((turn) => (
          <AskTurnView turn={turn} onPickChild={props.onPickChild} />
        ))}
      </div>
    </Show>
  );
}
