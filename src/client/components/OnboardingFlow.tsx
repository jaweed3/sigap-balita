import {
  createEffect,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import type { Role } from "../../shared/types";
import { playSlide } from "../lib/sfx";
import { IconPause, IconPlay } from "./Icons";
import { BIDAN_STEPS, KADER_STEPS } from "./onboardingSteps";

export default function OnboardingFlow(props: {
  role: Role;
  canClose?: boolean;
  onFinish: () => void;
}) {
  const [idx, setIdx] = createSignal(0);
  const steps = () => (props.role === "BIDAN" ? BIDAN_STEPS : KADER_STEPS);
  const current = () => steps()[idx()] ?? steps()[0];
  const isLast = () => idx() >= steps().length - 1;

  // ── Voice-over Melati per step (file di public/audio/onboarding/) ──
  // Tersimpan sebagai preferensi; tombol pojok menjeda/menyalakan suara.
  // File yang belum ada (belum direkam) gagal diam-diam — teks tetap jalan.
  const VOICE_KEY = "sigap_voice_enabled";
  let initialVoiceOn = true;
  try {
    initialVoiceOn = localStorage.getItem(VOICE_KEY) !== "0";
  } catch {}
  const [voiceOn, setVoiceOn] = createSignal(initialVoiceOn);
  const [playing, setPlaying] = createSignal(false);
  let audioEl: HTMLAudioElement | undefined;

  createEffect(() => {
    const src = current().audio;
    const on = voiceOn();
    if (!audioEl) return;
    audioEl.src = src;
    audioEl.load();
    setPlaying(false);
    if (on) void audioEl.play().catch(() => {});
  });

  function toggleVoice() {
    if (!audioEl) return;
    if (playing()) {
      setVoiceOn(false);
      try {
        localStorage.setItem(VOICE_KEY, "0");
      } catch {}
      audioEl.pause();
      return;
    }
    setVoiceOn(true);
    try {
      localStorage.setItem(VOICE_KEY, "1");
    } catch {}
    if (audioEl.ended) audioEl.currentTime = 0;
    void audioEl.play().catch(() => {});
  }

  onCleanup(() => audioEl?.pause());

  function done() {
    audioEl?.pause();
    setIdx(0);
    props.onFinish();
  }

  function next() {
    if (isLast()) return done();
    setIdx((n) => n + 1);
    playSlide();
  }

  function prev() {
    if (idx() <= 0) return;
    setIdx((n) => n - 1);
    playSlide();
  }

  // Navigasi slide lewat keyboard: → lanjut (slide terakhir = selesai), ← kembali.
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      )
        return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      } else if (e.key === "Escape") {
        e.preventDefault();
        done();
      }
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  return (
    <main class="onboard-page">
      {/* Pure onboarding: tanpa logo/brand di pojok — pojok kanan hanya
          tombol suara Melati (+ Tutup Panduan bila dibuka dari sidebar) */}
      <audio
        ref={(el) => (audioEl = el)}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <header class="onboard-topbar" style={{ "justify-content": "flex-end" }}>
        <button
          type="button"
          class="onboard-voice-btn"
          aria-label={playing() ? "Jeda suara Melati" : "Putar suara Melati"}
          title={playing() ? "Jeda suara" : "Putar suara Melati"}
          onClick={toggleVoice}
        >
          <Show when={playing()} fallback={<IconPlay />}>
            <IconPause />
          </Show>
        </button>
        <Show when={props.canClose}>
          <button type="button" class="btn btn-outline btn-sm" onClick={done}>
            Tutup Panduan
          </button>
        </Show>
      </header>

      <section class="onboard-stage">
        <div class="onboard-art">
          <img src={current().img} alt={current().title} class="mascot-img" />
        </div>

        <div class="onboard-copy">
          <div class="onboard-tag">{current().tag}</div>
          <h1>{current().title}</h1>
          <p class="onboard-desc">{current().desc}</p>
        </div>
      </section>

      <footer class="onboard-footer">
        <div class="onboard-dots" aria-label="Progres onboarding">
          <For each={steps()}>
            {(_, i) => (
              <button
                type="button"
                class={`onboard-dot ${i() === idx() ? "active" : ""}`}
                aria-label={`Halaman ${i() + 1}`}
                onClick={() => {
                  setIdx(i());
                  playSlide();
                }}
              />
            )}
          </For>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <Show when={!isLast()}>
            <button type="button" class="btn btn-outline" onClick={done}>
              Lewati
            </button>
          </Show>
          <Show when={idx() > 0}>
            <button type="button" class="btn btn-outline" onClick={prev}>
              Kembali
            </button>
          </Show>
          <button type="button" class="btn" onClick={next}>
            {isLast() ? (current().cta ?? "Masuk ke Dashboard") : "Lanjut"}
          </button>
        </div>
      </footer>
    </main>
  );
}
