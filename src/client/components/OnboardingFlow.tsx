import {
  createEffect,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import type { Role } from "@shared/types";
import { playSlide } from "@client/lib/sfx";
import { IconPause, IconPlay } from "@client/components/Icons";
import { BIDAN_STEPS, KADER_STEPS } from "@client/components/onboardingSteps";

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
  // Default mati (UNIDA-519): suara hanya bila pernah dinyalakan sendiri.
  let initialVoiceOn = false;
  try {
    initialVoiceOn = localStorage.getItem(VOICE_KEY) === "1";
  } catch {}
  const [voiceOn, setVoiceOn] = createSignal(initialVoiceOn);
  const [playing, setPlaying] = createSignal(false);
  let audioEl: HTMLAudioElement | undefined;

  // ── Prefetch voice-over step berikutnya di background ──
  // Diunduh diam-diam saat browser idle supaya pindah slide langsung
  // berbunyi tanpa jeda loading. Elemen lepas ditahan di array ini agar
  // unduhannya tidak dibatalkan sebelum selesai, lalu dilepas saat unmount
  // (byte-nya tetap di cache HTTP untuk dipakai <audio> utama).
  const prefetchedSrcs = new Set<string>();
  const prefetchedAudios: HTMLAudioElement[] = [];
  let idleId: number | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;

  function schedulePrefetch() {
    if (idleId !== undefined) cancelIdleCallback(idleId);
    if (idleTimer !== undefined) clearTimeout(idleTimer);
    idleId = undefined;
    idleTimer = undefined;
    const upcoming = steps()
      .slice(idx() + 1)
      .map((s) => s.audio)
      .filter((src) => !prefetchedSrcs.has(src));
    if (upcoming.length === 0) return;
    // Hemat data: koneksi Data Saver hanya mengambil satu step ke depan.
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    const queue = saveData ? upcoming.slice(0, 1) : upcoming;
    const run = () => {
      for (const src of queue) {
        if (prefetchedSrcs.has(src)) continue;
        prefetchedSrcs.add(src);
        const a = new Audio();
        a.preload = "auto";
        a.src = src;
        prefetchedAudios.push(a);
      }
    };
    if ("requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(run, { timeout: 4000 });
    } else {
      idleTimer = setTimeout(run, 1500);
    }
  }

  createEffect(() => {
    void idx();
    void steps();
    // Jangan unduh audio yang tidak akan diputar.
    if (voiceOn()) schedulePrefetch();
  });

  onCleanup(() => {
    if (idleId !== undefined) cancelIdleCallback(idleId);
    if (idleTimer !== undefined) clearTimeout(idleTimer);
    for (const a of prefetchedAudios) {
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
    prefetchedAudios.length = 0;
  });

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
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <header class="onboard-topbar" style={{ "justify-content": "flex-end" }}>
        <button
          type="button"
          class="onboard-voice-btn"
          aria-pressed={voiceOn()}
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
