"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IMAGE_HEIGHT,
  IMAGE_WIDTH,
  renderCardImage,
  saveImage,
} from "@/components/wrapped/save-image";
import {
  ACCENTS,
  CHAPTERS,
  MONTHS,
  STEPS,
  answered,
  monthsAnswered,
  reviewHtml,
  wordCount,
  type Answers,
} from "./script";
import "./annual-review.css";

// PROTOTYPE. The Annual Review: a guided walk through your year that ends in
// a written review (a normal Riff piece) and a card to share. Answers are
// kept in this browser only until the writer chooses to keep the review in
// Riff, so anyone can start without an account.

// Before the first question and after the last
const INTRO = -1;
const DONE = STEPS.length;

const CARD_ACCENTS = Object.values(ACCENTS);

interface Saved {
  answers: Answers;
  at: number;
  name: string;
  accent: number;
}

const EMPTY: Saved = { answers: {}, at: INTRO, name: "", accent: 0 };

/** The card people share: the year, their one line, and the way in. */
function ReviewCard({
  year,
  saved,
  host,
}: {
  year: number;
  saved: Saved;
  host: string;
}) {
  const line = (saved.answers.line ?? "").trim();
  const misogi = (saved.answers.misogi ?? "").trim();
  const months = monthsAnswered(saved.answers);
  const words = wordCount(saved.answers);
  return (
    <div
      className="ar-card"
      style={
        {
          width: IMAGE_WIDTH,
          height: IMAGE_HEIGHT,
          "--ar-accent": CARD_ACCENTS[saved.accent % CARD_ACCENTS.length],
        } as CSSProperties
      }
    >
      <p className="ar-card-kicker">My annual review</p>
      <p className="ar-card-year">{year}</p>
      <p
        className="ar-card-line"
        // A long line is set smaller so it always fits
        style={{
          fontSize: line.length > 110 ? 20 : line.length > 60 ? 25 : 31,
        }}
      >
        {line || "The year I…"}
      </p>
      <div className="ar-card-facts">
        {misogi && (
          <p>
            <span>Misogi {year + 1}</span>
            {misogi}
          </p>
        )}
        <p>
          <span>Written, not computed</span>
          {months} of 12 months · {words.toLocaleString("en-US")} words
        </p>
      </div>
      <div className="ar-card-foot">
        <span>{saved.name.trim() || "Riff"}</span>
        <span>
          Write yours
          <br />
          {host}/annual-review
        </span>
      </div>
    </div>
  );
}

export default function AnnualReview({ year }: { year: number }) {
  const router = useRouter();
  const storageKey = `riff:annual-review:${year}`;

  // Loaded from this browser after the first paint (the server has none)
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [host, setHost] = useState("letsriff.app");
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (stored) setSaved({ ...EMPTY, ...(JSON.parse(stored) as Saved) });
    } catch {
      // No storage (a private window): the review lives for this visit only
    }
    setHost(window.location.host);
    setLoaded(true);
  }, [storageKey]);
  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      // Nothing to do without storage
    }
  }, [loaded, saved, storageKey]);

  const { answers, at } = saved;
  const step = at >= 0 && at < DONE ? STEPS[at] : null;
  const go = useCallback(
    (to: number) =>
      setSaved((prev) => ({
        ...prev,
        at: Math.max(INTRO, Math.min(DONE, to)),
      })),
    []
  );
  const setAnswer = (id: string, value: string) =>
    setSaved((prev) => ({
      ...prev,
      answers: { ...prev.answers, [id]: value },
    }));

  // Each new question starts at the top with the cursor in the answer
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (step) inputRef.current?.focus({ preventScroll: true });
  }, [at, step]);

  const started = Object.keys(answers).length > 0;
  const monthNotes = useMemo(
    () =>
      MONTHS.map((month, index) => ({
        month,
        text: (answers[`month-${index}`] ?? "").trim(),
      })).filter((entry) => entry.text),
    [answers]
  );

  // ── The card image, ready before the tap (phones only open the share
  // sheet straight from one) ──────────────────────────────────────────────
  const imageRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<Blob | null>(null);
  const [imageReady, setImageReady] = useState(false);
  useEffect(() => {
    if (at !== DONE) return;
    setImageReady(false);
    const timer = window.setTimeout(async () => {
      const node = imageRef.current;
      if (!node) return;
      try {
        await document.fonts?.ready;
        blobRef.current = await renderCardImage(node);
        setImageReady(true);
      } catch {
        blobRef.current = null;
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [at, saved.answers.line, saved.answers.misogi, saved.name, saved.accent]);

  const saveCard = async () => {
    if (!blobRef.current) return;
    await saveImage(blobRef.current, `annual-review-${year}.png`);
  };

  // ── Keeping the review: it becomes a draft piece in the writer's Riff ──
  const [keeping, setKeeping] = useState<
    "idle" | "saving" | "signin" | "failed"
  >("idle");
  const keep = async () => {
    setKeeping("saving");
    try {
      const response = await fetch("/api/pieces/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `My ${year} Annual Review`,
          content: reviewHtml(answers),
          excerpt: (answers.line ?? "").trim(),
        }),
      });
      if (response.status === 401) {
        setKeeping("signin");
        return;
      }
      if (!response.ok) throw new Error("create failed");
      const { piece } = (await response.json()) as { piece: { id: string } };
      router.push(`/write/${piece.id}`);
    } catch {
      setKeeping("failed");
    }
  };

  // ── Intro ──────────────────────────────────────────────────────────────
  if (at === INTRO) {
    return (
      <main
        className="ar ar-intro"
        style={{ "--ar-accent": ACCENTS.green } as CSSProperties}
      >
        <p className="ar-kicker">Riff · Annual Review</p>
        <h1>
          Your {year},
          <br />
          in your own words.
        </h1>
        <p className="ar-lede">
          Every app is handing you a recap it computed about you. This one you
          write. Twelve months, eleven questions, about forty minutes. You leave
          with a real review of your year, and a card to share.
        </p>
        <button type="button" className="ar-go" onClick={() => go(0)}>
          {started ? "Pick up where you left off" : "Start my review"}
        </button>
        <ol className="ar-chapters">
          {CHAPTERS.map((chapter) => {
            const first = STEPS.find((s) => s.chapter === chapter);
            return (
              <li key={chapter}>
                <strong>{chapter}</strong>
                {first?.after && <span>after {first.after}</span>}
              </li>
            );
          })}
        </ol>
        <p className="ar-fine">
          Built on methods these people have shared publicly. Riff isn&rsquo;t
          affiliated with any of them. Your answers stay on this device until
          you choose to keep them.
        </p>
      </main>
    );
  }

  // ── Done ───────────────────────────────────────────────────────────────
  if (at === DONE) {
    const words = wordCount(answers);
    return (
      <main
        className="ar ar-done"
        style={{ "--ar-accent": "#FFFFFF" } as CSSProperties}
      >
        <p className="ar-kicker">Riff · Annual Review</p>
        <h1>That&rsquo;s your {year}.</h1>
        <p className="ar-lede">
          {words.toLocaleString("en-US")} words across {monthsAnswered(answers)}{" "}
          months. You wrote that. Here&rsquo;s your card, and the whole review
          underneath.
        </p>

        <section className="ar-share">
          <div className="ar-card-frame">
            <ReviewCard year={year} saved={saved} host={host} />
          </div>
          <div className="ar-share-tools">
            <label className="ar-field">
              <span>Your name on the card</span>
              <input
                type="text"
                value={saved.name}
                maxLength={40}
                placeholder="Optional"
                onChange={(event) =>
                  setSaved((prev) => ({ ...prev, name: event.target.value }))
                }
              />
            </label>
            <button
              type="button"
              className="ar-quiet"
              onClick={() =>
                setSaved((prev) => ({ ...prev, accent: prev.accent + 1 }))
              }
            >
              Change color
            </button>
            <button
              type="button"
              className="ar-go"
              disabled={!imageReady}
              onClick={saveCard}
            >
              {imageReady ? "Save my card" : "Making your card…"}
            </button>
            <p className="ar-fine">
              The card shows your one line and your misogi. Nothing else you
              wrote is on it.
            </p>
          </div>
        </section>

        <section className="ar-review">
          <h2>My {year} Annual Review</h2>
          {answered(answers, "line") && (
            <blockquote>{answers.line.trim()}</blockquote>
          )}
          {monthNotes.length > 0 && (
            <>
              <h3>The year, month by month</h3>
              {monthNotes.map(({ month, text }) => (
                <p key={month}>
                  <strong>{month}.</strong> {text}
                </p>
              ))}
            </>
          )}
          {STEPS.filter((s) => s.heading && answered(answers, s.id)).map(
            (s) => (
              <div key={s.id}>
                <h3>{s.heading}</h3>
                {answers[s.id]
                  .split(/\n\s*\n/)
                  .filter((part) => part.trim())
                  .map((part) => (
                    <p key={part}>{part.trim()}</p>
                  ))}
              </div>
            )
          )}
        </section>

        <section className="ar-keep">
          <h2>Keep it.</h2>
          <p>
            Put this in your Riff as a draft you can polish, add photos to, and
            share with the people you write with. Next December you&rsquo;ll
            want to read it.
          </p>
          <button
            type="button"
            className="ar-go"
            disabled={keeping === "saving"}
            onClick={keep}
          >
            {keeping === "saving" ? "Saving…" : "Keep my review in Riff"}
          </button>
          {keeping === "signin" && (
            <p className="ar-note">
              You need a Riff account to keep it.{" "}
              <Link href="/login">Sign in or sign up</Link>, then come back to
              this page: your answers are saved on this device.
            </p>
          )}
          {keeping === "failed" && (
            <p className="ar-note">
              That didn&rsquo;t save. Your answers are still here; try again.
            </p>
          )}
          <div className="ar-row">
            <button type="button" className="ar-quiet" onClick={() => go(0)}>
              Edit my answers
            </button>
            <button
              type="button"
              className="ar-quiet"
              onClick={() => {
                if (window.confirm("Clear this review and start again?")) {
                  setSaved(EMPTY);
                }
              }}
            >
              Start over
            </button>
          </div>
        </section>

        {/* Unseen: the full-size card the image is made from */}
        <div className="ar-offscreen" aria-hidden="true">
          <div ref={imageRef}>
            <ReviewCard year={year} saved={saved} host={host} />
          </div>
        </div>
      </main>
    );
  }

  // ── A question ─────────────────────────────────────────────────────────
  if (!step) return null;
  const value = answers[step.id] ?? "";
  const isLast = at === DONE - 1;
  return (
    <main
      className="ar ar-step"
      style={{ "--ar-accent": step.accent } as CSSProperties}
    >
      <header className="ar-bar">
        <button
          type="button"
          className="ar-back"
          aria-label="Back"
          onClick={() => go(at - 1)}
        >
          ←
        </button>
        <span className="ar-where">
          {at + 1} / {DONE}
        </span>
        <span className="ar-meter" aria-hidden="true">
          <span style={{ width: `${((at + 1) / DONE) * 100}%` }} />
        </span>
      </header>

      {/* Keyed so each question arrives fresh */}
      <div className="ar-question" key={step.id}>
        <p className="ar-kicker">
          {step.chapter}
          {step.after && <span> · after {step.after}</span>}
        </p>
        <h1>{step.question}</h1>
        {/* The twelve months at a glance: filled once written */}
        {step.id.startsWith("month-") && (
          <ol className="ar-dots" aria-label="Months written so far">
            {MONTHS.map((month, index) => (
              <li
                key={month}
                className={[
                  answered(answers, `month-${index}`) ? "ar-dot-done" : "",
                  step.id === `month-${index}` ? "ar-dot-now" : "",
                ].join(" ")}
              >
                <button
                  type="button"
                  aria-label={month}
                  title={month}
                  onClick={() => go(index)}
                >
                  {month[0]}
                </button>
              </li>
            ))}
          </ol>
        )}
        <p className="ar-nudge">{step.nudge}</p>

        {step.showMonths && monthNotes.length > 0 && (
          <details className="ar-months" open>
            <summary>Your year so far</summary>
            <ul>
              {monthNotes.map(({ month, text }) => (
                <li key={month}>
                  <strong>{month}</strong> {text}
                </li>
              ))}
            </ul>
          </details>
        )}

        <textarea
          ref={inputRef}
          value={value}
          rows={step.short ? 2 : 6}
          placeholder={step.placeholder}
          onChange={(event) => setAnswer(step.id, event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              go(at + 1);
            }
          }}
        />

        <div className="ar-row">
          <button type="button" className="ar-go" onClick={() => go(at + 1)}>
            {isLast ? "Finish" : value.trim() ? "Next" : "Skip"}
          </button>
          <span className="ar-hint">⌘ + Enter</span>
        </div>
      </div>
    </main>
  );
}
