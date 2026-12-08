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
  DEFAULT_SCORE,
  PARTS,
  answered,
  given,
  questionCount,
  reviewHtml,
  stepsFor,
  wordCount,
  type Answers,
  type Depth,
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
  // The essentials, or every question
  depth: Depth;
  // Between parts: one is done and the next hasn't begun. A place to stop.
  paused: boolean;
}

// A filled-in card, to show on the front door what the writer will make
const SAMPLE: Saved = {
  answers: {
    title: "The year I stopped waiting to feel ready.",
    big: "Run my first marathon.",
  },
  scores: { health: 7, work: 8, money: 5, love: 9, friends: 6, fun: 4 },
  at: "intro",
  name: "Your name",
  accent: 2,
  photo: null,
  counted: [],
  depth: "core",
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
  depth: "core",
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

/** The card people share: the year, its title, its shape, the way in. */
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
  const line = (saved.answers.title ?? "").trim();
  const big = (saved.answers.big ?? "").trim();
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
        <p className="ar-card-line" style={{ fontSize: lineSize }}>
          {line || "The year I…"}
        </p>
        <div className="ar-card-low">
          <div className="ar-card-facts">
            {big && (
              <p>
                <span>The big one for {year + 1}</span>
                {big}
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

  // Three looks to compare. The default is a block of colour on every
  // screen. ?look=riff is the app's standard look throughout (white page,
  // standard type and buttons). ?look=mix keeps the colour for the front
  // door, the stop screens and the finish, and writes on the standard look.
  const [look, setLook] = useState("");
  const [writeLook, setWriteLook] = useState("");
  useEffect(() => {
    const chosen = new URLSearchParams(window.location.search).get("look");
    if (chosen === "riff") setLook(" ar-riff");
    if (chosen === "riff" || chosen === "mix") setWriteLook(" ar-riff");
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
  const steps = stepsFor(saved.depth);
  const index = steps.findIndex((s) => s.id === at);
  const step = index >= 0 ? steps[index] : null;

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
  const start = (depth: Depth) => {
    count("started");
    setSaved((prev) => ({
      ...prev,
      depth,
      paused: false,
      at: stepsFor(depth)[0].id,
    }));
  };
  const next = () => {
    if (at === INTRO) {
      // Picking up again, at the depth already chosen
      count("started");
      goTo(steps[0].id);
      return;
    }
    // Leaving the scorecard keeps the scores as they stand, moved or not
    if (step?.kind === "scores" && !scores) {
      setSaved((prev) => ({
        ...prev,
        scores: Object.fromEntries(AREAS.map((a) => [a.id, DEFAULT_SCORE])),
      }));
    }
    if (index === steps.length - 1) {
      count("finished");
      goTo(DONE);
    } else if (index >= 0) {
      const upcoming = steps[index + 1];
      // The end of a part is a place to stop
      const stop = upcoming.part !== steps[index].part;
      setSaved((prev) => ({ ...prev, at: upcoming.id, paused: stop }));
    }
  };
  const back = () => {
    if (at === DONE) goTo(steps[steps.length - 1].id);
    else if (index > 0) goTo(steps[index - 1].id);
    else goTo(INTRO);
  };
  // After the essentials: the rest of the questions, from the first screen
  // that still has one unanswered
  const goDeeper = () => {
    const all = stepsFor("full");
    const first =
      all.find((s) =>
        s.kind === "group"
          ? given(saved.answers, s.items).length < s.items.length
          : s.kind === "text"
            ? !answered(saved.answers, s.id)
            : s.kind === "scores"
              ? !saved.scores
              : false
      ) ?? all[0];
    setSaved((prev) => ({
      ...prev,
      depth: "full",
      paused: false,
      at: first.id,
    }));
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
    // Two ways in: the essentials, or every question
    const startButtons = started ? (
      <div className="ar-start">
        <button type="button" className="ar-go" onClick={next}>
          Pick up where you left off
        </button>
      </div>
    ) : (
      <div className="ar-start">
        <button type="button" className="ar-go" onClick={() => start("core")}>
          Start with the essentials
          <small>{questionCount("core")} questions</small>
        </button>
        <button
          type="button"
          className="ar-go ar-go-alt"
          onClick={() => start("full")}
        >
          Do the full review
          <small>{questionCount("full")} questions</small>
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
          Remember the year you just had, work out what it meant, and decide
          what you want from the next one. Take as long as you like, and stop
          whenever: it saves as you go.
        </p>
        {startButtons}
        <p className="ar-fine">
          No account needed to start. Your answers stay on this device until you
          choose to keep them.
        </p>

        <section className="ar-how">
          <h2>Here&rsquo;s what you&rsquo;ll do</h2>
          <ol>
            {PARTS.map(({ title, what }, n) => (
              <li key={title}>
                <span className="ar-how-n">{n + 1}</span>
                <div>
                  <strong>{title}</strong>
                  <p>{what}</p>
                </div>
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
                as one piece that&rsquo;s private until you decide otherwise.
                Keep it, polish it, share the parts you want, and reread it next
                December.
              </li>
              <li>
                <strong>Your card.</strong> The year&rsquo;s title, your one big
                thing and the shape of your scores, made to share. Nothing else
                you write goes on it.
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

  // What was remembered in part one, to write from in part two
  const remembered = stepsFor("full").flatMap((s) =>
    s.kind === "group" && s.part === 0 ? given(answers, s.items) : []
  );
  const recap = remembered.length > 0 && (
    <ul className="ar-recap-awards">
      {remembered.map((item) => (
        <li key={item.id}>
          <span>{item.label}</span>
          {answers[item.id].trim()}
        </li>
      ))}
    </ul>
  );
  const answeredCount = stepsFor("full").reduce(
    (sum, s) =>
      sum +
      (s.kind === "group"
        ? given(answers, s.items).length
        : s.kind === "text" && answered(answers, s.id)
          ? 1
          : s.kind === "scores" && scores
            ? 1
            : 0),
    0
  );
  const more = questionCount("full") - answeredCount;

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
          {answeredCount} {answeredCount === 1 ? "question" : "questions"}{" "}
          answered, {wordCount(answers).toLocaleString("en-US")} words. You
          wrote that. Here&rsquo;s your card, and the whole review underneath.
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
              The card shows your photo, the year&rsquo;s title, your big thing
              for next year and the shape of your scores. Nothing else you wrote
              is on it.
            </p>
          </div>
        </section>

        <section className="ar-review">
          <h2>My {year} Annual Review</h2>
          {answered(answers, "title") && (
            <blockquote>{answers.title.trim()}</blockquote>
          )}
          {photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="ar-review-shot" src={photoUrl} alt="" />
          )}
          {stepsFor("full").map((s) => {
            if (s.kind === "group") {
              const items = given(answers, s.items);
              return items.length ? (
                <div key={s.id}>
                  <h3>{s.heading}</h3>
                  <ul className="ar-recap-awards">
                    {items.map((item) => (
                      <li key={item.id}>
                        <span>{item.label}</span>
                        {answers[item.id].trim()}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            }
            if (s.kind === "scores") {
              return scores ? (
                <div key={s.id}>
                  <h3>{s.heading}</h3>
                  <YearShape scores={scores} size={280} labels />
                  <ul className="ar-recap-awards">
                    {AREAS.filter((a) => answered(answers, `why-${a.id}`)).map(
                      (a) => (
                        <li key={a.id}>
                          <span>
                            {a.label} · {scores[a.id] ?? DEFAULT_SCORE}
                          </span>
                          {answers[`why-${a.id}`].trim()}
                        </li>
                      )
                    )}
                  </ul>
                </div>
              ) : null;
            }
            return s.kind === "text" && s.heading && answered(answers, s.id) ? (
              <div key={s.id}>
                <h3>{s.heading}</h3>
                {answers[s.id]
                  .split(/\n\s*\n/)
                  .filter((part) => part.trim())
                  .map((part) => (
                    <p key={part}>{part.trim()}</p>
                  ))}
              </div>
            ) : null;
          })}
        </section>

        {more > 0 && (
          <section className="ar-keep">
            <h2>Go deeper.</h2>
            <p>
              There {more === 1 ? "is" : "are"} {more} more{" "}
              {more === 1 ? "question" : "questions"} if you want the full
              review: more to remember, more to make sense of. Everything
              you&rsquo;ve written stays.
            </p>
            <button type="button" className="ar-go" onClick={goDeeper}>
              Keep going
            </button>
          </section>
        )}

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

  // Between parts: one is done. A place to stop; the same screen greets the
  // writer when they come back.
  if (saved.paused) {
    const part = PARTS[step.part];
    return (
      <main
        className={`ar ar-step${look}`}
        style={{ "--ar-accent": step.accent } as CSSProperties}
      >
        <div className="ar-question ar-pause">
          <p className="ar-kicker">
            Part {step.part} of {PARTS.length} done ·{" "}
            {PARTS[step.part - 1]?.title}
          </p>
          <h1>Good place to stop.</h1>
          <p className="ar-lede">
            Or keep going. Your answers are saved on this device, so come back
            to this page any time and you&rsquo;ll be right here.
          </p>
          <div className="ar-next">
            <p className="ar-kicker">
              Next · part {step.part + 1} of {PARTS.length}
            </p>
            <strong>{part.title}</strong>
            <p>{part.what}</p>
          </div>
          <div className="ar-row">
            <button
              type="button"
              className="ar-go"
              onClick={() => setSaved((prev) => ({ ...prev, paused: false }))}
            >
              Keep going
            </button>
          </div>
        </div>
      </main>
    );
  }
  const isLast = index === steps.length - 1;
  // Whether this screen has anything on it yet (Next, or Skip)
  const hasAnswer =
    step.kind === "group"
      ? given(answers, step.items).length > 0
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
      className={`ar ar-step${writeLook}`}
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
          {PARTS[step.part].title} · {index + 1} / {steps.length}
        </span>
        <span className="ar-meter" aria-hidden="true">
          <span style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
        </span>
      </header>

      {/* Keyed so each screen arrives fresh */}
      <div className="ar-question" key={step.id}>
        <p className="ar-kicker">{step.chapter}</p>
        <h1>{step.question}</h1>
        <p className="ar-nudge">{step.nudge}</p>

        {step.kind === "group" && (
          <ol className="ar-ballot">
            {step.items.map((item, n) => (
              <li key={item.id}>
                <label htmlFor={`q-${item.id}`}>{item.label}</label>
                <textarea
                  id={`q-${item.id}`}
                  ref={n === 0 ? firstInput : undefined}
                  value={answers[item.id] ?? ""}
                  rows={2}
                  onChange={(event) => setAnswer(item.id, event.target.value)}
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
                    <input
                      type="text"
                      className="ar-why"
                      value={answers[`why-${area.id}`] ?? ""}
                      maxLength={200}
                      placeholder="Why?"
                      aria-label={`Why ${area.label} scored ${value}`}
                      onChange={(event) =>
                        setAnswer(`why-${area.id}`, event.target.value)
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {step.kind === "text" && (
          <>
            {step.part === 1 && recap && (
              <details className="ar-recap" open={step.id === "energy"}>
                <summary>What you remembered</summary>
                {recap}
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
