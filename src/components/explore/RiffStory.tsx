"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import confetti from "canvas-confetti";
import Avatar from "@/components/shared/Avatar";
import AvatarStack from "@/components/shared/AvatarStack";
import PrimaryButton from "@/components/PrimaryButton";
import ProgressCard from "@/components/riffs/ProgressCard";
import RevealCelebration from "@/components/riffs/RevealCelebration";
import { QUICK_START } from "@/lib/riff-quick-start";
import PinnedStory, { type StoryStep } from "./PinnedStory";
import FriendNote from "./FriendNote";
import {
  CLUB_BANNER,
  PEEK_REPLIES,
  RIFF_THREADS,
  RIFF_WRITERS,
  type Friend,
} from "./content";
import styles from "./explore.module.css";

const WRITING = 2;
const LOCKED = 3;
const REVEALED = 4;
const CHATTING = 5;

const STEPS: StoryStep[] = [
  {
    heading: "You and your friends. One deadline.",
    body: "That’s a riff. Try it out with the friends you already riff with IRL.",
    background: "var(--cream)",
    nudge: "Scroll to invite everyone",
  },
  {
    heading: "Everybody’s in. That includes you.",
    body: "Six blank pages, six days. No pressure.",
    background: "var(--cream)",
    nudge: "Scroll to start writing",
  },
  {
    heading: "You can see they’re writing. Kinda.",
    body: "Chris is 400 words ahead of you. Go on, tap a draft and try to peek.",
    background: "#E6E6E6",
    nudge: "Scroll to the deadline",
  },
  {
    heading: "Nobody peeks.",
    body: "Every piece stays locked until the reveal. Even Derek’s, which came in at 11:58.",
    background: "#000000",
    nudge: "Press it, or keep scrolling",
    dark: true,
  },
  {
    heading: "Everybody reads.",
    body: "All at once, all together. This is the good part.",
    background: "#00FF66",
    nudge: "See what they said",
  },
  {
    heading: "Then the group chat gets good.",
    body: "You’ll learn things about people you’ve known for ten years.",
    background: "#00FF66",
    nudge: "Keep going",
  },
];

const CLOCK = [
  "Due Friday",
  "6 days left",
  "2 days left",
  "Time’s up",
  "Revealed",
  "Revealed",
];

const YOUR_TITLE = "My First Piece";

// The six cards at their real size, and what the prompt above them takes up
const CARDS_WIDTH = 664;
const CARDS_HEIGHT = 684;
const PROMPT_SPACE = 96;

export default function RiffStory({ viewer }: { viewer: Friend }) {
  const [pressed, setPressed] = useState(false);

  return (
    <PinnedStory
      steps={STEPS}
      label="How a riff works"
      // Pressing Reveal opens the pieces on the spot; scrolling on does too
      stepOverride={(step) => (step === LOCKED && pressed ? REVEALED : step)}
      extra={(step) => {
        if (step === LOCKED) {
          return (
            <PrimaryButton
              onClick={() => setPressed(true)}
              style={{ width: "auto" }}
            >
              Reveal riff
            </PrimaryButton>
          );
        }
        return null;
      }}
    >
      {(step) => (
        <RiffScene
          step={step}
          viewer={viewer}
          onRelock={() => setPressed(false)}
        />
      )}
    </PinnedStory>
  );
}

function RiffScene({
  step,
  viewer,
  onRelock,
}: {
  step: number;
  viewer: Friend;
  onRelock: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const revealed = step >= REVEALED;
  const sceneRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);

  // Real cards at their real size, zoomed as one to fit the screen
  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setZoom(
        Math.max(
          0.24,
          Math.min(
            1,
            width / CARDS_WIDTH,
            (height - PROMPT_SPACE) / CARDS_HEIGHT
          )
        )
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [celebrating, setCelebrating] = useState(false);
  // The draft last tapped; `count` replays the shake on a second tap
  const [peek, setPeek] = useState<{ id: string; count: number } | null>(null);

  useEffect(() => {
    if (!peek) return;
    const timer = setTimeout(() => setPeek(null), 2200);
    return () => clearTimeout(timer);
  }, [peek]);

  // Confetti once, at the first reveal. Scrolling back to before it clears
  // whatever is still falling, and scrolling on again doesn't replay it.
  const celebrated = useRef(false);
  useEffect(() => {
    if (!revealed) {
      setCelebrating(false);
      return;
    }
    if (!celebrated.current && !reduceMotion) {
      celebrated.current = true;
      setCelebrating(true);
    }
    return () => {
      confetti.reset();
    };
  }, [revealed, reduceMotion]);
  // Must keep its identity: RevealCelebration fires again when it changes
  const endCelebration = useCallback(() => setCelebrating(false), []);

  // Scrolled back up past the lock: the Reveal button works again
  useEffect(() => {
    if (step < LOCKED) onRelock();
  }, [step, onRelock]);

  const writers = [
    { friend: viewer, title: YOUR_TITLE, words: 10, cover: null },
    ...RIFF_WRITERS,
  ];

  return (
    <div ref={sceneRef} className={styles.riffScene}>
      <motion.div
        layout="position"
        className={styles.prompt}
        data-open={step === 0 || undefined}
      >
        <div className={styles.promptArt}>
          <Image src={CLUB_BANNER} alt="" fill sizes="664px" />
          <h3>{QUICK_START.title}</h3>
          <span data-late={step === LOCKED || undefined}>{CLOCK[step]}</span>
        </div>
        {step === 0 && (
          <div className={styles.promptBody}>
            <p>No prompt this time. Write whatever you want.</p>
            <AvatarStack
              users={RIFF_WRITERS.map((w) => ({ ...w.friend, username: null }))}
              size={40}
            />
          </div>
        )}
      </motion.div>

      <div
        className={styles.cards}
        data-waiting={step === 0 || undefined}
        style={{ zoom }}
      >
        {writers.map((w, i) => {
          const thread = RIFF_THREADS[w.friend.id];
          const reply = PEEK_REPLIES[w.friend.id];
          const peeking = step === WRITING && peek?.id === w.friend.id;
          return (
            <motion.div
              key={w.friend.id}
              className={styles.slot}
              style={{
                zIndex: peeking || (thread && step === CHATTING) ? 2 : 0,
              }}
              initial={false}
              animate={
                step === 0 ? { opacity: 0, y: 40 } : { opacity: 1, y: 0 }
              }
              transition={{ delay: step === 1 ? i * 0.07 : 0, duration: 0.25 }}
            >
              <div
                key={peeking ? peek.count : "still"}
                className={peeking ? styles.shake : undefined}
              >
                <motion.div
                  className={styles.flipper}
                  initial={false}
                  animate={{ rotateY: revealed ? 180 : 0 }}
                  transition={{
                    delay: revealed ? i * 0.1 : 0,
                    duration: reduceMotion ? 0 : 0.5,
                  }}
                >
                  <div className={styles.front} aria-hidden={revealed}>
                    <ProgressCard
                      user={w.friend}
                      piece={
                        step < 2
                          ? null
                          : {
                              id: w.friend.id,
                              title: w.title,
                              wordCount: w.words,
                              updatedAt: new Date().toISOString(),
                              submittedAt:
                                step >= LOCKED
                                  ? new Date().toISOString()
                                  : null,
                            }
                      }
                    />
                  </div>
                  <div className={styles.back} aria-hidden={!revealed}>
                    {w.cover ? (
                      <Image
                        src={w.cover}
                        alt={`${w.title}, by ${w.friend.name}`}
                        fill
                        sizes="210px"
                      />
                    ) : (
                      <div className={styles.yourCover}>
                        <strong>{w.title}</strong>
                        <span>by you</span>
                      </div>
                    )}
                    <div className={styles.byline}>
                      <Avatar
                        user={{ ...w.friend, username: null }}
                        size={40}
                        borderColor="#FFFFFF"
                      />
                    </div>
                  </div>
                </motion.div>
              </div>
              {reply && step === WRITING && (
                <button
                  type="button"
                  className={styles.peek}
                  aria-label={`Try to peek at ${w.friend.name}’s draft`}
                  onClick={() =>
                    setPeek((p) => ({
                      id: w.friend.id,
                      count: (p?.count ?? 0) + 1,
                    }))
                  }
                />
              )}
              {/* Notes sit on their piece but stay full size when it's zoomed */}
              <div
                className={styles.pinned}
                data-column={i % 3}
                style={{ zoom: 1 / zoom }}
              >
                {thread && step >= LOCKED && (
                  <Thread
                    comments={thread}
                    shown={step === CHATTING}
                    delay={(i % 3) * 0.25}
                  />
                )}
                {peeking && (
                  <div role="status">
                    <FriendNote friend={w.friend} text={reply} shown />
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {celebrating && (
        <div className={styles.confetti}>
          <RevealCelebration onDismiss={endCelebration} />
        </div>
      )}
    </div>
  );
}

/** Three friends going back and forth on one piece */
function Thread({
  comments,
  shown,
  delay,
}: {
  comments: { friend: Friend; text: string }[];
  shown: boolean;
  delay: number;
}) {
  return (
    <motion.div
      className={styles.thread}
      aria-hidden={!shown}
      initial={false}
      animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
      transition={{ delay: shown ? delay : 0, duration: 0.25 }}
    >
      {comments.map((c, i) => (
        <motion.div
          key={c.text}
          initial={false}
          animate={shown ? { opacity: 1, x: 0 } : { opacity: 0, x: -12 }}
          transition={{
            delay: shown ? delay + 0.2 + i * 0.6 : 0,
            duration: 0.2,
          }}
        >
          <Avatar user={{ ...c.friend, username: null }} size={24} />
          <p>
            <strong>{c.friend.name}</strong> {c.text}
          </p>
        </motion.div>
      ))}
    </motion.div>
  );
}
