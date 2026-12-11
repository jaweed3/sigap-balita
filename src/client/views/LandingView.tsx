import { createSignal } from "solid-js";
import "../landing.css";
import LandingBento from "./landing/LandingBento";
import LandingFooter from "./landing/LandingFooter";
import LandingHero from "./landing/LandingHero";
import LandingNavbar from "./landing/LandingNavbar";
import LandingScrolly from "./landing/LandingScrolly";
import { useLandingMotion } from "./landing/useLandingMotion";

/** Halaman landing publik: container state scrolly + komposisi section. */
export default function LandingView(props: { onTryDemo: () => void }) {
  const [activeStep, setActiveStep] = createSignal(0);

  let rootRef: HTMLDivElement | undefined;
  let heroStageRef: HTMLDivElement | undefined;
  let scrollyGridRef: HTMLDivElement | undefined;
  let stageOrbARef: HTMLDivElement | undefined;
  let stageOrbBRef: HTMLDivElement | undefined;
  const stepRefs: HTMLElement[] = [];

  useLandingMotion(
    {
      root: () => rootRef,
      heroStage: () => heroStageRef,
      scrollyGrid: () => scrollyGridRef,
      stageOrbA: () => stageOrbARef,
      stageOrbB: () => stageOrbBRef,
      stepRefs,
    },
    setActiveStep,
  );

  function handleSelectStep(index: number) {
    setActiveStep(index);
    stepRefs[index]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <div class="landing-page" ref={rootRef}>
      <LandingNavbar onTryDemo={props.onTryDemo} />
      <LandingHero
        onTryDemo={props.onTryDemo}
        stageRef={(el) => (heroStageRef = el)}
      />
      <LandingBento />
      <LandingScrolly
        activeStep={activeStep()}
        onSelectStep={handleSelectStep}
        registerStepRef={(index, el) => (stepRefs[index] = el)}
        gridRef={(el) => (scrollyGridRef = el)}
        orbARef={(el) => (stageOrbARef = el)}
        orbBRef={(el) => (stageOrbBRef = el)}
      />
      <LandingFooter onTryDemo={props.onTryDemo} />
    </div>
  );
}
