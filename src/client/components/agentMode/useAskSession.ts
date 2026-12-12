import { createSignal } from "solid-js";
import { api, unwrap } from "../../api";
import { playError, playSuccess } from "../../lib/sfx";
import type { AskTurn } from "./askTurn";
import { prefersReducedMotion } from "./helpers";

/** Giliran "Tanya ke Melati" (pertanyaan bebas → POST /api/agent/ask). */
export function createAskSession(opts: { onAskStart: () => void }) {
  const [turns, setTurns] = createSignal<AskTurn[]>([]);
  let turnSeq = 0;

  async function askMelati(raw: string) {
    const q = raw.trim();
    if (!q) return;
    // Satu hasil pencarian terkini saja (seperti frame "search page"):
    // pengajuan baru menggantikan kartu sebelumnya — hasil gagal lama
    // ter-flush, tidak menumpuk di bawah hasil yang benar.
    const id = ++turnSeq;
    setTurns([{ id, question: q, loading: true }]);
    opts.onAskStart();
    try {
      const res = await unwrap(
        (api.api as any).agent.ask.post({ question: q }) as any,
      );
      // Bunyi hasil pencarian: ketemu = chime naik, tidak ketemu = turun lembut.
      if (res?.intent === "fallback") playError();
      else playSuccess();
      setTurns((t) =>
        t.map((x) => (x.id === id ? { ...x, loading: false, answer: res } : x)),
      );
    } catch {
      playError();
      setTurns((t) =>
        t.map((x) =>
          x.id === id
            ? {
                ...x,
                loading: false,
                error:
                  "Maaf, Melati tidak bisa menjawab sekarang. Coba lagi ya.",
              }
            : x,
        ),
      );
    }
    requestAnimationFrame(() => {
      document.querySelector(`[data-ask-turn="${id}"]`)?.scrollIntoView({
        block: "nearest",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    });
  }

  function reset() {
    setTurns([]);
  }

  return { turns, askMelati, reset };
}
