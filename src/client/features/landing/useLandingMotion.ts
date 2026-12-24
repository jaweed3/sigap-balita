import { onCleanup, onMount } from "solid-js";

/** Ref elemen landing yang diisi container lewat callback ref. */
export interface LandingMotionRefs {
  root: () => HTMLDivElement | undefined;
  heroStage: () => HTMLDivElement | undefined;
  scrollyGrid: () => HTMLDivElement | undefined;
  stageOrbA: () => HTMLDivElement | undefined;
  stageOrbB: () => HTMLDivElement | undefined;
  stepRefs: HTMLElement[];
}

/**
 * Gerakan landing: parallax mouse+scroll hero, reveal saat masuk viewport,
 * dan pelacak langkah scrollytelling yang menempel (sticky).
 */
export function useLandingMotion(
  refs: LandingMotionRefs,
  setActiveStep: (index: number) => void,
) {
  onMount(() => {
    const heroStageEl = refs.heroStage();
    // 1. Multi-layer Mouse + Scroll Parallax inside Hero
    const layers = heroStageEl
      ? Array.from(heroStageEl.querySelectorAll<HTMLElement>(".lp-p-layer"))
      : [];
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const onMouseMove = (e: MouseEvent) => {
      if (!heroStageEl) return;
      const rect = heroStageEl.getBoundingClientRect();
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

    heroStageEl?.addEventListener("mousemove", onMouseMove);
    heroStageEl?.addEventListener("mouseleave", onMouseLeave);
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
      { threshold: 0.14 },
    );
    refs
      .root()
      ?.querySelectorAll(".lp-reveal")
      .forEach((el) => {
        revealObserver.observe(el);
      });

    // 3. Sticky Scrollytelling proximity tracker
    const updateScrollyFromScroll = () => {
      const triggerY = window.innerHeight * 0.44;
      let closestIdx = 0;
      let closestDist = Infinity;

      for (let i = 0; i < refs.stepRefs.length; i++) {
        const el = refs.stepRefs[i];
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

      const gridEl = refs.scrollyGrid();
      const orbA = refs.stageOrbA();
      const orbB = refs.stageOrbB();
      if (gridEl && orbA && orbB) {
        const gridRect = gridEl.getBoundingClientRect();
        const progress = Math.min(
          1,
          Math.max(
            0,
            -gridRect.top / Math.max(1, gridRect.height - window.innerHeight),
          ),
        );
        const shift = (progress - 0.5) * 34;
        orbA.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
        orbB.style.transform = `translate3d(0, ${(-shift * 1.3).toFixed(1)}px, 0)`;
      }
    };

    updateScrollyFromScroll();
    window.addEventListener("scroll", updateScrollyFromScroll, {
      passive: true,
    });
    window.addEventListener("resize", updateScrollyFromScroll, {
      passive: true,
    });

    onCleanup(() => {
      cancelAnimationFrame(rafId);
      heroStageEl?.removeEventListener("mousemove", onMouseMove);
      heroStageEl?.removeEventListener("mouseleave", onMouseLeave);
      revealObserver.disconnect();
      window.removeEventListener("scroll", updateScrollyFromScroll);
      window.removeEventListener("resize", updateScrollyFromScroll);
    });
  });
}
