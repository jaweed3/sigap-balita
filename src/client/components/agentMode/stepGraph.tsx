import { For, Show } from "solid-js";
import type { Accessor } from "solid-js";
import mascotAsking from "@client/assets/mascot-asking.webp";
import mascotCharming from "@client/assets/mascot-charming.webp";

/**
 * Fase progres "Tanya ke Melati" (graph langkah di Mode Agen):
 * 0 diam · 1 mencari · 2 memanggil sumber data (tool) · 3 menyusun
 * jawaban · 4 selesai. Digerakkan lifecycle request /agent/ask di
 * useAskSession — bukan animasi pura-pura: fase 1–2 selama request
 * berjalan, fase 3 sesudah respons diterima, fase 4 saat jawaban tampil.
 */
export type AgentPhase = 0 | 1 | 2 | 3 | 4;

const STEP_LABELS = ["Mencari", "Tool", "Menyusun", "Hasil"] as const;
const STEP_PHRASES = [
  "Sebentar ya, biar Melati cari dulu namanya…",
  "Melati lagi manggil tool yang cocok…",
  "Melati lagi nyusun jawaban yang pas…",
  "Aha! Melati dapat hasilnya!",
] as const;

type StepState = "done" | "active" | "todo";

function stateOf(phase: AgentPhase, no: number): StepState {
  if (phase === 4 || no < phase) return "done";
  return no === phase ? "active" : "todo";
}

/** Graph langkah Melati: stepper horizontal + 4 kartu sejajar di bawahnya. */
export function StepGraph(props: {
  phase: Accessor<AgentPhase>;
  sources: Accessor<string[]>;
  resultTitle: Accessor<string | null>;
}) {
  const state = (no: number) => stateOf(props.phase(), no);
  const progressPct = () => {
    const p = props.phase();
    return p === 4 ? 100 : Math.max(0, ((p - 1) / 3) * 100);
  };
  const headline = () => {
    const p = props.phase();
    return p === 4
      ? STEP_PHRASES[3]
      : p >= 1
        ? STEP_PHRASES[p - 1]
        : "Melati siap membantu";
  };

  return (
    <section
      class="agent-steps"
      classList={{ "is-done-all": props.phase() === 4 }}
      aria-label="Langkah Melati"
    >
      <div class="agent-steps-head">
        <Show
          when={props.phase() === 4}
          fallback={
            <img
              class="agent-steps-mascot mascot-bob"
              src={mascotAsking}
              alt="Maskot Melati sedang mencari"
              width="84"
              height="84"
            />
          }
        >
          <img
            class="agent-steps-mascot"
            src={mascotCharming}
            alt="Maskot Melati mendapat hasil"
            width="84"
            height="84"
          />
        </Show>
        <p class="agent-steps-headline" role="status" aria-live="polite">
          {headline()}
        </p>
      </div>

      <ol class="agent-steps-track">
        <span class="agent-steps-railwrap" aria-hidden="true">
          <span class="agent-steps-rail" />
          <span
            class="agent-steps-progress"
            style={{ width: `${progressPct()}%` }}
          />
        </span>
        {[1, 2, 3, 4].map((no) => (
          <li class={`agent-steps-node is-${state(no)}`}>
            <span class="agent-steps-node-dot">
              {state(no) === "done" ? "✓" : no}
            </span>
            <span class="agent-steps-node-label">{STEP_LABELS[no - 1]}</span>
          </li>
        ))}
      </ol>

      <div class="agent-steps-cards">
        {/* 1 · Mencari */}
        <article class={`agent-steps-card is-${state(1)}`}>
          <p class="agent-steps-phrase">{STEP_PHRASES[0]}</p>
          <p class="agent-steps-detail">Memindai register posyandu…</p>
          <div class="agent-steps-skel" aria-hidden="true">
            <span style={{ width: "82%" }} />
            <span style={{ width: "58%" }} />
            <span style={{ width: "70%" }} />
          </div>
        </article>

        {/* 2 · Tool / sumber data */}
        <article class={`agent-steps-card is-${state(2)}`}>
          <p class="agent-steps-phrase">{STEP_PHRASES[1]}</p>
          <Show
            when={props.sources().length > 0}
            fallback={
              <p class="agent-steps-detail">
                {props.phase() >= 4
                  ? "Dijawab langsung, tanpa sumber data khusus."
                  : "Memanggil sumber data…"}
              </p>
            }
          >
            <ul class="agent-steps-chips">
              <For each={props.sources()}>
                {(src, i) => (
                  <li
                    class="agent-steps-chip"
                    classList={{ "is-done": props.phase() >= 3 }}
                    style={{ "animation-delay": `${i() * 90}ms` }}
                  >
                    {props.phase() >= 3 ? "✓" : "●"} {src}
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </article>

        {/* 3 · Menyusun */}
        <article class={`agent-steps-card is-${state(3)}`}>
          <p class="agent-steps-phrase">{STEP_PHRASES[2]}</p>
          <p class="agent-steps-detail">Memilah & mengurutkan hasil…</p>
          <div class="agent-steps-funnel" aria-hidden="true">
            <span
              class="agent-steps-bar is-wide"
              classList={{ "is-on": props.phase() >= 3 }}
            />
            <span
              class="agent-steps-bar is-mid"
              classList={{ "is-on": props.phase() >= 3 }}
            />
            <span
              class="agent-steps-bar is-one"
              classList={{ "is-on": props.phase() >= 3 }}
            />
          </div>
        </article>

        {/* 4 · Hasil */}
        <article class={`agent-steps-card is-${state(4)}`}>
          <p class="agent-steps-phrase">{STEP_PHRASES[3]}</p>
          <Show
            when={props.resultTitle()}
            fallback={<p class="agent-steps-detail">Menunggu giliran…</p>}
          >
            {(title) => (
              <p class="agent-steps-result">
                <strong>{title()}</strong>
                <span>Jawaban Melati ada di bawah ini.</span>
              </p>
            )}
          </Show>
        </article>
      </div>
    </section>
  );
}
