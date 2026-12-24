import { createSignal } from "solid-js";
import mascotHello from "@client/assets/mascot-hello.webp";
import { HERO_MASCOT_CYCLE } from "@client/features/landing/landingData";

interface LandingHeroProps {
  onTryDemo: () => void;
  stageRef: (el: HTMLDivElement) => void;
}

/** Panggung hero parallax: layer latar, maskot yang bisa diklik, dan headline. */
export default function LandingHero(props: LandingHeroProps) {
  const [leftMascotIdx, setLeftMascotIdx] = createSignal(0);
  const [rightMascotIdx, setRightMascotIdx] = createSignal(1);

  return (
    <section class="lp-hero-wrap">
      <div class="lp-container">
        <div class="lp-hero-card" id="heroStage" ref={props.stageRef}>
          {/* Layer 0: Hillscape Background */}
          <div
            class="lp-p-layer"
            data-scroll-speed="0.18"
            data-mouse-depth="14"
          >
            <img
              src="/assets/hero-hillscape.webp"
              alt="Bukit lumut SigapBalita"
              class="lp-hero-bg-img"
            />
          </div>

          {/* Layer 1: Warm Sunbeam */}
          <div
            class="lp-p-layer lp-hero-sunbeam"
            data-scroll-speed="0.08"
            data-mouse-depth="8"
          />

          {/* Layer 2: Floating Glass Dewdrops */}
          <div
            class="lp-p-layer"
            data-scroll-speed="0.28"
            data-mouse-depth="28"
          >
            <div class="lp-glass-orb lp-glass-orb--1" />
            <div class="lp-glass-orb lp-glass-orb--2" />
            <div class="lp-glass-orb lp-glass-orb--3" />
          </div>

          {/* Layer 3: Two Hero Mascots */}
          <div
            class="lp-p-layer"
            data-scroll-speed="0.12"
            data-mouse-depth="36"
          >
            <button
              type="button"
              class="lp-hero-mascot lp-hero-mascot--left"
              title="Klik untuk ganti ekspresi"
              onClick={() =>
                setLeftMascotIdx((i) => (i + 1) % HERO_MASCOT_CYCLE.length)
              }
            >
              <img
                src={HERO_MASCOT_CYCLE[leftMascotIdx()]}
                alt="Maskot SigapBalita menyapa"
              />
            </button>
            <button
              type="button"
              class="lp-hero-mascot lp-hero-mascot--right"
              title="Klik untuk ganti ekspresi"
              onClick={() =>
                setRightMascotIdx((i) => (i + 1) % HERO_MASCOT_CYCLE.length)
              }
            >
              <img
                src={HERO_MASCOT_CYCLE[rightMascotIdx()]}
                alt="Maskot SigapBalita semangat"
              />
            </button>
          </div>

          <div class="lp-hero-moss-mist" />

          {/* Layer 4: Foreground Leaves */}
          <div
            class="lp-p-layer"
            data-scroll-speed="0.36"
            data-mouse-depth="54"
            style="z-index: 6;"
          >
            <svg
              class="lp-floating-leaf lp-floating-leaf--1"
              viewBox="0 0 32 32"
              fill="none"
            >
              <path
                d="M4 26C4 12 14 4 28 4C28 18 20 28 4 26Z"
                fill="#7DA856"
                fill-opacity="0.85"
              />
            </svg>
            <svg
              class="lp-floating-leaf lp-floating-leaf--2"
              viewBox="0 0 32 32"
              fill="none"
            >
              <path
                d="M4 26C4 12 14 4 28 4C28 18 20 28 4 26Z"
                fill="#95BD6C"
                fill-opacity="0.8"
              />
            </svg>
            <svg
              class="lp-floating-leaf lp-floating-leaf--3"
              viewBox="0 0 32 32"
              fill="none"
            >
              <path
                d="M4 26C4 12 14 4 28 4C28 18 20 28 4 26Z"
                fill="#638E3E"
                fill-opacity="0.75"
              />
            </svg>
          </div>

          {/* Layer 5: Hero Copy */}
          <div class="lp-hero-content">
            <div
              class="lp-brand-mark"
              style="margin-bottom: 16px;"
              aria-hidden="true"
            >
              <img src={mascotHello} alt="" class="lp-brand-mark-img" />
            </div>
            <h1 class="lp-hero-title">
              Anak yang Perlu Dikunjungi,
              <br />
              <em>Ditemukan Lebih Awal</em>
            </h1>
            <p class="lp-hero-subtitle">
              SigapBalita membantu bidan dan kader posyandu menemukan anak yang
              perlu kunjungan rumah lebih awal, cukup dari catatan timbangannya
              setiap bulan.
            </p>
            <div class="lp-hero-actions">
              <button
                type="button"
                class="lp-btn-pill"
                onClick={props.onTryDemo}
              >
                Coba Dulu
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
