"use client";

import { useCallback, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  type MotionValue,
} from "framer-motion";
import styles from "./explore.module.css";

// --bar in explore.module.css
const BAR_HEIGHT = 80;

export interface StoryStep {
  heading: string;
  body: string;
  /** Page color behind the scene at this step */
  background: string;
  /** What scrolling on will do, shown at the foot of the scene */
  nudge: string;
  dark?: boolean;
  /** Full-screen art behind the words and the scene */
  backdrop?: ReactNode;
}

/**
 * A scene that stays put while the page scrolls, moving one step at a time.
 * The words sit on one side and the scene on the other (stacked on phones).
 * Steps are plain numbers, so a scene is just "what does step 3 look like",
 * and scrolling back up plays it in reverse.
 */
export default function PinnedStory({
  steps,
  label,
  stepOverride,
  extra,
  children,
}: {
  steps: StoryStep[];
  label: string;
  /** Lets a scene show a later step's words early (pressing Reveal) */
  stepOverride?: (step: number) => number;
  /** Controls under the words */
  extra?: (step: number) => ReactNode;
  children: (step: number, progress: MotionValue<number>) => ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [scrolledStep, setScrolledStep] = useState(0);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (p) => {
    setScrolledStep(
      Math.max(0, Math.min(steps.length - 1, Math.floor(p * steps.length)))
    );
  });

  const goTo = useCallback(
    (index: number) => {
      const el = ref.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const travel = el.offsetHeight - window.innerHeight;
      window.scrollTo({
        top: top + ((index + 0.5) / steps.length) * travel,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    },
    [steps.length, reduceMotion]
  );

  const goToEnd = () => {
    const el = ref.current;
    if (!el) return;
    window.scrollTo({
      top: el.getBoundingClientRect().bottom + window.scrollY - BAR_HEIGHT,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  const step = stepOverride ? stepOverride(scrolledStep) : scrolledStep;
  const current = steps[step];

  return (
    <section
      ref={ref}
      aria-label={label}
      style={{ height: `${steps.length * 85 + 100}svh`, position: "relative" }}
    >
      <div
        className={styles.pin}
        data-dark={current.dark || undefined}
        data-green={current.background === "#00FF66" || undefined}
        style={{ backgroundColor: current.background }}
      >
        {steps.map(
          (s, i) =>
            s.backdrop && (
              <motion.div
                key={s.heading}
                className={styles.backdrop}
                aria-hidden
                initial={false}
                animate={{ opacity: i === step ? 1 : 0 }}
                transition={{ duration: 0.35 }}
              >
                {s.backdrop}
              </motion.div>
            )
        )}
        <div className={styles.words}>
          <div aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.18 }}
              >
                <h2 className={styles.heading}>{current.heading}</h2>
                <p className={styles.body}>{current.body}</p>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className={styles.extra}>{extra?.(step)}</div>
        </div>
        <div className={styles.stage}>{children(step, scrollYProgress)}</div>
        <button
          type="button"
          className={styles.nudge}
          onClick={() =>
            step === steps.length - 1 ? goToEnd() : goTo(step + 1)
          }
        >
          {current.nudge}
          <span className={styles.nudgeArrow} aria-hidden>
            ↓
          </span>
        </button>
        <div className={styles.dots}>
          {steps.map((s, i) => (
            <button
              key={s.heading}
              type="button"
              aria-label={`Go to: ${s.heading}`}
              aria-current={i === step ? "step" : undefined}
              onClick={() => goTo(i)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
