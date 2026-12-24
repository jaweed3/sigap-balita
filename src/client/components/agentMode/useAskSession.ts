import { createSignal } from "solid-js";
import { api, unwrap } from "@client/api";
import { playError, playStep, playSuccess } from "@client/lib/sfx";
import type { AskTurn } from "@client/components/agentMode/askTurn";
import type { AgentPhase } from "@client/components/agentMode/stepGraph";
import { prefersReducedMotion } from "@client/components/agentMode/helpers";

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Giliran "Tanya ke Melati" + fase graph langkah (StepGraph):
 * 1 mencari (request berjalan) → 2 tool (sumber data dipanggil) →
 * 3 menyusun (respons diterima, jawaban dirangkai tampil) → 4 hasil.
 * Efek suara per transisi fase lewat sfx (playStep). Durasi minimum
 * per fase dihormati agar tiap langkah sempat terlihat; dimatikan
 * pada prefers-reduced-motion.
 */
export function createAskSession(opts: { onAskStart: () => void }) {
  const [turns, setTurns] = createSignal<AskTurn[]>([]);
  const [phase, setPhase] = createSignal<AgentPhase>(0);
  const [sources, setSources] = createSignal<string[]>([]);
  const [resultTitle, setResultTitle] = createSignal<string | null>(null);
  let turnSeq = 0;
  let step2Timer: ReturnType<typeof setTimeout> | null = null;

  const clearStep2 = () => {
    if (step2Timer) clearTimeout(step2Timer);
    step2Timer = null;
  };

  async function askMelati(raw: string) {
    const q = raw.trim();
    if (!q) return;
    // Satu hasil pencarian terkini saja (seperti frame "search page"):
    // pengajuan baru menggantikan kartu sebelumnya — hasil gagal lama
    // ter-flush, tidak menumpuk di bawah hasil yang benar.
    const id = ++turnSeq;
    clearStep2();
    setTurns([{ id, question: q, loading: true }]);
    setSources([]);
    setResultTitle(null);
    setPhase(1);
    playStep(1);
    opts.onAskStart();
    const reduced = prefersReducedMotion();
    const startedAt = Date.now();
    step2Timer = setTimeout(
      () => {
        if (turnSeq !== id) return;
        setPhase(2);
        playStep(2);
      },
      reduced ? 0 : 550,
    );
    try {
      const res = await unwrap(
        (api.api as any).agent.ask.post({ question: q }) as any,
      );
      clearStep2();
      if (turnSeq !== id) return;
      // Respons bisa tiba sebelum timer fase 2 — naikkan ke fase 2 dulu
      // supaya langkah tool tetap tampil, bukan langsung lompat ke 3.
      if (phase() === 1) {
        setPhase(2);
        playStep(2);
      }
      // Hormati durasi minimum fase 1+2 agar graph terbaca sebagai langkah.
      if (!reduced) {
        const elapsed = Date.now() - startedAt;
        if (elapsed < 1150) await delay(1150 - elapsed);
      }
      if (turnSeq !== id) return;
      setSources(res?.sources ?? []);
      setResultTitle(res?.title ?? null);
      setPhase(3);
      playStep(3);
      if (!reduced) await delay(750);
      if (turnSeq !== id) return;
      // Bunyi hasil: ketemu = chime naik, tidak ketemu = turun lembut.
      if (res?.intent === "fallback") playError();
      else playSuccess();
      setTurns((t) =>
        t.map((x) => (x.id === id ? { ...x, loading: false, answer: res } : x)),
      );
      setPhase(4);
    } catch {
      clearStep2();
      if (turnSeq !== id) return;
      playError();
      setPhase(4);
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
      if (turnSeq !== id) return;
      document.querySelector(`[data-ask-turn="${id}"]`)?.scrollIntoView({
        block: "nearest",
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    });
  }

  function reset() {
    turnSeq++;
    clearStep2();
    setTurns([]);
    setPhase(0);
    setSources([]);
    setResultTitle(null);
  }

  return { turns, phase, sources, resultTitle, askMelati, reset };
}
