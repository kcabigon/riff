"use client";

import { useState } from "react";
import Image from "next/image";
import {
  motion,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion";
import AvatarStack from "@/components/shared/AvatarStack";
import CTAButton from "@/components/CTAButton";
import PinnedStory, { type StoryStep } from "./PinnedStory";
import {
  CLUB_BANNER,
  CLUB_NAMES,
  FIRST_RIFF_COVERS,
  FRIENDS,
  RHYTHMS,
  WALL_COLUMNS,
} from "./content";
import styles from "./explore.module.css";

const STEPS: StoryStep[] = [
  {
    heading: "That was fun. Again?",
    body: "A write club is a riff that keeps happening, with the same people.",
    background: "#000000",
    dark: true,
    nudge: "Scroll to make it a club",
    backdrop: (
      <div className={styles.poster}>
        <Image src={CLUB_BANNER} alt="" fill sizes="100vw" />
      </div>
    ),
  },
  {
    heading: "Name your club.",
    body: "We went with Write Club. And we’re supposed to be the creative ones.",
    background: "#01EFFC",
    nudge: "Scroll to pick a rhythm",
  },
  {
    heading: "Pick a rhythm.",
    body: "Riff opens the next one for you. Nobody has to be the organized friend.",
    background: "#EECF01",
    nudge: "See where it goes",
  },
  {
    heading: "Like a book club, but the writing is yours.",
    body: "You’re the host. You bring the people, and every riff adds to the shelf you all fill together.",
    background: "#000000",
    nudge: "Keep going",
    dark: true,
  },
];

export default function ClubStory() {
  const [rhythm, setRhythm] = useState(RHYTHMS[1]);
  const [nameIndex, setNameIndex] = useState(0);
  const name = CLUB_NAMES[nameIndex];

  return (
    <PinnedStory
      steps={STEPS}
      label="How a write club works"
      extra={(step) =>
        step === 1 ? (
          <CTAButton
            onClick={() => setNameIndex((n) => (n + 1) % CLUB_NAMES.length)}
            style={{ padding: "12px 24px", boxShadow: "4px 4px 0 0 #000000" }}
          >
            That one’s taken. Next!
          </CTAButton>
        ) : step === 2 ? (
          <div className={styles.rhythms} role="group" aria-label="Rhythm">
            {RHYTHMS.map((r) => (
              <button
                key={r.label}
                type="button"
                aria-pressed={r.label === rhythm.label}
                onClick={() => setRhythm(r)}
              >
                {r.label}
              </button>
            ))}
          </div>
        ) : null
      }
    >
      {(step, progress) => (
        <div className={styles.clubScene}>
          <Layer shown={step === 0}>
            <Fan open={step === 0} />
          </Layer>
          <Layer shown={step === 1}>
            <div className={styles.club}>
              <div className={styles.clubBanner}>
                <Image src={CLUB_BANNER} alt="" fill sizes="700px" />
              </div>
              <div className={styles.clubName}>
                <h3 aria-live="polite">
                  <motion.span
                    key={name}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    {name}
                  </motion.span>
                </h3>
                <AvatarStack
                  users={Object.values(FRIENDS).map((f) => ({
                    ...f,
                    username: null,
                  }))}
                  size={40}
                />
              </div>
            </div>
          </Layer>
          <Layer shown={step === 2}>
            <Year rhythm={rhythm} />
          </Layer>
          <Layer shown={step === 3}>
            <Wall progress={progress} />
          </Layer>
        </div>
      )}
    </PinnedStory>
  );
}

function Layer({
  shown,
  children,
}: {
  shown: boolean;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      className={styles.layer}
      // Layers are stacked, so a hidden one must not catch the mouse
      style={{ pointerEvents: shown ? "auto" : "none" }}
      aria-hidden={!shown}
      initial={false}
      animate={{ opacity: shown ? 1 : 0, scale: shown ? 1 : 0.94 }}
      transition={{ duration: 0.3 }}
    >
      {children}
    </motion.div>
  );
}

/** The riff they just finished, dealt out like a hand of cards */
function Fan({ open }: { open: boolean }) {
  return (
    <motion.div
      className={styles.fan}
      initial="stacked"
      animate={open ? "dealt" : "stacked"}
      whileHover="spread"
    >
      {FIRST_RIFF_COVERS.map((src, i) => {
        const turn = i - (FIRST_RIFF_COVERS.length - 1) / 2;
        return (
          <motion.div
            key={src}
            className={styles.fanCover}
            style={{ originX: 0.5, originY: 1.3 }}
            variants={{
              stacked: { rotate: 0 },
              dealt: { rotate: turn * 9 },
              spread: { rotate: turn * 11.5 },
            }}
            transition={{ type: "spring", stiffness: 170, damping: 18 }}
          >
            <Image src={src} alt="" fill sizes="280px" />
          </motion.div>
        );
      })}
    </motion.div>
  );
}

/** A year of riffs at the chosen rhythm, one tile per riff */
function Year({ rhythm }: { rhythm: (typeof RHYTHMS)[number] }) {
  const covers = WALL_COLUMNS.flat();
  return (
    <div className={styles.year}>
      <p>
        <strong>{rhythm.riffs}</strong> riffs a year. {rhythm.note}
      </p>
      <div className={styles.tiles} data-count={rhythm.riffs}>
        {Array.from({ length: rhythm.riffs }, (_, i) => (
          <motion.div
            key={`${rhythm.label}-${i + 1}`}
            className={styles.tile}
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: (i / rhythm.riffs) * 0.6, duration: 0.18 }}
          >
            <Image src={covers[i % covers.length]} alt="" fill sizes="140px" />
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/** Everything the club ever wrote. Columns slide past each other on scroll. */
function Wall({ progress }: { progress: MotionValue<number> }) {
  const reduceMotion = useReducedMotion();
  const travel = reduceMotion ? 0 : 14;
  const up = useTransform(progress, [0.7, 1], ["0%", `-${travel}%`]);
  const down = useTransform(progress, [0.7, 1], [`-${travel}%`, "0%"]);
  return (
    <div className={styles.wall}>
      {WALL_COLUMNS.map((column, i) => (
        <motion.div
          key={column.join()}
          className={styles.wallColumn}
          style={{ y: i % 2 ? down : up }}
        >
          {/* Twice over, so a column always reaches past the screen */}
          {["a", "b"].flatMap((run) =>
            column.map((src) => (
              <div key={run + src} className={styles.wallCover}>
                <Image src={src} alt="" fill sizes="180px" />
              </div>
            ))
          )}
        </motion.div>
      ))}
    </div>
  );
}
