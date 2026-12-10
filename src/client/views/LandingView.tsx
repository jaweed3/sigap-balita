import { createSignal, For, onCleanup, onMount } from "solid-js";
import mascotHello from "../assets/mascot-hello.png";
import mascotExcited from "../assets/mascot-excited.png";
import mascotCalm from "../assets/mascot-calm.png";
import mascotAsking from "../assets/mascot-asking.png";
import mascotLetsgoo from "../assets/mascot-letsgoo.png";
import mascotCharming from "../assets/mascot-charming.png";
import mascotWonder from "../assets/mascot-wonder.png";
import mascotCook from "../assets/mascot-cook.png";
import mascotHaha from "../assets/mascot-haha.png";
import mascotBlushing from "../assets/mascot-blushing.png";
import female1 from "../assets/female1.png";
import female2 from "../assets/female2.png";
import male1 from "../assets/male1.png";
import male2 from "../assets/male2.png";
import "../landing.css";

interface ScrollyStepData {
  numLabel: string;
  shortTitle: string;
  shortDesc: string;
  stageTitle: string;
  stageDesc: string;
  caption: string;
  img: string;
  bg: string;
}

const SCROLLY_STEPS: ScrollyStepData[] = [
  {
    numLabel: "Langkah 01 · Bidan",
    shortTitle: "Impor & Sapa Data",
    shortDesc:
      "Bidan mengimpor catatan penimbangan bulanan Posyandu tanpa perlu input ulang manual.",
    stageTitle: "1. Impor & Sapa Data",
    stageDesc:
      "Catatan timbang balita dari register Posyandu langsung dirapikan agar siap dipindai.",
    caption: "42 balita terbaca dari Posyandu Melati 04",
    img: mascotHello,
    bg: "linear-gradient(180deg, #F5F7F1 0%, #E3ECD8 100%)",
  },
  {
    numLabel: "Langkah 02 · Co-Pilot",
    shortTitle: "Pindai Anomali Layanan",
    shortDesc:
      "Setiap tanda—absen timbang, berat tidak naik, atau imunisasi tertinggal—selalu disertai alasannya.",
    stageTitle: "2. Pindai Anomali Layanan",
    stageDesc:
      "Agen menandai balita yang terlewat layanannya beserta bukti dari catatan penimbangan.",
    caption: "9 anak bertanda prioritas dengan alasan jelas",
    img: mascotAsking,
    bg: "linear-gradient(180deg, #F7F5EE 0%, #EAE7D3 100%)",
  },
  {
    numLabel: "Langkah 03 · Human-in-the-Loop",
    shortTitle: "Gerbang Persetujuan Bidan",
    shortDesc:
      "Agen hanya mengusulkan. Keputusan klinis dan prioritas kunjungan tetap di tangan bidan.",
    stageTitle: "3. Gerbang Persetujuan Bidan",
    stageDesc:
      "Bidan meninjau antrean usulan, menyetujui kunjungan, menunda, atau menentukan kandidat rujukan.",
    caption: "7 kunjungan disetujui · 2 ditunda untuk observasi",
    img: mascotCalm,
    bg: "linear-gradient(180deg, #F2F6F4 0%, #DCE8E0 100%)",
  },
  {
    numLabel: "Langkah 04 · Kader Lapangan",
    shortTitle: "Kader Turun ke RT",
    shortDesc:
      "Antarmuka kader ringkas untuk lapangan: buka brief keluarga, tandai panduan SAJI, dan kirim hasil.",
    stageTitle: "4. Kader Turun ke RT",
    stageDesc:
      "Kader menerima daftar tugas per RT lengkap dengan checklist SAJI dan mencatat hasil dalam tiga ketukan.",
    caption: "3 RT aktif · Checklist SAJI siap dipakai",
    img: mascotLetsgoo,
    bg: "linear-gradient(180deg, #F3F8EE 0%, #D9E9CB 100%)",
  },
  {
    numLabel: "Langkah 05 · Penutupan Siklus",
    shortTitle: "Evaluasi & Siklus Tertutup",
    shortDesc:
      "Semua catatan kembali ke register bidan, menutup loop sebelum jadwal Posyandu bulan berikutnya.",
    stageTitle: "5. Evaluasi & Siklus Tertutup",
    stageDesc:
      "Bidan mengevaluasi hasil kunjungan, mengekspor laporan, dan menyiapkan pesan tindak lanjut ke orang tua.",
    caption: "Siklus bulan ini selesai · 100% loop tertutup",
    img: mascotCharming,
    bg: "linear-gradient(180deg, #F8F5F0 0%, #E7EBD8 100%)",
  },
];

const HERO_MASCOT_CYCLE = [
  mascotHello,
  mascotExcited,
  mascotCalm,
  mascotLetsgoo,
  mascotHaha,
  mascotCharming,
  mascotBlushing,
  mascotWonder,
];

export default function LandingView(props: { onTryDemo: () => void }) {
  const [activeStep, setActiveStep] = createSignal(0);
  const [leftMascotIdx, setLeftMascotIdx] = createSignal(0);
  const [rightMascotIdx, setRightMascotIdx] = createSignal(1);

  let rootRef: HTMLDivElement | undefined;
  let heroStageRef: HTMLDivElement | undefined;
  let scrollyGridRef: HTMLDivElement | undefined;
  let stageOrbARef: HTMLDivElement | undefined;
  let stageOrbBRef: HTMLDivElement | undefined;
  const stepRefs: HTMLElement[] = [];

  onMount(() => {
    // 1. Multi-layer Mouse + Scroll Parallax inside Hero
    const layers = heroStageRef
      ? Array.from(heroStageRef.querySelectorAll<HTMLElement>(".lp-p-layer"))
      : [];
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const onMouseMove = (e: MouseEvent) => {
      if (!heroStageRef) return;
      const rect = heroStageRef.getBoundingClientRect();
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };

    const onMouseLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const tickParallax = () => {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      const scrollY = window.scrollY;

      for (const layer of layers) {
        const mDepth = parseFloat(layer.dataset.mouseDepth || "0");
        const sSpeed = parseFloat(layer.dataset.scrollSpeed || "0");
        const tx = -curX * mDepth;
        const ty = -curY * (mDepth * 0.65) + scrollY * sSpeed;
        layer.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;
      }
      rafId = requestAnimationFrame(tickParallax);
    };

    heroStageRef?.addEventListener("mousemove", onMouseMove);
    heroStageRef?.addEventListener("mouseleave", onMouseLeave);
    rafId = requestAnimationFrame(tickParallax);

    // 2. Scroll Reveal Observer
    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.14 }
    );
    rootRef?.querySelectorAll(".lp-reveal").forEach((el) => revealObserver.observe(el));

    // 3. Sticky Scrollytelling proximity tracker
    const updateScrollyFromScroll = () => {
      const triggerY = window.innerHeight * 0.44;
      let closestIdx = 0;
      let closestDist = Infinity;

      for (let i = 0; i < stepRefs.length; i++) {
        const el = stepRefs[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const centerY = rect.top + rect.height * 0.5;
        const dist = Math.abs(centerY - triggerY);
        if (dist < closestDist) {
          closestDist = dist;
          closestIdx = i;
        }
      }
      setActiveStep(closestIdx);

      if (scrollyGridRef && stageOrbARef && stageOrbBRef) {
        const gridRect = scrollyGridRef.getBoundingClientRect();
        const progress = Math.min(
          1,
          Math.max(0, -gridRect.top / Math.max(1, gridRect.height - window.innerHeight))
        );
        const shift = (progress - 0.5) * 34;
        stageOrbARef.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
        stageOrbBRef.style.transform = `translate3d(0, ${(-shift * 1.3).toFixed(1)}px, 0)`;
      }
    };

    updateScrollyFromScroll();
    window.addEventListener("scroll", updateScrollyFromScroll, { passive: true });
    window.addEventListener("resize", updateScrollyFromScroll, { passive: true });

    onCleanup(() => {
      cancelAnimationFrame(rafId);
      heroStageRef?.removeEventListener("mousemove", onMouseMove);
      heroStageRef?.removeEventListener("mouseleave", onMouseLeave);
      revealObserver.disconnect();
      window.removeEventListener("scroll", updateScrollyFromScroll);
      window.removeEventListener("resize", updateScrollyFromScroll);
    });
  });

  const currentStep = () => SCROLLY_STEPS[activeStep()] ?? SCROLLY_STEPS[0];

  return (
    <div class="landing-page" ref={rootRef}>
      {/* NAVBAR */}
      <header class="lp-navbar">
        <div class="lp-container lp-navbar-inner">
          <a href="#" class="lp-brand">
            <span class="lp-brand-mark" aria-hidden="true">
              <img src={mascotHello} alt="" class="lp-brand-mark-img" />
            </span>
            SigapBalita
          </a>

          <ul class="lp-nav-links">
            <li><a href="#tentang">Tentang</a></li>
            <li><a href="#bento">Keunggulan</a></li>
            <li><a href="#alur">Alur Siklus</a></li>
          </ul>

          <button type="button" class="lp-btn-pill" onClick={props.onTryDemo}>
            Coba Dulu
          </button>
        </div>
      </header>

      {/* HERO PARALLAX STAGE */}
      <section class="lp-hero-wrap">
        <div class="lp-container">
          <div class="lp-hero-card" id="heroStage" ref={heroStageRef}>
            {/* Layer 0: Hillscape Background */}
            <div class="lp-p-layer" data-scroll-speed="0.18" data-mouse-depth="14">
              <img
                src="/assets/hero-hillscape.png"
                alt="Bukit lumut SigapBalita"
                class="lp-hero-bg-img"
              />
            </div>

            {/* Layer 1: Warm Sunbeam */}
            <div class="lp-p-layer lp-hero-sunbeam" data-scroll-speed="0.08" data-mouse-depth="8" />

            {/* Layer 2: Floating Glass Dewdrops */}
            <div class="lp-p-layer" data-scroll-speed="0.28" data-mouse-depth="28">
              <div class="lp-glass-orb lp-glass-orb--1" />
              <div class="lp-glass-orb lp-glass-orb--2" />
              <div class="lp-glass-orb lp-glass-orb--3" />
            </div>

            {/* Layer 3: Two Hero Mascots */}
            <div class="lp-p-layer" data-scroll-speed="0.12" data-mouse-depth="36">
              <button
                type="button"
                class="lp-hero-mascot lp-hero-mascot--left"
                title="Klik untuk ganti ekspresi"
                onClick={() => setLeftMascotIdx((i) => (i + 1) % HERO_MASCOT_CYCLE.length)}
              >
                <img src={HERO_MASCOT_CYCLE[leftMascotIdx()]} alt="Maskot SigapBalita menyapa" />
              </button>
              <button
                type="button"
                class="lp-hero-mascot lp-hero-mascot--right"
                title="Klik untuk ganti ekspresi"
                onClick={() => setRightMascotIdx((i) => (i + 1) % HERO_MASCOT_CYCLE.length)}
              >
                <img src={HERO_MASCOT_CYCLE[rightMascotIdx()]} alt="Maskot SigapBalita semangat" />
              </button>
            </div>

            <div class="lp-hero-moss-mist" />

            {/* Layer 4: Foreground Leaves */}
            <div class="lp-p-layer" data-scroll-speed="0.36" data-mouse-depth="54" style="z-index: 6;">
              <svg class="lp-floating-leaf lp-floating-leaf--1" viewBox="0 0 32 32" fill="none">
                <path d="M4 26C4 12 14 4 28 4C28 18 20 28 4 26Z" fill="#7DA856" fill-opacity="0.85" />
              </svg>
              <svg class="lp-floating-leaf lp-floating-leaf--2" viewBox="0 0 32 32" fill="none">
                <path d="M4 26C4 12 14 4 28 4C28 18 20 28 4 26Z" fill="#95BD6C" fill-opacity="0.8" />
              </svg>
              <svg class="lp-floating-leaf lp-floating-leaf--3" viewBox="0 0 32 32" fill="none">
                <path d="M4 26C4 12 14 4 28 4C28 18 20 28 4 26Z" fill="#638E3E" fill-opacity="0.75" />
              </svg>
            </div>

            {/* Layer 5: Hero Copy */}
            <div class="lp-hero-content">
              <div class="lp-brand-mark" style="margin-bottom: 16px;" aria-hidden="true">
                <img src={mascotHello} alt="" class="lp-brand-mark-img" />
              </div>
              <h1 class="lp-hero-title">
                Dari Angka SKDN
                <br />
                Menjadi <em>Daftar Nama</em>
              </h1>
              <p class="lp-hero-subtitle">
                Co-pilot untuk bidan dan kader Posyandu. Menemukan balita yang perlu dikunjungi lebih awal—cukup dari data penimbangan bulanan.
              </p>
              <div class="lp-hero-actions">
                <button type="button" class="lp-btn-pill" onClick={props.onTryDemo}>
                  Coba Dulu
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: WHAT IS SIGAPBALITA */}
      <section class="lp-section" id="tentang">
        <div class="lp-container">
          <div class="lp-split-header lp-reveal">
            <div>
              <h2 class="lp-section-title">Apa itu SigapBalita?</h2>
              <a href="#alur" class="lp-btn-pill">
                Jelajahi Alur
              </a>
            </div>
            <p class="lp-section-desc">
              Alat bantu bidan dan kader untuk mengubah catatan timbang bulanan menjadi jadwal kunjungan rumah yang jelas, terarah, dan tetap di bawah keputusan bidan.
            </p>
          </div>

          <div class="lp-bento-grid" id="bento">
            <div class="lp-bento-card lp-bento-card--soft lp-reveal">
              <div>
                <h3 class="lp-bento-card__title">Deteksi Dini Anak Berisiko</h3>
              </div>
              <p class="lp-bento-card__body">
                Menandai balita yang absen timbang, berat tidak naik, atau imunisasi tertinggal beserta alasannya.
              </p>
              <img src={mascotWonder} alt="Maskot berpikir" class="lp-bento-mascot-wide" />
            </div>

            <div class="lp-bento-card lp-bento-card--dark lp-reveal">
              <h3 class="lp-bento-card__title">
                Keputusan di
                <br />
                Tangan Bidan
              </h3>
              <p class="lp-bento-card__body">
                Sistem hanya mengusulkan prioritas. Bidan tetap menyetujui, menunda, atau menentukan rujukan.
              </p>
              <img src={mascotCalm} alt="Maskot tenang" class="lp-bento-mascot-corner" />
            </div>

            <div class="lp-bento-card lp-bento-card--dark lp-reveal">
              <h3 class="lp-bento-card__title">
                Praktis untuk
                <br />
                Kader RT
              </h3>
              <p class="lp-bento-card__body">
                Kader mendapat daftar kunjungan per RT dengan panduan SAJI dan pencatatan tiga ketukan.
              </p>
              <img src={mascotLetsgoo} alt="Maskot berlari" class="lp-bento-mascot-corner" />
            </div>
          </div>

          <div class="lp-trust-strip lp-reveal">
            <p class="lp-trust-label">Selaras dengan alur Posyandu & Puskesmas.</p>
            <div class="lp-trust-logos">
              <span class="lp-trust-pill"><span class="lp-trust-dot" />Register SKDN</span>
              <span class="lp-trust-pill"><span class="lp-trust-dot" />e-PPGBM</span>
              <span class="lp-trust-pill"><span class="lp-trust-dot" />ASIK</span>
              <span class="lp-trust-pill"><span class="lp-trust-dot" />Panduan SAJI</span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: STICKY SCROLLYTELLING */}
      <section class="lp-section" id="alur">
        <div class="lp-container">
          <div class="lp-scrolly-header lp-reveal">
            <h2 class="lp-section-title">Satu Siklus Kunjungan</h2>
            <p class="lp-section-desc">
              Dari impor register bulanan hingga kunjungan rumah tertutup rapi.
            </p>
          </div>

          <div class="lp-scrolly-grid" ref={scrollyGridRef}>
            <div class="lp-scrolly-steps">
              <For each={SCROLLY_STEPS}>
                {(step, idx) => (
                  <article
                    ref={(el) => (stepRefs[idx()] = el)}
                    class={`lp-scrolly-step ${activeStep() === idx() ? "is-active" : ""}`}
                    onClick={() => {
                      setActiveStep(idx());
                      stepRefs[idx()]?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                  >
                    <div class="lp-scrolly-step__num">
                      <span class="lp-scrolly-step__dot" />
                      {step.numLabel}
                    </div>
                    <h3 class="lp-scrolly-step__title">{step.shortTitle}</h3>
                    <p class="lp-scrolly-step__desc">{step.shortDesc}</p>
                  </article>
                )}
              </For>
            </div>

            <div class="lp-scrolly-sticky">
              <div class="lp-showcase-card">
                <div>
                  <div class="lp-scrolly-progress">
                    <div class="lp-scrolly-progress__bars">
                      <For each={SCROLLY_STEPS}>
                        {(_, i) => (
                          <span class={`lp-scrolly-bar ${i() <= activeStep() ? "is-done" : ""}`} />
                        )}
                      </For>
                    </div>
                    <span class="lp-scrolly-progress__label">
                      Langkah {activeStep() + 1} / {SCROLLY_STEPS.length}
                    </span>
                  </div>

                  <h3 class="lp-bento-card__title" style="max-width: none; font-size: 1.65rem;">
                    {currentStep().stageTitle}
                  </h3>
                  <p
                    class="lp-bento-card__body"
                    style="max-width: 480px; margin-top: 10px; color: var(--lp-ink-muted); opacity: 1;"
                  >
                    {currentStep().stageDesc}
                  </p>

                  <div class="lp-avatar-row">
                    <div class="lp-avatar-stack">
                      <img src={female1} alt="Balita 1" />
                      <img src={male1} alt="Balita 2" />
                      <img src={female2} alt="Balita 3" />
                      <img src={male2} alt="Balita 4" />
                    </div>
                    <span class="lp-avatar-caption">{currentStep().caption}</span>
                  </div>
                </div>

                <div class="lp-showcase-card__visual" style={{ background: currentStep().bg }}>
                  <div class="lp-stage-orb lp-stage-orb--a" ref={stageOrbARef} />
                  <div class="lp-stage-orb lp-stage-orb--b" ref={stageOrbBRef} />
                  <img
                    src={currentStep().img}
                    alt={currentStep().stageTitle}
                    class="lp-showcase-mascot-stage"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PRE-FOOTER CTA BANNER */}
      <section class="lp-cta-section">
        <div class="lp-container">
          <div class="lp-cta-banner lp-reveal">
            <div>
              <h2 class="lp-cta-banner__title">
                Siap membantu Posyandu menjangkau <em>setiap balita</em>?
              </h2>
              <p class="lp-cta-banner__desc">
                Dampingi bidan dan kader mengubah data penimbangan bulanan menjadi kunjungan rumah yang tepat sasaran.
              </p>
              <button type="button" class="lp-btn-cream" onClick={props.onTryDemo}>
                Coba Dulu
              </button>
            </div>

            <div class="lp-cta-banner__visual">
              <div class="lp-cta-orb" />
              <img src={mascotExcited} alt="Maskot SigapBalita bersemangat" class="lp-cta-mascot-main" />
              <img src={mascotCook} alt="Maskot SigapBalita edukasi gizi" class="lp-cta-mascot-side" />
            </div>
          </div>
        </div>
      </section>

      {/* EDITORIAL FOOTER */}
      <footer class="lp-footer">
        <div class="lp-container">
          <div class="lp-footer-grid">
            <div>
              <a href="#" class="lp-brand">
                <span class="lp-brand-mark" aria-hidden="true">
                  <img src={mascotHello} alt="" class="lp-brand-mark-img" />
                </span>
                SigapBalita
              </a>
              <p class="lp-footer-brand-desc">
                Co-pilot kunjungan rumah Posyandu. Dari angka SKDN menjadi daftar nama.
              </p>
            </div>

            <div>
              <div class="lp-footer-col__title">Navigasi</div>
              <ul class="lp-footer-links">
                <li><a href="#heroStage">Beranda</a></li>
                <li><a href="#tentang">Tentang</a></li>
                <li><a href="#bento">Keunggulan</a></li>
                <li><a href="#alur">Alur Siklus</a></li>
              </ul>
            </div>

            <div>
              <div class="lp-footer-col__title">Peran</div>
              <ul class="lp-footer-links">
                <li><a href="#alur">Bidan</a></li>
                <li><a href="#alur">Kader RT</a></li>
                <li><a href="#bento">Persetujuan</a></li>
                <li><a href="#alur">Evaluasi</a></li>
              </ul>
            </div>

            <div>
              <div class="lp-footer-col__title">Kontak</div>
              <ul class="lp-footer-links">
                <li>
                  <a href="https://github.com/jaweed3" target="_blank" rel="noopener noreferrer">
                    GitHub: jaweed3
                  </a>
                </li>
                <li>
                  <a href="mailto:wedjaw22@gmail.com">wedjaw22@gmail.com</a>
                </li>
              </ul>
            </div>
          </div>

          <div class="lp-footer-bottom">
            <span>© 2026 SigapBalita</span>
            <a href="#" class="lp-back-top">
              ↑ Kembali ke atas
            </a>
          </div>

          <div class="lp-footer-watermark" aria-hidden="true">
            SigapBalita
          </div>
        </div>
      </footer>
    </div>
  );
}
