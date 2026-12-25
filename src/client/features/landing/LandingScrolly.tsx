import { For } from "solid-js";
import female1 from "@client/assets/female1.webp";
import female2 from "@client/assets/female2.webp";
import male1 from "@client/assets/male1.webp";
import male2 from "@client/assets/male2.webp";
import { SCROLLY_STEPS } from "@client/features/landing/landingData";

interface LandingScrollyProps {
  activeStep: number;
  onSelectStep: (index: number) => void;
  registerStepRef: (index: number, el: HTMLElement) => void;
  gridRef: (el: HTMLDivElement) => void;
  orbARef: (el: HTMLDivElement) => void;
  orbBRef: (el: HTMLDivElement) => void;
}

/** Section scrollytelling alur siklus: langkah yang bisa diklik + panggung sticky. */
export default function LandingScrolly(props: LandingScrollyProps) {
  const currentStep = () => SCROLLY_STEPS[props.activeStep] ?? SCROLLY_STEPS[0];

  return (
    <section class="lp-section" id="alur">
      <div class="lp-container">
        <div class="lp-scrolly-header lp-reveal">
          <h2 class="lp-section-title">Satu Siklus Kunjungan</h2>
          <p class="lp-section-desc">
            Dari impor register bulanan hingga kunjungan rumah tertutup rapi.
          </p>
        </div>

        <div class="lp-scrolly-grid" ref={props.gridRef}>
          <div class="lp-scrolly-steps">
            <For each={SCROLLY_STEPS}>
              {(step, idx) => (
                <article
                  ref={(el) => props.registerStepRef(idx(), el)}
                  class={`lp-scrolly-step ${props.activeStep === idx() ? "is-active" : ""}`}
                  onClick={() => props.onSelectStep(idx())}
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
                        <span
                          class={`lp-scrolly-bar ${i() <= props.activeStep ? "is-done" : ""}`}
                        />
                      )}
                    </For>
                  </div>
                  <span class="lp-scrolly-progress__label">
                    Langkah {props.activeStep + 1} / {SCROLLY_STEPS.length}
                  </span>
                </div>

                <h3
                  class="lp-bento-card__title"
                  style="max-width: none; font-size: 1.65rem;"
                >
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

              <div
                class="lp-showcase-card__visual"
                style={{ background: currentStep().bg }}
              >
                <div class="lp-stage-orb lp-stage-orb--a" ref={props.orbARef} />
                <div class="lp-stage-orb lp-stage-orb--b" ref={props.orbBRef} />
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
  );
}
