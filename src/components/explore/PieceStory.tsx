"use client";

import { useState } from "react";
import Image from "next/image";
import { motion, useMotionValueEvent, type MotionValue } from "framer-motion";
import Avatar from "@/components/shared/Avatar";
import ReactionPicker from "@/components/read/ReactionPicker";
import { FOUNDER_COLORS } from "@/components/about/founderColors";
import PinnedStory, { type StoryStep } from "./PinnedStory";
import FriendNote from "./FriendNote";
import { COMMENTS, COVERS, ESSAY, FRIENDS } from "./content";
import styles from "./explore.module.css";

const STEPS: StoryStep[] = [
  {
    heading: "This blank page needs you to start typing.",
    body: "Not a writer? Perfect, neither are we. We just like to riff with friends.",
    background: "#FFFFFF",
    nudge: "Scroll to write",
  },
  {
    heading: "Write it like you’d say it to them.",
    body: "No audience. No algorithm. Just people who already get your jokes.",
    background: "#FFFFFF",
    nudge: "Keep writing",
  },
  {
    heading: "Give it a cover. Send it to a few friends.",
    body: "They get your piece in their inbox. The rest of the internet gets nothing.",
    background: "#01EFFC",
    nudge: "Scroll to open it",
  },
  {
    heading: "Turns out your friends have notes.",
    body: "Comments land right on the line that got them.",
    background: "#01EFFC",
    nudge: "Your turn",
  },
  {
    heading: "Now you try.",
    body: "Say a friend sent you this one. Tap how it landed.",
    background: "#01EFFC",
    nudge: "Keep going",
  },
];

const BODY = ESSAY.parts.map((p) => p.text).join("");
const TYPED_TOTAL = ESSAY.title.length + BODY.length;
// The page finishes typing itself just before the third step begins
const TYPING_ENDS = 0.36;

export default function PieceStory() {
  const [reaction, setReaction] = useState<string | null>(null);

  return (
    <PinnedStory
      steps={STEPS}
      label="How sharing a piece works"
      extra={(step) =>
        step === 4 ? (
          <div className={styles.reactBox}>
            {reaction ? (
              <p className={styles.reactDone} role="status">
                {reaction} That’s it. You just made their day.
              </p>
            ) : (
              <ReactionPicker onPick={setReaction} />
            )}
          </div>
        ) : null
      }
    >
      {(step, progress) => (
        <Page step={step} progress={progress} reaction={reaction} />
      )}
    </PinnedStory>
  );
}

function Page({
  step,
  progress,
  reaction,
}: {
  step: number;
  progress: MotionValue<number>;
  reaction: string | null;
}) {
  // Scrolling is the typing: the page writes itself as you move
  const [typed, setTyped] = useState(0);
  useMotionValueEvent(progress, "change", (p) => {
    setTyped(Math.round(Math.min(1, p / TYPING_ENDS) * TYPED_TOTAL));
  });

  const sent = step >= 2;
  const shown = sent ? TYPED_TOTAL : typed;
  const title = ESSAY.title.slice(0, shown);
  let left = Math.max(0, shown - ESSAY.title.length);

  const opened = step >= 3;

  return (
    <div className={styles.pieceScene} data-opened={opened || undefined}>
      <div className={styles.paper}>
        <h3>
          {title || <span className={styles.ghost}>Untitled</span>}
          {!sent && shown <= ESSAY.title.length && <Caret />}
        </h3>
        <p>
          {ESSAY.parts.map((part) => {
            const text = part.text.slice(0, left);
            left = Math.max(0, left - part.text.length);
            const comment =
              part.comment === undefined ? null : COMMENTS[part.comment];
            if (!comment || !opened) return <span key={part.text}>{text}</span>;
            return (
              <mark
                key={part.text}
                style={{
                  backgroundColor: `${FOUNDER_COLORS[comment.friend.name]}55`,
                }}
              >
                {text}
                {part.comment === 2 && reaction && (
                  <motion.span
                    className={styles.sticker}
                    initial={{ scale: 0, rotate: -30 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 420, damping: 14 }}
                  >
                    {reaction}
                  </motion.span>
                )}
              </mark>
            );
          })}
          {!sent && shown > ESSAY.title.length && <Caret />}
        </p>
      </div>

      {/* The cover lands on the page, then opens like a book's */}
      <motion.div
        className={styles.cover}
        aria-hidden={step !== 2}
        initial={false}
        animate={{
          opacity: step === 2 ? 1 : 0,
          y: sent ? 0 : -60,
          rotateY: opened ? -140 : 0,
        }}
        transition={{
          duration: 0.6,
          ease: [0.4, 0, 0.1, 1],
          opacity: opened ? { delay: 0.3, duration: 0.25 } : { duration: 0.25 },
        }}
      >
        <Image
          src={COVERS.baseball}
          alt="The cover of Baseball Love Letter"
          fill
          sizes="420px"
        />
      </motion.div>

      {/* Sent: three friends land on the corner of the page */}
      <div className={styles.recipients} aria-hidden={!sent}>
        {[FRIENDS.kyla, FRIENDS.derek, FRIENDS.chris].map((f, i) => (
          <motion.div
            key={f.id}
            initial={false}
            animate={sent ? { x: 0, opacity: 1 } : { x: 120, opacity: 0 }}
            transition={{ delay: sent ? 0.3 + i * 0.1 : 0, duration: 0.3 }}
          >
            <Avatar user={{ ...f, username: null }} size={48} />
          </motion.div>
        ))}
      </div>

      <div className={styles.notes}>
        {COMMENTS.map((c, i) => (
          <FriendNote
            key={c.text}
            friend={c.friend}
            text={c.text}
            shown={opened}
            delay={0.5 + i * 0.35}
          />
        ))}
      </div>
    </div>
  );
}

function Caret() {
  return <span className={styles.caret} aria-hidden />;
}
