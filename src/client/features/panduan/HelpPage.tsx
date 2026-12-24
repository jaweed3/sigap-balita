import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import type { Role } from "@shared/types";
import { playSlide } from "@client/lib/sfx";
import { HELP_TOPICS } from "@client/features/panduan/helpTopics";
import mascotHello from "@client/assets/mascot-hello.webp"; // melambai — maskot hub Panduan

/**
 * Halaman Panduan: hub (maskot kiri, lane topik di kanan). Memilih lane
 * membuka slide demi slide DI DALAM lane itu saja — selesai/keluar kembali
 * ke hub, lane lain selalu mulai dari slide 1. Tidak ada sambungan antar-
 * topik. Tur pengantar pertama login tetap berdiri sendiri.
 */
export default function HelpPage(props: {
  role: Role;
  onReplayTour?: () => void;
}) {
  const [activeId, setActiveId] = createSignal<string | null>(null);
  const [slideIdx, setSlideIdx] = createSignal(0);

  const activeTopic = () =>
    HELP_TOPICS.find((t) => t.id === activeId()) ?? null;
  const slides = () => activeTopic()?.slides ?? [];
  const slide = () => slides()[slideIdx()] ?? null;
  const isLastSlide = () => slideIdx() >= slides().length - 1;

  function openTopic(id: string) {
    setActiveId(id);
    setSlideIdx(0);
    playSlide();
  }

  function exitToHub() {
    setActiveId(null);
    setSlideIdx(0);
    playSlide();
  }

  function nextSlide() {
    if (isLastSlide()) exitToHub();
    else {
      setSlideIdx((n) => n + 1);
      playSlide();
    }
  }

  function prevSlide() {
    if (slideIdx() > 0) {
      setSlideIdx((n) => n - 1);
      playSlide();
    }
  }

  function goToSlide(i: number) {
    setSlideIdx(i);
    playSlide();
  }

  // Navigasi slide lewat keyboard, sama seperti onboarding: → lanjut, ← kembali.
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
      if (!activeTopic()) return;
      if (e.key === "ArrowRight") nextSlide();
      else if (e.key === "ArrowLeft") prevSlide();
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  return (
    <Show
      when={activeTopic() && slide()}
      fallback={
        <div class="help-hub">
          <div class="help-hub-art">
            <img
              src={mascotHello}
              alt="Maskot SigapBalita melambai"
              class="mascot-img"
            />
            <Show when={props.onReplayTour}>
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={() => props.onReplayTour?.()}
              >
                Putar ulang tur pengantar
              </button>
            </Show>
          </div>

          <div class="help-topic-list">
            <For each={HELP_TOPICS}>
              {(topic, i) => (
                <button
                  type="button"
                  class="help-topic-row"
                  onClick={() => openTopic(topic.id)}
                >
                  <span class="help-num num">{i() + 1}</span>
                  <span class="help-topic-row-text">
                    <span class="help-topic-row-title">{topic.title}</span>
                    <span class="small muted">
                      {topic.desc}
                      {i() === 0 ? " Mulai dari sini." : ""}
                    </span>
                  </span>
                  <span class="help-topic-row-arrow" aria-hidden="true">
                    →
                  </span>
                </button>
              )}
            </For>
          </div>
        </div>
      }
    >
      <div>
        <div class="help-slide-top">
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={exitToHub}
          >
            ← Semua topik
          </button>
          <span class="small muted num">
            Slide {slideIdx() + 1} dari {slides().length}
          </span>
        </div>

        <section class="panel help-slide">
          <div class="help-slide-stage">
            <div class="help-slide-art">
              <img
                src={activeTopic()?.img}
                alt={activeTopic()?.imgAlt}
                class="mascot-img"
              />
            </div>
            <div class="help-slide-copy">
              <div class="onboard-tag">
                {activeTopic()?.title} · {activeTopic()?.audience}
              </div>
              <h2 class="help-topic-title">{slide()?.heading}</h2>
              <Show when={slide()}>
                {(s) => <Dynamic component={s().Body} role={props.role} />}
              </Show>
            </div>
          </div>
        </section>

        <footer class="onboard-footer help-slide-footer">
          <div class="onboard-dots" aria-label="Slide dalam topik ini">
            <For each={slides()}>
              {(_, i) => (
                <button
                  type="button"
                  class={`onboard-dot ${i() === slideIdx() ? "active" : ""}`}
                  aria-label={`Slide ${i() + 1}`}
                  onClick={() => goToSlide(i())}
                />
              )}
            </For>
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <Show when={slideIdx() > 0}>
              <button type="button" class="btn btn-outline" onClick={prevSlide}>
                Kembali
              </button>
            </Show>
            <button type="button" class="btn" onClick={nextSlide}>
              {isLastSlide() ? "Selesai · Kembali ke Panduan" : "Lanjut"}
            </button>
          </div>
        </footer>
      </div>
    </Show>
  );
}
