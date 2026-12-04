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
import { uploadImage } from "@/lib/upload-image";
import {
  ACCENTS,
  CHAPTERS,
  MONTHS,
  QUESTIONS,
  answered,
  reviewHtml,
  rewindNotes,
  stepsFor,
  wordCount,
  type Answers,
} from "./script";
import {
  addPhoto,
  clearPhotos,
  loadPhoto,
  removePhoto,
  type ReviewPhoto,
} from "./photos";
import { PENDING_KEY, reviewTitle, track, type ReviewEvent } from "./tracking";
import "./annual-review.css";

// PROTOTYPE. The Annual Review: a guided walk through your year that ends in
// a written review (a normal Riff piece) and a card to share. Answers and
// photos are kept in this browser only until the writer chooses to keep the
// review in Riff, so anyone can start without an account.

const INTRO = "intro";
const DONE = "done";

const CARD_ACCENTS = Object.values(ACCENTS);
// Most photos uploaded with a kept review
const MAX_KEPT_PHOTOS = 40;

interface Saved {
  answers: Answers;
  // "intro", a step's id, or "done"
  at: string;
  name: string;
  accent: number;
  photos: ReviewPhoto[];
  // The photo on the card
  cardPhoto: string | null;
  // Events already counted from this browser, so each counts once
  counted: string[];
}

const EMPTY: Saved = {
  answers: {},
  at: INTRO,
  name: "",
  accent: 0,
  photos: [],
  cardPhoto: null,
  counted: [],
};

/** The card people share: the year, a photo, their one line, the way in. */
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
  const words = wordCount(saved.answers);
  // A long line is set smaller so it always fits (less room under a photo)
  const lineSize = photoUrl
    ? line.length > 90
      ? 16
      : line.length > 50
        ? 19
        : 23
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
        <div className="ar-card-facts">
          {misogi && (
            <p>
              <span>Misogi {year + 1}</span>
              {misogi}
            </p>
          )}
          {!photoUrl && (
            <p>
              <span>Written, not computed</span>
              {words.toLocaleString("en-US")} words
            </p>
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

  const { answers, at, photos } = saved;
  const steps = useMemo(() => stepsFor(photos.map((p) => p.month)), [photos]);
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
  const next = () => {
    if (at === INTRO) {
      count("started");
      goTo(steps[0].id);
    } else if (index === steps.length - 1) {
      count("finished");
      goTo(DONE);
    } else if (index >= 0) {
      goTo(steps[index + 1].id);
    }
  };
  const back = () => {
    if (at === DONE) goTo(steps[steps.length - 1].id);
    else if (index > 0) goTo(steps[index - 1].id);
    else goTo(INTRO);
  };
  // A step that no longer exists (its month's photos were removed)
  useEffect(() => {
    if (loaded && at !== INTRO && at !== DONE && !step) goTo(steps[0].id);
  }, [loaded, at, step, steps, goTo]);

  const setAnswer = (id: string, value: string) =>
    setSaved((prev) => ({
      ...prev,
      answers: { ...prev.answers, [id]: value },
    }));

  // Arriving from someone's shared review
  useEffect(() => {
    if (!loaded) return;
    if (new URLSearchParams(window.location.search).get("from") === "share") {
      count("arrived_from_share");
    }
  }, [loaded, count]);

  // Each new question starts at the top with the cursor in the answer
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    inputRef.current?.focus({ preventScroll: true });
  }, [at]);

  // ── Photos: shown from the browser's own copy ──────────────────────────
  const [urls, setUrls] = useState<Record<string, string>>({});
  const urlsRef = useRef(urls);
  useEffect(() => {
    urlsRef.current = urls;
  }, [urls]);
  useEffect(() => {
    let cancelled = false;
    const missing = photos.filter((p) => !urlsRef.current[p.id]);
    if (!missing.length) return;
    void (async () => {
      const made: Record<string, string> = {};
      for (const photo of missing) {
        try {
          const blob = await loadPhoto(photo.id);
          if (blob) made[photo.id] = URL.createObjectURL(blob);
        } catch {
          // A photo the browser no longer has is simply not shown
        }
      }
      if (!cancelled) setUrls((prev) => ({ ...prev, ...made }));
    })();
    return () => {
      cancelled = true;
    };
  }, [photos]);
  // Addresses made for this visit are released when it ends
  useEffect(
    () => () => {
      Object.values(urlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    },
    []
  );

  const [adding, setAdding] = useState<{ done: number; of: number } | null>(
    null
  );
  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files].filter((file) => file.type.startsWith("image/"));
    setAdding({ done: 0, of: list.length });
    for (const [n, file] of list.entries()) {
      try {
        const photo = await addPhoto(file, year);
        setSaved((prev) => ({
          ...prev,
          photos: [...prev.photos, photo],
          cardPhoto: prev.cardPhoto ?? photo.id,
        }));
      } catch {
        // A photo that can't be read is skipped; the rest still come in
      }
      setAdding({ done: n + 1, of: list.length });
    }
    setAdding(null);
  };
  const drop = (id: string) => {
    void removePhoto(id).catch(() => {});
    setSaved((prev) => {
      const left = prev.photos.filter((p) => p.id !== id);
      return {
        ...prev,
        photos: left,
        cardPhoto:
          prev.cardPhoto === id ? (left[0]?.id ?? null) : prev.cardPhoto,
      };
    });
  };
  const fileUnder = (id: string, month: number) =>
    setSaved((prev) => ({
      ...prev,
      photos: prev.photos.map((p) => (p.id === id ? { ...p, month } : p)),
    }));

  const photosOf = (month: number) => photos.filter((p) => p.month === month);
  const notes = useMemo(() => rewindNotes(answers), [answers]);
  const started = Object.keys(answers).length > 0 || photos.length > 0;
  const cardPhotoUrl = saved.cardPhoto ? (urls[saved.cardPhoto] ?? null) : null;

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
  }, [
    at,
    saved.answers.line,
    saved.answers.misogi,
    saved.name,
    saved.accent,
    cardPhotoUrl,
  ]);

  const saveCard = async () => {
    if (!blobRef.current) return;
    count("card_saved");
    await saveImage(blobRef.current, `annual-review-${year}.png`);
  };

  // ── Keeping the review: it becomes a draft piece in the writer's Riff,
  // its photos uploaded and placed under their months ────────────────────
  const [keeping, setKeeping] = useState<
    "idle" | "saving" | "signin" | "failed"
  >("idle");
  const [uploading, setUploading] = useState<string | null>(null);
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

      const photoUrls: Record<number, string[]> = {};
      const toUpload = saved.photos.slice(0, MAX_KEPT_PHOTOS);
      for (const [n, photo] of toUpload.entries()) {
        setUploading(`Adding photo ${n + 1} of ${toUpload.length}…`);
        const blob = await loadPhoto(photo.id);
        if (!blob) continue;
        try {
          const url = await uploadImage(blob, {
            contentType: blob.type || "image/jpeg",
          });
          (photoUrls[photo.month] ??= []).push(url);
        } catch {
          // One photo failing shouldn't cost the writer their review
        }
      }
      setUploading(null);

      const response = await fetch("/api/pieces/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: reviewTitle(year),
          content: reviewHtml(saved.answers, photoUrls),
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
      setUploading(null);
      setKeeping("failed");
    }
  }, [saved.photos, saved.answers, year, count, router]);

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
          write. Bring some photos, answer eleven questions, and in about forty
          minutes you have a real review of your year and a card to share.
        </p>
        <button type="button" className="ar-go" onClick={next}>
          {started ? "Pick up where you left off" : "Start my review"}
        </button>
        <ol className="ar-chapters">
          {CHAPTERS.map(({ chapter, after }) => (
            <li key={chapter}>
              <strong>{chapter}</strong>
              {after && <span>after {after}</span>}
            </li>
          ))}
        </ol>
        <p className="ar-fine">
          Built on methods these people have shared publicly. Riff isn&rsquo;t
          affiliated with any of them. Your answers and photos stay on this
          device until you choose to keep them.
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
          {words.toLocaleString("en-US")} words
          {photos.length > 0 &&
            ` and ${photos.length} ${photos.length === 1 ? "photo" : "photos"}`}
          . You wrote that. Here&rsquo;s your card, and the whole review
          underneath.
        </p>

        <section className="ar-share">
          <div className="ar-card-frame">
            <ReviewCard
              year={year}
              saved={saved}
              host={host}
              photoUrl={cardPhotoUrl}
            />
          </div>
          <div className="ar-share-tools">
            {photos.length > 0 && (
              <div className="ar-field">
                <span>Photo on the card</span>
                <div className="ar-strip">
                  <button
                    type="button"
                    className={saved.cardPhoto ? "" : "ar-picked"}
                    onClick={() =>
                      setSaved((prev) => ({ ...prev, cardPhoto: null }))
                    }
                  >
                    None
                  </button>
                  {photos.map(
                    (photo) =>
                      urls[photo.id] && (
                        <button
                          key={photo.id}
                          type="button"
                          aria-label="Use this photo"
                          className={
                            saved.cardPhoto === photo.id ? "ar-picked" : ""
                          }
                          onClick={() =>
                            setSaved((prev) => ({
                              ...prev,
                              cardPhoto: photo.id,
                            }))
                          }
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={urls[photo.id]} alt="" />
                        </button>
                      )
                  )}
                </div>
              </div>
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
              The card shows your photo, your one line and your misogi. Nothing
              else you wrote is on it.
            </p>
          </div>
        </section>

        <section className="ar-review">
          <h2>My {year} Annual Review</h2>
          {answered(answers, "line") && (
            <blockquote>{answers.line.trim()}</blockquote>
          )}
          {(notes.length > 0 || photos.length > 0) && <h3>The year</h3>}
          {notes.map(({ id, label, month, text }) => (
            <div key={id}>
              <p>
                <strong>{label}.</strong> {text}
              </p>
              {month !== null && (
                <div className="ar-shots">
                  {photosOf(month).map(
                    (photo) =>
                      urls[photo.id] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={photo.id} src={urls[photo.id]} alt="" />
                      )
                  )}
                </div>
              )}
            </div>
          ))}
          {QUESTIONS.filter((s) => s.heading && answered(answers, s.id)).map(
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
            Put this in your Riff as a draft, photos and all. Polish it, share
            it with the people you write with, or publish it and send the link.
            Next December you&rsquo;ll want to read it.
          </p>
          <button
            type="button"
            className="ar-go"
            disabled={keeping === "saving"}
            onClick={keep}
          >
            {keeping === "saving"
              ? (uploading ?? "Saving…")
              : "Keep my review in Riff"}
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
              photoUrl={cardPhotoUrl}
            />
          </div>
        </div>
      </main>
    );
  }

  // ── A step ─────────────────────────────────────────────────────────────
  if (!step) return null;
  const value = answers[step.id] ?? "";
  const isLast = index === steps.length - 1;
  const monthPhotos = step.month !== undefined ? photosOf(step.month) : [];
  const undated = photosOf(-1);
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
          onClick={back}
        >
          ←
        </button>
        <span className="ar-where">
          {index + 1} / {steps.length}
        </span>
        <span className="ar-meter" aria-hidden="true">
          <span style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
        </span>
      </header>

      {/* Keyed so each screen arrives fresh */}
      <div className="ar-question" key={step.id}>
        <p className="ar-kicker">
          {step.chapter}
          {step.after && <span> · after {step.after}</span>}
        </p>
        <h1>{step.question}</h1>
        <p className="ar-nudge">{step.nudge}</p>

        {step.photos ? (
          <>
            <label className="ar-go ar-pick">
              {photos.length ? "Add more photos" : "Choose photos"}
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(event) => {
                  void pick(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
            {adding && (
              <p className="ar-fine">
                Adding {Math.min(adding.done + 1, adding.of)} of {adding.of}…
              </p>
            )}

            {MONTHS.map((month, m) => {
              const here = photosOf(m);
              return here.length ? (
                <div key={month} className="ar-group">
                  <p className="ar-kicker">{month}</p>
                  <div className="ar-grid">
                    {here.map(
                      (photo) =>
                        urls[photo.id] && (
                          <figure key={photo.id}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={urls[photo.id]} alt="" />
                            <button
                              type="button"
                              aria-label="Remove photo"
                              onClick={() => drop(photo.id)}
                            >
                              ×
                            </button>
                          </figure>
                        )
                    )}
                  </div>
                </div>
              ) : null;
            })}
            {undated.length > 0 && (
              <div className="ar-group">
                <p className="ar-kicker">Which month were these?</p>
                <div className="ar-grid">
                  {undated.map(
                    (photo) =>
                      urls[photo.id] && (
                        <figure key={photo.id}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={urls[photo.id]} alt="" />
                          <button
                            type="button"
                            aria-label="Remove photo"
                            onClick={() => drop(photo.id)}
                          >
                            ×
                          </button>
                          <select
                            aria-label="Month this photo is from"
                            value={-1}
                            onChange={(event) =>
                              fileUnder(photo.id, Number(event.target.value))
                            }
                          >
                            <option value={-1}>Month…</option>
                            {MONTHS.map((month, m) => (
                              <option key={month} value={m}>
                                {month}
                              </option>
                            ))}
                          </select>
                        </figure>
                      )
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {monthPhotos.length > 0 && (
              <div className="ar-shots">
                {monthPhotos.map(
                  (photo) =>
                    urls[photo.id] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={photo.id} src={urls[photo.id]} alt="" />
                    )
                )}
              </div>
            )}

            {step.showMonths && notes.length > 0 && (
              <details className="ar-months" open>
                <summary>Your year so far</summary>
                <ul>
                  {notes.map(({ id, label, text }) => (
                    <li key={id}>
                      <strong>{label}</strong> {text}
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
                  next();
                }
              }}
            />
          </>
        )}

        <div className="ar-row">
          <button
            type="button"
            className="ar-go"
            disabled={!!adding}
            onClick={next}
          >
            {isLast
              ? "Finish"
              : step.photos
                ? photos.length
                  ? "Next"
                  : "Skip photos"
                : value.trim()
                  ? "Next"
                  : "Skip"}
          </button>
          {!step.photos && <span className="ar-hint">⌘ + Enter</span>}
        </div>
      </div>
    </main>
  );
}
