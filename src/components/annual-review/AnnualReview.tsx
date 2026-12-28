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
  CHAPTERS,
  DEFAULT_SCORE,
  PARTS,
  STEPS,
  answered,
  essaySections,
  fill,
  lowQuestions,
  lowestArea,
  noteParagraphs,
  reelLines,
  reviewHtml,
  wordCount,
  type Answers,
  type Scores,
} from "./script";
import { addPhoto, clearPhotos, loadPhoto } from "./photos";
import { PENDING_KEY, reviewTitle, track, type ReviewEvent } from "./tracking";
import "./annual-review.css";

// PROTOTYPE. The Annual Review: a short warm-up, then eight chapters the
// writer writes, ending in an essay (a normal Riff piece, private) and a
// card made to share. Answers and the photo are kept in this browser only
// until the writer chooses to keep the review in Riff, so anyone can start
// without an account.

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
  // At a stop point: a place to put it down. The same screen greets the
  // writer when they come back.
  paused: boolean;
  // The area chapter 5 is about: the lowest score when the writer got there
  lowArea: string | null;
  // What the writer has taken off the card: photo, title, scores, big
  hide: string[];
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
  paused: false,
  lowArea: null,
  hide: [],
};

const EMPTY: Saved = {
  answers: {},
  scores: null,
  at: INTRO,
  name: "",
  accent: 0,
  photo: null,
  counted: [],
  paused: false,
  lowArea: null,
  hide: [],
};

// The big thing as one line for the card: its first sentence, kept short
const cardLine = (text: string) => {
  const first = text.trim().split(/\n|(?<=[.!?])\s/)[0] ?? "";
  return first.length > 90 ? `${first.slice(0, 88).trimEnd()}…` : first;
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
  // The writer chooses what goes on the card
  const shown = (part: string) => !saved.hide.includes(part);
  if (!shown("photo")) photoUrl = null;
  const line = shown("title") ? (saved.answers.title ?? "").trim() : "";
  const big = shown("big") ? cardLine(saved.answers.big ?? "") : "";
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
        {shown("title") && (
          <p className="ar-card-line" style={{ fontSize: lineSize }}>
            {line || "The year I…"}
          </p>
        )}
        <div className="ar-card-low">
          <div className="ar-card-facts">
            {big && (
              <p>
                <span>The big one for {year + 1}</span>
                {big}
              </p>
            )}
          </div>
          {saved.scores && shown("scores") && (
            <YearShape scores={saved.scores} size={84} />
          )}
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
  // v2: the warm-up and eight chapters (older answers don't carry over)
  const storageKey = `riff:annual-review:${year}:v2`;

  // Loaded from this browser after the first paint (the server has none)
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [host, setHost] = useState("letsriff.app");
  useEffect(() => {
    try {
      // ?new=1 hands the page to the next person with nothing on it
      const url = new URL(window.location.href);
      if (url.searchParams.get("new") === "1") {
        window.localStorage.removeItem(storageKey);
        void clearPhotos().catch(() => {});
        url.searchParams.delete("new");
        window.history.replaceState(null, "", url);
      }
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
    setSaved((prev) => ({ ...prev, at: to, paused: false }));
  }, []);
  const next = () => {
    if (at === INTRO) {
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
      // Some screens are reached by way of a place to stop
      setSaved((prev) => ({
        ...prev,
        at: upcoming.id,
        paused: !!upcoming.pause,
      }));
    }
  };
  const back = () => {
    if (at === DONE) goTo(STEPS[STEPS.length - 1].id);
    else if (index > 0) goTo(STEPS[index - 1].id);
    else goTo(INTRO);
  };
  // Chapter 5 is about the lowest score. Which one is settled on arriving,
  // and stays put once the writer has started on it.
  useEffect(() => {
    if (at !== "low") return;
    setSaved((prev) => {
      if (answered(prev.answers, "low") || answered(prev.answers, "low2")) {
        return prev;
      }
      const lowest = lowestArea(prev.scores);
      return prev.lowArea === lowest ? prev : { ...prev, lowArea: lowest };
    });
  }, [at]);
  const toggleHide = (part: string) =>
    setSaved((prev) => ({
      ...prev,
      hide: prev.hide.includes(part)
        ? prev.hide.filter((p) => p !== part)
        : [...prev.hide, part],
    }));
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

  const started = Object.keys(answers).length > 0 || !!saved.photo || !!scores;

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
  }, [at, answers, scores, saved.name, saved.accent, saved.hide, photoUrl]);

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
          content: reviewHtml(
            saved.answers,
            saved.scores,
            saved.lowArea,
            uploaded,
            year
          ),
          excerpt: (saved.answers.title ?? "").trim(),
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
  }, [
    saved.photo,
    saved.answers,
    saved.scores,
    saved.lowArea,
    year,
    count,
    router,
  ]);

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
    // One way in
    const startButton = (
      <div className="ar-start">
        <button type="button" className="ar-go" onClick={next}>
          {started ? "Pick up where you left off" : "Start"}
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
          A few quick questions to bring the year back, then eight short
          chapters you write yourself. You leave with an essay about your year
          and a card you can share.
        </p>
        <p className="ar-lede">
          Everything you write is private. Only the card is made for sharing,
          and you choose what goes on it.
        </p>
        {startButton}
        <p className="ar-fine">
          No account needed. It saves on this device as you go, so you can stop
          and come back.
        </p>

        <section className="ar-how">
          <h2>Here&rsquo;s what you&rsquo;ll do</h2>
          <ol>
            {PARTS.map(({ title, what }, n) => (
              <li key={title}>
                <span className="ar-how-n">{n + 1}</span>
                <div>
                  <strong>{title}</strong>
                  <p>{fill(what, year)}</p>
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
                <strong>Your essay.</strong> Eight chapters in your own words,
                with your photo and your scorecard. It&rsquo;s private until you
                decide otherwise, and it&rsquo;s there to reread next December.
              </li>
              <li>
                <strong>Your card.</strong> The year&rsquo;s title, your photo,
                the shape of your scores and your one big thing for {year + 1}.
                Take off anything you&rsquo;d rather not share.
              </li>
            </ul>
          </div>
          {startButton}
        </section>
      </main>
    );
  }

  // ── Done ───────────────────────────────────────────────────────────────
  if (at === DONE) {
    const sections = essaySections(answers, scores, saved.lowArea, year);
    const reel = reelLines(answers);
    const note = noteParagraphs(answers);
    const words = wordCount(answers);
    // What can go on the card, and so what can be taken off it
    const onCard = [
      { id: "photo", label: "Photo", has: !!saved.photo },
      { id: "title", label: "Title", has: answered(answers, "title") },
      { id: "scores", label: "Scorecard shape", has: !!scores },
      {
        id: "big",
        label: `Big thing for ${year + 1}`,
        has: answered(answers, "big"),
      },
    ].filter((part) => part.has);
    return (
      <main
        className={`ar ar-done${look}`}
        style={{ "--ar-accent": "#FFFFFF" } as CSSProperties}
      >
        {riffHeader}
        <p className="ar-kicker">Riff · Annual Review</p>
        <h1>That&rsquo;s your {year}.</h1>
        <p className="ar-lede">
          {words.toLocaleString("en-US")} {words === 1 ? "word" : "words"}. You
          wrote that. Your essay is below and it&rsquo;s private. Your card,
          under it, is the part made for sharing.
        </p>

        <section className="ar-review">
          <p className="ar-kicker">Your essay · private</p>
          <h2>My {year} Annual Review</h2>
          {answered(answers, "title") && (
            <blockquote>{answers.title.trim()}</blockquote>
          )}
          {photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="ar-review-shot" src={photoUrl} alt="" />
          )}
          {sections.length === 0 && (
            <p>
              Nothing written yet. Go back and write a chapter, and it shows up
              here.
            </p>
          )}
          {sections.map((section) => (
            <div key={section.id}>
              <h3>{section.heading}</h3>
              {section.paragraphs.map((part) => (
                <p key={part}>{part}</p>
              ))}
            </div>
          ))}
          {scores && (
            <div>
              <h3>The scorecard</h3>
              <YearShape scores={scores} size={280} labels />
            </div>
          )}
          {reel.length > 0 && (
            <div>
              <h3>The highlight reel</h3>
              <ul className="ar-recap-awards">
                {reel.map((item) => (
                  <li key={item.id}>
                    <span>{item.label}</span>
                    {answers[item.id].trim()}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {note.length > 0 && (
            <div>
              <h3>A note to myself, for next December</h3>
              {note.map((part) => (
                <p key={part}>{part}</p>
              ))}
            </div>
          )}
          <div className="ar-row">
            <button type="button" className="ar-quiet" onClick={back}>
              Edit my answers
            </button>
          </div>
        </section>

        <section>
          <p className="ar-kicker">Your card · made to share</p>
          <div className="ar-share">
            <div className="ar-card-frame">
              <ReviewCard
                year={year}
                saved={saved}
                host={host}
                photoUrl={photoUrl}
              />
            </div>
            <div className="ar-share-tools">
              {onCard.length > 0 && (
                <fieldset className="ar-onoff">
                  <legend>On your card</legend>
                  {onCard.map((part) => (
                    <label key={part.id}>
                      <input
                        type="checkbox"
                        checked={!saved.hide.includes(part.id)}
                        onChange={() => toggleHide(part.id)}
                      />
                      {part.label}
                    </label>
                  ))}
                </fieldset>
              )}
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
                Only what&rsquo;s checked is on the card. Nothing else you wrote
                goes on it.
              </p>
            </div>
          </div>
        </section>

        <section className="ar-keep">
          <h2>Keep it.</h2>
          <p>
            This is a first draft of something worth finishing. Put it in your
            Riff as a private draft, polish it, and share it only if you want
            to. Next December you&rsquo;ll want to read it.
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
          {/* Exactly the card's size: the image is of this box */}
          <div
            ref={imageRef}
            style={{ width: IMAGE_WIDTH, height: IMAGE_HEIGHT }}
          >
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

  // A place to stop, kept calm: the same screen greets the writer when they
  // come back
  if (saved.paused && step.pause) {
    return (
      <main
        className={`ar ar-step${look}`}
        style={{ "--ar-accent": "#FFFFFF" } as CSSProperties}
      >
        <div className="ar-question ar-pause">
          <p className="ar-kicker">Saved on this device</p>
          <h1>{step.pause.title}</h1>
          <p className="ar-lede">{step.pause.body}</p>
          <div className="ar-next">
            <p className="ar-kicker">Next</p>
            <strong>
              {step.kind === "chapter" && step.n > 1
                ? `Chapter ${step.n} of ${CHAPTERS} · ${step.chapter}`
                : PARTS[step.part].title}
            </strong>
            {!(step.kind === "chapter" && step.n > 1) && (
              <p>{fill(PARTS[step.part].what, year)}</p>
            )}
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

  const isLast = index === STEPS.length - 1;
  // Whether this screen has anything on it yet (Next, or Skip)
  const hasAnswer =
    step.kind === "reel"
      ? step.items.some((item) => answered(answers, item.id))
      : step.kind === "photo"
        ? !!saved.photo
        : step.kind === "scores"
          ? true
          : step.kind === "chapter"
            ? answered(answers, step.id) || answered(answers, `${step.id}2`)
            : answered(answers, step.id);
  const onEnter = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      next();
    }
  };

  // Chapter 5 is written from the scorecard; chapter 2 opens on the best
  // day from the highlight reel
  const low =
    step.id === "low"
      ? lowQuestions(saved.lowArea ?? lowestArea(scores), scores, year)
      : null;
  const setup =
    step.kind !== "chapter"
      ? ""
      : low
        ? low.setup
        : step.id === "best" && answered(answers, "bestday")
          ? `Your best day: “${answers.bestday.trim()}”`
          : fill(step.setup, year);
  const question = low ? low.question : fill(step.question, year);

  // Progress, as the three parts: each one's share of its own screens
  const partFill = PARTS.map((_, part) => {
    if (part < step.part) return 1;
    if (part > step.part) return 0;
    const inPart = STEPS.filter((s) => s.part === part);
    return (inPart.findIndex((s) => s.id === step.id) + 1) / inPart.length;
  });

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
          {PARTS[step.part].title}
          {step.kind === "chapter" && ` · ${step.n} of ${CHAPTERS}`}
        </span>
        <span className="ar-parts" aria-hidden="true">
          {partFill.map((share, part) => (
            <span
              key={PARTS[part].title}
              style={{ flexGrow: STEPS.filter((s) => s.part === part).length }}
            >
              <i style={{ width: `${share * 100}%` }} />
            </span>
          ))}
        </span>
      </header>

      {/* Keyed so each screen arrives fresh */}
      <div
        className={
          step.kind === "chapter" ? "ar-question ar-chapter" : "ar-question"
        }
        key={step.id}
      >
        <p className="ar-kicker">
          {step.kind === "chapter" && `Chapter ${step.n} · `}
          {step.chapter}
        </p>
        {setup && <p className="ar-setup">{setup}</p>}
        <h1>{question}</h1>
        <p className="ar-nudge">{fill(step.nudge, year)}</p>

        {step.kind === "reel" && (
          <ol className="ar-ballot">
            {step.items.map((item, n) => (
              <li key={item.id}>
                <label htmlFor={`q-${item.id}`}>{item.label}</label>
                <input
                  id={`q-${item.id}`}
                  type="text"
                  ref={n === 0 ? firstInput : undefined}
                  value={answers[item.id] ?? ""}
                  maxLength={140}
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
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {step.kind === "chapter" && (
          <>
            <textarea
              ref={firstInput}
              value={answers[step.id] ?? ""}
              rows={5}
              placeholder={step.placeholder}
              aria-label={question}
              onChange={(event) => setAnswer(step.id, event.target.value)}
              onKeyDown={onEnter}
            />
            <h2 className="ar-beat">
              {low ? low.second : fill(step.second.question, year)}
            </h2>
            {step.second.nudge && (
              <p className="ar-nudge">{fill(step.second.nudge, year)}</p>
            )}
            <textarea
              value={answers[`${step.id}2`] ?? ""}
              rows={4}
              placeholder={step.second.placeholder}
              aria-label={low ? low.second : fill(step.second.question, year)}
              onChange={(event) => setAnswer(`${step.id}2`, event.target.value)}
              onKeyDown={onEnter}
            />
          </>
        )}

        {step.kind === "text" && (
          <textarea
            ref={firstInput}
            value={answers[step.id] ?? ""}
            rows={step.short ? 2 : 6}
            placeholder={step.placeholder}
            aria-label={question}
            onChange={(event) => setAnswer(step.id, event.target.value)}
            onKeyDown={onEnter}
          />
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
