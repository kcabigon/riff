"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  IMAGE_HEIGHT,
  IMAGE_WIDTH,
  renderCardImage,
  saveImage,
} from "@/components/wrapped/save-image";
import { uploadImage } from "@/lib/upload-image";
import {
  ACCENTS,
  AREAS,
  AWARDS,
  DAYS,
  DEFAULT_SCORE,
  OUTLINE,
  STEPS,
  answered,
  awardsGiven,
  reviewHtml,
  threeWords,
  wordCount,
  type Answers,
  type Scores,
} from "./script";
import { addPhoto, clearPhotos, loadPhoto } from "./photos";
import { PENDING_KEY, reviewTitle, track, type ReviewEvent } from "./tracking";
import "./annual-review.css";

// PROTOTYPE. The Annual Review: a guided look back at your year that ends in
// a written review (a normal Riff piece) and a card to share. Answers and
// the photo are kept in this browser only until the writer chooses to keep
// the review in Riff, so anyone can start without an account.

const INTRO = "intro";
const DONE = "done";

const CARD_ACCENTS = Object.values(ACCENTS);

interface Saved {
  answers: Answers;
  // Null until the scorecard has been filled in
  scores: Scores | null;
  // "intro", a step's id, or "done"
  at: string;
  name: string;
  accent: number;
  // The photo of the year, by its id in the browser's store
  photo: string | null;
  // Events already counted from this browser, so each counts once
  counted: string[];
  // All in one sitting, or a little a day
  pace: "one" | "days";
  // Between sittings: the day's part is done and the next hasn't begun
  paused: boolean;
}

// A filled-in card, to show on the front door what the writer will make
const SAMPLE: Saved = {
  answers: {
    "word-1": "Loud",
    "word-2": "Tender",
    "word-3": "Unfinished",
    line: "The year I stopped waiting to feel ready.",
    misogi: "Run my first marathon.",
  },
  scores: { health: 7, work: 8, money: 5, love: 9, friends: 6, fun: 4 },
  at: "intro",
  name: "Your name",
  accent: 2,
  photo: null,
  counted: [],
  pace: "one",
  paused: false,
};

const EMPTY: Saved = {
  answers: {},
  scores: null,
  at: INTRO,
  name: "",
  accent: 0,
  photo: null,
  counted: [],
  pace: "one",
  paused: false,
};

/** The shape of a year: the six scores as a hexagon, one corner each. */
function YearShape({
  scores,
  size,
  labels = false,
}: {
  scores: Scores | null;
  size: number;
  labels?: boolean;
}) {
  // Room around the hexagon for the labels
  const pad = labels ? 34 : 4;
  const r = size / 2 - pad;
  const c = size / 2;
  const corner = (index: number, share: number) => {
    const angle = (Math.PI * 2 * index) / AREAS.length - Math.PI / 2;
    return [c + Math.cos(angle) * r * share, c + Math.sin(angle) * r * share];
  };
  const ring = (share: number) =>
    AREAS.map((_, i) => corner(i, share).join(",")).join(" ");
  const shape = AREAS.map((area, i) =>
    corner(i, (scores?.[area.id] ?? DEFAULT_SCORE) / 10).join(",")
  ).join(" ");
  return (
    <svg
      className="ar-shape"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`Scores: ${AREAS.map((a) => `${a.label} ${scores?.[a.id] ?? DEFAULT_SCORE}`).join(", ")}`}
    >
      <polygon points={ring(1)} className="ar-shape-ring" />
      <polygon points={ring(0.5)} className="ar-shape-ring" />
      {AREAS.map((area, i) => {
        const [x, y] = corner(i, 1);
        return (
          <line
            key={area.id}
            x1={c}
            y1={c}
            x2={x}
            y2={y}
            className="ar-shape-ring"
          />
        );
      })}
      <polygon points={shape} className="ar-shape-fill" />
      {labels &&
        AREAS.map((area, i) => {
          const [x, y] = corner(i, 1.22);
          return (
            <text key={area.id} x={x} y={y} className="ar-shape-label">
              {area.label}
            </text>
          );
        })}
    </svg>
  );
}

/** The card people share: the year, their words, their shape, the way in. */
function ReviewCard({
  year,
  saved,
  host,
  photoUrl,
}: {
  year: number;
  saved: Saved;
  host: string;
  photoUrl: string | null;
}) {
  const line = (saved.answers.line ?? "").trim();
  const misogi = (saved.answers.misogi ?? "").trim();
  const words = threeWords(saved.answers);
  // A long line is set smaller so it always fits (less room under a photo)
  const lineSize = photoUrl
    ? line.length > 90
      ? 15
      : line.length > 50
        ? 18
        : 22
    : line.length > 110
      ? 20
      : line.length > 60
        ? 25
        : 31;
  return (
    <div
      className={photoUrl ? "ar-card ar-card-photo" : "ar-card"}
      style={
        {
          width: IMAGE_WIDTH,
          height: IMAGE_HEIGHT,
          "--ar-accent": CARD_ACCENTS[saved.accent % CARD_ACCENTS.length],
        } as CSSProperties
      }
    >
      {photoUrl && (
        // A photo from this device, never a served image
        // eslint-disable-next-line @next/next/no-img-element
        <img className="ar-card-shot" src={photoUrl} alt="" />
      )}
      <div className="ar-card-body">
        <p className="ar-card-kicker">My annual review</p>
        <p className="ar-card-year">{year}</p>
        {words.length > 0 && (
          <p className="ar-card-words">{words.join(" · ")}</p>
        )}
        <p className="ar-card-line" style={{ fontSize: lineSize }}>
          {line || "The year I…"}
        </p>
        <div className="ar-card-low">
          <div className="ar-card-facts">
            {misogi && (
              <p>
                <span>The big one for {year + 1}</span>
                {misogi}
              </p>
            )}
          </div>
          {saved.scores && <YearShape scores={saved.scores} size={84} />}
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

  // ?look=riff shows the same review in the app's standard look (white page,
  // standard type and buttons), to compare against the colour blocks
  const [look, setLook] = useState("");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("look") === "riff") {
      setLook(" ar-riff");
    }
  }, []);

  // The app's own header for public pages, in the standard look only
  const riffHeader = look && (
    <header className="ar-top">
      <Link href="/">
        <Image
          src="/images/riff_logo_black_shadow.svg"
          alt="Riff"
          width={44}
          height={28}
        />
      </Link>
    </header>
  );

  const { answers, at, scores } = saved;
  const index = STEPS.findIndex((s) => s.id === at);
  const step = index >= 0 ? STEPS[index] : null;

  // Counts an event once per browser (see tracking.ts)
  const countedRef = useRef<string[]>([]);
  useEffect(() => {
    countedRef.current = saved.counted;
  }, [saved.counted]);
  const count = useCallback(
    (event: ReviewEvent) => {
      if (countedRef.current.includes(event)) return;
      countedRef.current = [...countedRef.current, event];
      track(event, year);
      setSaved((prev) =>
        prev.counted.includes(event)
          ? prev
          : { ...prev, counted: [...prev.counted, event] }
      );
    },
    [year]
  );

  const goTo = useCallback((to: string) => {
    setSaved((prev) => ({ ...prev, at: to }));
  }, []);
  const start = (pace: Saved["pace"]) => {
    count("started");
    setSaved((prev) => ({ ...prev, pace, paused: false, at: STEPS[0].id }));
  };
  const next = () => {
    if (at === INTRO) {
      // Picking up again, at the pace already chosen
      count("started");
      goTo(STEPS[0].id);
      return;
    }
    // Leaving the scorecard keeps the scores as they stand, moved or not
    if (step?.kind === "scores" && !scores) {
      setSaved((prev) => ({
        ...prev,
        scores: Object.fromEntries(AREAS.map((a) => [a.id, DEFAULT_SCORE])),
      }));
    }
    if (index === STEPS.length - 1) {
      count("finished");
      goTo(DONE);
    } else if (index >= 0) {
      const upcoming = STEPS[index + 1];
      // Spread out, the end of a day's part is a place to stop
      const stop = saved.pace === "days" && upcoming.day !== STEPS[index].day;
      setSaved((prev) => ({ ...prev, at: upcoming.id, paused: stop }));
    }
  };
  const back = () => {
    if (at === DONE) goTo(STEPS[STEPS.length - 1].id);
    else if (index > 0) goTo(STEPS[index - 1].id);
    else goTo(INTRO);
  };
  // A step from an older version of the script
  useEffect(() => {
    if (loaded && at !== INTRO && at !== DONE && !step) goTo(INTRO);
  }, [loaded, at, step, goTo]);

  const setAnswer = (id: string, value: string) =>
    setSaved((prev) => ({
      ...prev,
      answers: { ...prev.answers, [id]: value },
    }));
  const setScore = (id: string, value: number) =>
    setSaved((prev) => ({
      ...prev,
      scores: {
        ...Object.fromEntries(AREAS.map((a) => [a.id, DEFAULT_SCORE])),
        ...prev.scores,
        [id]: value,
      },
    }));

  // Arriving from someone's shared review
  useEffect(() => {
    if (!loaded) return;
    if (new URLSearchParams(window.location.search).get("from") === "share") {
      count("arrived_from_share");
    }
  }, [loaded, count]);

  // Each new screen starts at the top with the cursor in its first answer
  const firstInput = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    firstInput.current?.focus({ preventScroll: true });
  }, [at]);

  // ── The photo: shown from the browser's own copy ───────────────────────
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    let made: string | null = null;
    if (!saved.photo) {
      setPhotoUrl(null);
      return;
    }
    void loadPhoto(saved.photo)
      .then((blob) => {
        if (cancelled || !blob) return;
        made = URL.createObjectURL(blob);
        setPhotoUrl(made);
      })
      .catch(() => {
        // A photo the browser no longer has is simply not shown
      });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [saved.photo]);

  const [picking, setPicking] = useState<"idle" | "adding" | "failed">("idle");
  const pick = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setPicking("adding");
    try {
      const id = await addPhoto(file);
      setSaved((prev) => ({ ...prev, photo: id }));
      setPicking("idle");
    } catch {
      setPicking("failed");
    }
  };
  const dropPhoto = () => {
    void clearPhotos().catch(() => {});
    setSaved((prev) => ({ ...prev, photo: null }));
  };

  const words = threeWords(answers);
  const awards = awardsGiven(answers);
  const started = Object.keys(answers).length > 0 || !!saved.photo;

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
        const shot = node.querySelector("img");
        if (shot && !shot.complete) await shot.decode().catch(() => {});
        blobRef.current = await renderCardImage(node);
        setImageReady(true);
      } catch {
        blobRef.current = null;
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [at, answers, scores, saved.name, saved.accent, photoUrl]);

  const saveCard = async () => {
    if (!blobRef.current) return;
    count("card_saved");
    await saveImage(blobRef.current, `annual-review-${year}.png`);
  };

  // ── Keeping the review: it becomes a draft piece in the writer's Riff,
  // its photo uploaded and placed at the top ─────────────────────────────
  const [keeping, setKeeping] = useState<
    "idle" | "saving" | "signin" | "failed"
  >("idle");
  const keep = useCallback(async () => {
    setKeeping("saving");
    try {
      // Signed in? (Asked first, so nothing is uploaded for a stranger.)
      const probe = await fetch("/api/upload/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType: "image/jpeg", size: 1 }),
      });
      if (probe.status === 401) {
        // Remembered, so Riff can bring them back here after signing in
        try {
          window.localStorage.setItem(PENDING_KEY, String(year));
        } catch {
          // Without storage they find their own way back
        }
        setKeeping("signin");
        return;
      }

      let uploaded: string | null = null;
      if (saved.photo) {
        const blob = await loadPhoto(saved.photo);
        if (blob) {
          // A photo that fails to upload shouldn't cost the writer the review
          uploaded = await uploadImage(blob, {
            contentType: blob.type || "image/jpeg",
          }).catch(() => null);
        }
      }

      const response = await fetch("/api/pieces/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: reviewTitle(year),
          content: reviewHtml(saved.answers, saved.scores, uploaded),
          excerpt: (saved.answers.line ?? "").trim(),
        }),
      });
      if (!response.ok) throw new Error("create failed");
      const { piece } = (await response.json()) as { piece: { id: string } };
      try {
        window.localStorage.removeItem(PENDING_KEY);
      } catch {
        // Nothing to clear
      }
      count("kept");
      router.push(`/write/${piece.id}`);
    } catch {
      setKeeping("failed");
    }
  }, [saved.photo, saved.answers, saved.scores, year, count, router]);

  // Back from signing in (Riff's home sends them here with ?keep=1): finish
  // the save they asked for
  const resumed = useRef(false);
  useEffect(() => {
    if (!loaded || resumed.current || at !== DONE) return;
    if (new URLSearchParams(window.location.search).get("keep") !== "1") return;
    resumed.current = true;
    void keep();
  }, [loaded, at, keep]);

  // ── Intro ──────────────────────────────────────────────────────────────
  if (at === INTRO) {
    // Two ways in: all at once, or a little a day
    const startButtons = started ? (
      <div className="ar-start">
        <button type="button" className="ar-go" onClick={next}>
          Pick up where you left off
        </button>
      </div>
    ) : (
      <div className="ar-start">
        <button type="button" className="ar-go" onClick={() => start("one")}>
          Do it in one sitting
          <small>About 20 minutes</small>
        </button>
        <button
          type="button"
          className="ar-go ar-go-alt"
          onClick={() => start("days")}
        >
          Spread it over {DAYS.length} days
          <small>About 5 minutes a day</small>
        </button>
      </div>
    );
    return (
      <main
        className={`ar ar-intro${look}`}
        style={{ "--ar-accent": ACCENTS.green } as CSSProperties}
      >
        {riffHeader}
        <p className="ar-kicker">Riff · Annual Review</p>
        <h1>
          Your {year},
          <br />
          in your own words.
        </h1>
        <p className="ar-lede">
          Twenty minutes to look back on your year, in writing, and decide what
          you want from the next one. You leave with a review that&rsquo;s yours
          to keep and a card to share.
        </p>
        {startButtons}
        <p className="ar-fine">
          No account needed to start. Your answers stay on this device until you
          choose to keep them.
        </p>

        <section className="ar-how">
          <h2>Here&rsquo;s what you&rsquo;ll do</h2>
          <ol>
            {OUTLINE.map(({ title, what, minutes }, n) => (
              <li key={title}>
                <span className="ar-how-n">{n + 1}</span>
                <div>
                  <strong>{title}</strong>
                  <p>{what}</p>
                </div>
                <span className="ar-how-time">{minutes} min</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="ar-how">
          <h2>What you leave with</h2>
          <div className="ar-leave">
            <div className="ar-card-frame ar-card-sample">
              <ReviewCard
                year={year}
                saved={SAMPLE}
                host={host}
                photoUrl={null}
              />
            </div>
            <ul>
              <li>
                <strong>Your review.</strong> Everything you wrote, put together
                as one piece you can keep, polish and reread next December.
              </li>
              <li>
                <strong>Your card.</strong> The year in three words, one line
                and one shape, made to share. Nothing else you write goes on it.
              </li>
            </ul>
          </div>
        </section>

        <section className="ar-how">
          <h2>Why bother</h2>
          <p className="ar-lede">
            Most years blur. Writing one down is how you find out what actually
            mattered, and it means next year&rsquo;s plans come from what
            happened, not from what you wish had.
          </p>
          {startButtons}
        </section>
      </main>
    );
  }

  // What's been said so far, to read back or to write from
  const yearSoFar = (
    <>
      {words.length > 0 && (
        <p className="ar-recap-words">{words.join(" · ")}</p>
      )}
      {awards.length > 0 && (
        <ul className="ar-recap-awards">
          {awards.map(({ id, label, winner }) => (
            <li key={id}>
              <span>{label}</span>
              {winner}
            </li>
          ))}
        </ul>
      )}
      {scores && (
        <ul className="ar-recap-scores">
          {AREAS.map((area) => (
            <li key={area.id}>
              <span>{area.label}</span>
              {scores[area.id] ?? DEFAULT_SCORE}
            </li>
          ))}
        </ul>
      )}
    </>
  );

  // ── Done ───────────────────────────────────────────────────────────────
  if (at === DONE) {
    return (
      <main
        className={`ar ar-done${look}`}
        style={{ "--ar-accent": "#FFFFFF" } as CSSProperties}
      >
        {riffHeader}
        <p className="ar-kicker">Riff · Annual Review</p>
        <h1>That&rsquo;s your {year}.</h1>
        <p className="ar-lede">
          {awards.length} {awards.length === 1 ? "award" : "awards"} and{" "}
          {wordCount(answers).toLocaleString("en-US")} words. You wrote that.
          Here&rsquo;s your card, and the whole review underneath.
        </p>

        <section className="ar-share">
          <div className="ar-card-frame">
            <ReviewCard
              year={year}
              saved={saved}
              host={host}
              photoUrl={photoUrl}
            />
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
              The card shows your photo, three words, one line, your big thing
              for next year and the shape of your scores. Nothing else you wrote
              is on it.
            </p>
          </div>
        </section>

        <section className="ar-review">
          <h2>My {year} Annual Review</h2>
          {answered(answers, "line") && (
            <blockquote>{answers.line.trim()}</blockquote>
          )}
          {photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="ar-review-shot" src={photoUrl} alt="" />
          )}
          {words.length > 0 && (
            <p>
              <strong>In three words:</strong> {words.join(", ")}.
            </p>
          )}
          {awards.length > 0 && (
            <>
              <h3>The awards</h3>
              <ul className="ar-recap-awards">
                {awards.map(({ id, label, winner }) => (
                  <li key={id}>
                    <span>{label}</span>
                    {winner}
                  </li>
                ))}
              </ul>
            </>
          )}
          {scores && (
            <>
              <h3>The scorecard</h3>
              <YearShape scores={scores} size={280} labels />
            </>
          )}
          {STEPS.map((s) =>
            s.kind === "text" && s.heading && answered(answers, s.id) ? (
              <div key={s.id}>
                <h3>{s.heading}</h3>
                {answers[s.id]
                  .split(/\n\s*\n/)
                  .filter((part) => part.trim())
                  .map((part) => (
                    <p key={part}>{part.trim()}</p>
                  ))}
              </div>
            ) : null
          )}
        </section>

        <section className="ar-keep">
          <h2>Keep it.</h2>
          <p>
            Put this in your Riff as a draft. Polish it, share it with the
            people you write with, or publish it and send the link. Next
            December you&rsquo;ll want to read it.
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
              <Link href="/login">Sign in or sign up</Link>. Your review is
              saved on this device, and Riff will bring you back here to finish.
            </p>
          )}
          {keeping === "failed" && (
            <p className="ar-note">
              That didn&rsquo;t save. Your answers are still here; try again.
            </p>
          )}
          <div className="ar-row">
            <button type="button" className="ar-quiet" onClick={back}>
              Edit my answers
            </button>
            <button
              type="button"
              className="ar-quiet"
              onClick={() => {
                if (window.confirm("Clear this review and start again?")) {
                  void clearPhotos().catch(() => {});
                  setSaved({ ...EMPTY, counted: saved.counted });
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
            <ReviewCard
              year={year}
              saved={saved}
              host={host}
              photoUrl={photoUrl}
            />
          </div>
        </div>
      </main>
    );
  }

  // ── A step ─────────────────────────────────────────────────────────────
  if (!step) return null;

  // Between sittings: today's part is done. The same screen greets the
  // writer when they come back.
  if (saved.paused && saved.pace === "days") {
    const day = DAYS[step.day - 1];
    return (
      <main
        className={`ar ar-step${look}`}
        style={{ "--ar-accent": step.accent } as CSSProperties}
      >
        <div className="ar-question ar-pause">
          <p className="ar-kicker">
            Day {step.day - 1} of {DAYS.length} done
          </p>
          <h1>That&rsquo;s it for today.</h1>
          <p className="ar-lede">
            Your answers are saved on this device. Come back to this page
            tomorrow and you&rsquo;ll be right here.
          </p>
          <div className="ar-next">
            <p className="ar-kicker">
              Day {step.day} · about {day.minutes} minutes
            </p>
            <strong>{day.title}</strong>
            <p>{day.what}</p>
          </div>
          <div className="ar-row">
            <button
              type="button"
              className="ar-go"
              onClick={() => setSaved((prev) => ({ ...prev, paused: false }))}
            >
              Start day {step.day}
            </button>
            <button
              type="button"
              className="ar-quiet"
              onClick={() =>
                setSaved((prev) => ({ ...prev, pace: "one", paused: false }))
              }
            >
              Finish it all now
            </button>
          </div>
          <p className="ar-fine">
            Riff can&rsquo;t remind you yet, so set yourself a reminder.
          </p>
        </div>
      </main>
    );
  }
  const isLast = index === STEPS.length - 1;
  // Whether this screen has anything on it yet (Next, or Skip)
  const hasAnswer =
    step.kind === "words"
      ? words.length > 0
      : step.kind === "ballot"
        ? awards.length > 0
        : step.kind === "photo"
          ? !!saved.photo
          : step.kind === "scores"
            ? true
            : answered(answers, step.id);
  const onEnter = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      next();
    }
  };

  return (
    <main
      className={`ar ar-step${look}`}
      style={{ "--ar-accent": step.accent } as CSSProperties}
    >
      <header className="ar-bar">
        <button
          type="button"
          className="ar-back"
          aria-label="Back"
          onClick={back}
        >
          ←
        </button>
        <span className="ar-where">
          {saved.pace === "days" && `Day ${step.day} of ${DAYS.length} · `}
          {index + 1} / {STEPS.length}
        </span>
        <span className="ar-meter" aria-hidden="true">
          <span style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
        </span>
      </header>

      {/* Keyed so each screen arrives fresh */}
      <div className="ar-question" key={step.id}>
        <p className="ar-kicker">{step.chapter}</p>
        <h1>{step.question}</h1>
        <p className="ar-nudge">{step.nudge}</p>

        {step.kind === "words" && (
          <div className="ar-words">
            {["word-1", "word-2", "word-3"].map((id, n) => (
              <input
                key={id}
                ref={n === 0 ? firstInput : undefined}
                type="text"
                value={answers[id] ?? ""}
                maxLength={24}
                placeholder={["One", "Two", "Three"][n]}
                aria-label={`Word ${n + 1}`}
                onChange={(event) => setAnswer(id, event.target.value)}
                onKeyDown={onEnter}
              />
            ))}
          </div>
        )}

        {step.kind === "ballot" && (
          <ol className="ar-ballot">
            {AWARDS.map((award, n) => (
              <li key={award.id}>
                <label htmlFor={`award-${award.id}`}>{award.label}</label>
                <input
                  id={`award-${award.id}`}
                  ref={n === 0 ? firstInput : undefined}
                  type="text"
                  value={answers[`award-${award.id}`] ?? ""}
                  maxLength={120}
                  placeholder="And the winner is…"
                  onChange={(event) =>
                    setAnswer(`award-${award.id}`, event.target.value)
                  }
                  onKeyDown={onEnter}
                />
              </li>
            ))}
          </ol>
        )}

        {step.kind === "photo" && (
          <div className="ar-photo">
            {photoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="Your photo of the year" />
            )}
            <div className="ar-row">
              <label className="ar-go ar-pick">
                {saved.photo ? "Choose a different one" : "Choose a photo"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => {
                    void pick(event.target.files);
                    event.target.value = "";
                  }}
                />
              </label>
              {saved.photo && (
                <button type="button" className="ar-quiet" onClick={dropPhoto}>
                  Remove
                </button>
              )}
            </div>
            {picking === "adding" && <p className="ar-fine">Adding…</p>}
            {picking === "failed" && (
              <p className="ar-fine">
                That file couldn&rsquo;t be read as a photo. Try another.
              </p>
            )}
          </div>
        )}

        {step.kind === "scores" && (
          <div className="ar-scores">
            <YearShape scores={scores} size={240} labels />
            <ul>
              {AREAS.map((area) => {
                const value = scores?.[area.id] ?? DEFAULT_SCORE;
                return (
                  <li key={area.id}>
                    <label htmlFor={`score-${area.id}`}>{area.label}</label>
                    <input
                      id={`score-${area.id}`}
                      type="range"
                      min={1}
                      max={10}
                      step={1}
                      value={value}
                      onChange={(event) =>
                        setScore(area.id, Number(event.target.value))
                      }
                    />
                    <output>{value}</output>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {step.kind === "text" && (
          <>
            {step.showYear && (words.length > 0 || awards.length > 0) && (
              <details className="ar-recap" open>
                <summary>Your year so far</summary>
                {yearSoFar}
              </details>
            )}
            <textarea
              ref={firstInput}
              value={answers[step.id] ?? ""}
              rows={step.short ? 2 : 6}
              placeholder={step.placeholder}
              onChange={(event) => setAnswer(step.id, event.target.value)}
              onKeyDown={onEnter}
            />
          </>
        )}

        <div className="ar-row">
          <button
            type="button"
            className="ar-go"
            disabled={picking === "adding"}
            onClick={next}
          >
            {isLast ? "Finish" : hasAnswer ? "Next" : "Skip"}
          </button>
          <span className="ar-hint">⌘ + Enter</span>
        </div>
      </div>
    </main>
  );
}
