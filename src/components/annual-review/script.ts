// The Annual Review's script: every screen, in order, in three parts.
//
//   Warm-up     a photo, six scores and a highlight reel, to bring the year
//               back. Quick, nothing to write yet.
//   The essay   eight chapters. Each asks one question and then a second
//               beat, and each answer is a paragraph.
//   The finish  title the year and leave a note for next December.
//
// What the writer leaves with is an essay (private) and a card (made to
// share). There is one way through, and nothing says how long it takes.
//
// Text may use {year} for the year being reviewed and {next} for the one
// after it.

// Riff's accents
export const ACCENTS = {
  green: "#00FF66",
  cyan: "#01EFFC",
  yellow: "#EECF01",
  orange: "#FF6B35",
  pink: "#C01582",
  purple: "#955CB5",
} as const;

export const PARTS = [
  {
    title: "Warm-up",
    what: "A photo, six scores and a highlight reel. Quick answers to bring the year back before you write about it.",
  },
  {
    title: "The essay",
    what: "Eight short chapters, a paragraph or two each: your people, the best of it, the hardest part, and what you want from {next}.",
  },
  {
    title: "The finish",
    what: "Give the year a title, leave a note for next December, and get your essay and your card.",
  },
] as const;

// The scorecard: the parts of a life, each scored out of ten
export const AREAS = [
  { id: "health", label: "Health" },
  { id: "work", label: "Work" },
  { id: "money", label: "Money" },
  { id: "love", label: "Love & family" },
  { id: "friends", label: "Friends" },
  { id: "fun", label: "Fun" },
] as const;

export const DEFAULT_SCORE = 5;

// One line of the highlight reel
export interface Item {
  id: string;
  label: string;
}

// A calm place to stop, shown before the screen that carries it
export interface Pause {
  title: string;
  body: string;
}

interface StepBase {
  id: string;
  // Index into PARTS
  part: number;
  // The small line above the question
  chapter: string;
  accent: string;
  question: string;
  // A line under the question
  nudge: string;
  pause?: Pause;
}

export type Step = StepBase &
  (
    | { kind: "photo" } // one photo
    | { kind: "scores" } // six sliders
    | { kind: "reel"; items: Item[] } // one line each
    | {
        kind: "chapter";
        // 1 to 8
        n: number;
        // The line that opens the chapter
        setup: string;
        placeholder: string;
        // The second beat: its answer is kept under `${id}2`
        second: { question: string; nudge?: string; placeholder: string };
        // The chapter's heading in the finished essay
        heading: string;
      }
    | { kind: "text"; placeholder: string; short?: boolean }
  );

export const CHAPTERS = 8;

export const STEPS: Step[] = [
  // ── Warm-up ───────────────────────────────────────────────────────────
  {
    kind: "photo",
    id: "photo",
    part: 0,
    chapter: "Photo of the year",
    accent: ACCENTS.green,
    question: "Pick the one photo that says {year}.",
    nudge:
      "Scroll your camera roll. It goes at the top of your essay and on your card, and stays on this device until you choose to keep it.",
  },
  {
    kind: "scores",
    id: "scores",
    part: 0,
    chapter: "The scorecard",
    accent: ACCENTS.cyan,
    question: "Score your year.",
    nudge: "Out of ten, gut feel. Don't explain yet. That comes later.",
  },
  {
    kind: "reel",
    id: "reel",
    part: 0,
    chapter: "The highlight reel",
    accent: ACCENTS.yellow,
    question: "The highlight reel.",
    nudge: "One line each. First thing that comes to mind. Skip any.",
    items: [
      { id: "bestday", label: "Best day" },
      { id: "bestmeal", label: "Best meal" },
      { id: "bestbuy", label: "Best thing you bought" },
      { id: "newperson", label: "Someone new in your life" },
      { id: "song", label: "Song of the year" },
      { id: "surprise", label: "Biggest surprise" },
    ],
  },

  // ── The essay ─────────────────────────────────────────────────────────
  {
    kind: "chapter",
    n: 1,
    id: "people",
    part: 1,
    chapter: "Your people",
    accent: ACCENTS.yellow,
    setup: "A year is mostly who you spent it with.",
    question: "Who mattered most this year, and what did they do?",
    nudge: "A name, then the moment you'd tell them about.",
    placeholder: "Start with a name.",
    second: {
      question: "Who did you lose or drift from? What happened?",
      placeholder: "Someone who was in last year and isn't in this one.",
    },
    heading: "My people",
    pause: {
      title: "Take a breath.",
      body: "That's the warm-up. Next is the writing, and it's saved here whenever you're ready.",
    },
  },
  {
    kind: "chapter",
    n: 2,
    id: "best",
    part: 1,
    chapter: "The best of it",
    accent: ACCENTS.green,
    // The writer's best day from the reel goes in front of this (see the
    // component); this line stands when they skipped it
    setup: "Pick the best day of your year.",
    question: "Tell the story of that day.",
    nudge: "Where you were, who was there, what happened. Put us in it.",
    placeholder: "It started…",
    second: {
      question: "Why did it hit? What made it possible?",
      placeholder: "What had to be true for that day to happen.",
    },
    heading: "The best of it",
  },
  {
    kind: "chapter",
    n: 3,
    id: "hardest",
    part: 1,
    chapter: "The hardest part",
    accent: ACCENTS.purple,
    setup: "Every year has one.",
    question: "What was the hardest stretch of {year}?",
    nudge: "Nobody sees this unless you decide to share it.",
    placeholder: "What happened.",
    second: {
      question: "What did it cost you, and what got you through?",
      placeholder: "The price, and the people or things that carried you.",
    },
    heading: "The hardest part",
  },
  {
    kind: "chapter",
    n: 4,
    id: "energy",
    part: 1,
    chapter: "Energy",
    accent: ACCENTS.orange,
    setup: "Your year follows your energy.",
    question: "What gave you energy this year?",
    nudge:
      "Think of the days you felt your best. What was almost always part of them?",
    placeholder: "People, work, habits, places.",
    second: {
      question: "What drained it?",
      nudge:
        "What got your best hours this year, and what only got the leftovers?",
      placeholder: "What you'd want less of.",
    },
    heading: "What gave me energy, and what drained it",
  },
  {
    kind: "chapter",
    n: 5,
    id: "low",
    part: 1,
    chapter: "Your lowest score",
    accent: ACCENTS.cyan,
    // The setup, question and second beat are written from the writer's own
    // scorecard (see lowQuestions)
    setup: "",
    question: "",
    nudge: "No spin. Just what happened, and where you come into it.",
    placeholder: "What happened.",
    second: { question: "", placeholder: "Be specific. What's different?" },
    heading: "",
    pause: {
      title: "Halfway.",
      body: "Four chapters written, four to go. Take a breath, or take a day. It's saved here whenever you're ready.",
    },
  },
  {
    kind: "chapter",
    n: 6,
    id: "avoided",
    part: 1,
    chapter: "What you avoided",
    accent: ACCENTS.pink,
    setup: "The thing you put off is usually the thing.",
    question: "What didn't you do this year because you were afraid?",
    nudge: "The conversation, the leap, the ask.",
    placeholder: "The thing you kept not doing.",
    second: {
      question: "What would have happened if you had?",
      placeholder: "Best case, worst case, most likely.",
    },
    heading: "What I avoided",
  },
  {
    kind: "chapter",
    n: 7,
    id: "mind",
    part: 1,
    chapter: "What changed your mind",
    accent: ACCENTS.purple,
    setup: "If nothing did, that's worth noticing too.",
    question: "What did you believe in January that you don't now?",
    nudge: "About work, a person, yourself, how things go.",
    placeholder: "I used to think…",
    second: {
      question: "What did {year} teach you?",
      placeholder: "If you had to hand it to a friend in a few sentences.",
    },
    heading: "What changed my mind",
  },
  {
    kind: "chapter",
    n: 8,
    id: "big",
    part: 1,
    chapter: "Next year",
    accent: ACCENTS.green,
    setup: "One thing, not ten.",
    question: "What's the one big thing for {next}?",
    nudge:
      "Hard enough that you might fail, big enough that next December you'll say: that was the year I did that.",
    placeholder: "Run it, write it, build it, launch it.",
    second: {
      question: "What are you done with? Name it.",
      nudge:
        "A bad habit, or a good one that belonged to an earlier season of your life.",
      placeholder: "I'm done with…",
    },
    heading: "{next}",
  },

  // ── The finish ────────────────────────────────────────────────────────
  {
    kind: "text",
    id: "title",
    part: 2,
    chapter: "The title",
    accent: ACCENTS.yellow,
    question: "Give the year a title.",
    nudge:
      "Now that you've written it: if {year} were a chapter in a book, what's it called? It goes on your card.",
    placeholder: "The year I…",
    short: true,
  },
  {
    kind: "text",
    id: "note",
    part: 2,
    chapter: "A note to yourself",
    accent: ACCENTS.pink,
    question: "Write to the you who opens this next December.",
    nudge: "What you'd want to be reminded of. What you hope is different.",
    placeholder: "Dear me,",
  },
];

export type Answers = Record<string, string>;
export type Scores = Record<string, number>;

/** Puts the years into a line of the script. */
export const fill = (text: string, year: number) =>
  text
    .replace(/\{year\}/g, String(year))
    .replace(/\{next\}/g, String(year + 1));

export const answered = (answers: Answers, id: string) =>
  (answers[id] ?? "").trim().length > 0;

export const wordCount = (answers: Answers) =>
  Object.values(answers).join(" ").trim().split(/\s+/).filter(Boolean).length;

/** The area scored lowest (the first, when several tie). */
export function lowestArea(scores: Scores | null): string {
  let lowest: string = AREAS[0].id;
  for (const area of AREAS) {
    if (
      (scores?.[area.id] ?? DEFAULT_SCORE) < (scores?.[lowest] ?? DEFAULT_SCORE)
    ) {
      lowest = area.id;
    }
  }
  return lowest;
}

// "an 8", "a 7"
const numbered = (n: number) => `${n === 8 ? "an" : "a"} ${n}`;

/** Chapter 5, written from the scorecard: the area it is about. */
export function lowQuestions(
  areaId: string,
  scores: Scores | null,
  year: number
) {
  const area = AREAS.find((a) => a.id === areaId) ?? AREAS[0];
  const score = scores?.[area.id] ?? DEFAULT_SCORE;
  // Three better, as far as ten goes
  const better = Math.min(10, score + 3);
  return {
    setup: `Your lowest score: ${area.label}, ${score} out of 10.`,
    question: `You gave ${area.label.toLowerCase()} ${numbered(score)}. What happened there?`,
    second:
      score >= 10
        ? `What would keep it a 10 in ${year + 1}?`
        : `What would ${numbered(better)} look like in ${year + 1}?`,
    heading: `${area.label}: ${score} out of 10`,
  };
}

const split = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);

export interface Section {
  id: string;
  heading: string;
  paragraphs: string[];
}

/**
 * The essay's written sections, in order: each chapter under its heading,
 * the answer and then its second beat, as the writer's own paragraphs. Only
 * what was written.
 */
export function essaySections(
  answers: Answers,
  scores: Scores | null,
  lowArea: string | null,
  year: number
): Section[] {
  const sections: Section[] = [];
  for (const step of STEPS) {
    if (step.kind !== "chapter") continue;
    const paragraphs = [
      ...split(answers[step.id] ?? ""),
      ...split(answers[`${step.id}2`] ?? ""),
    ];
    if (!paragraphs.length) continue;
    const heading =
      step.id === "low"
        ? lowQuestions(lowArea ?? lowestArea(scores), scores, year).heading
        : fill(step.heading, year);
    sections.push({ id: step.id, heading, paragraphs });
  }
  return sections;
}

/** The note to self, as paragraphs. */
export const noteParagraphs = (answers: Answers) => split(answers.note ?? "");

/** The highlight reel's lines that were filled in. */
export function reelLines(answers: Answers): Item[] {
  const reel = STEPS.find((s) => s.kind === "reel");
  return reel?.kind === "reel"
    ? reel.items.filter((item) => answered(answers, item.id))
    : [];
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const paragraphHtml = (text: string) =>
  `<p>${escapeHtml(text).replace(/\n/g, "<br>")}</p>`;

/**
 * The finished review as a piece: the title as a pull quote, the photo, the
 * eight chapters, then the scorecard, the highlight reel and the note.
 */
export function reviewHtml(
  answers: Answers,
  scores: Scores | null,
  lowArea: string | null,
  photoUrl: string | null,
  year: number
): string {
  let html = "";
  if (answered(answers, "title")) {
    html += `<blockquote><p>${escapeHtml(answers.title.trim())}</p></blockquote>`;
  }
  if (photoUrl) {
    html += `<img src="${escapeHtml(photoUrl)}" data-align="center">`;
  }
  for (const section of essaySections(answers, scores, lowArea, year)) {
    html += `<h2>${escapeHtml(section.heading)}</h2>${section.paragraphs.map(paragraphHtml).join("")}`;
  }
  if (scores) {
    html += "<h2>The scorecard</h2><ul>";
    for (const area of AREAS) {
      html += `<li><p><strong>${escapeHtml(area.label)}:</strong> ${scores[area.id] ?? DEFAULT_SCORE} out of 10</p></li>`;
    }
    html += "</ul>";
  }
  const reel = reelLines(answers);
  if (reel.length) {
    html += "<h2>The highlight reel</h2><ul>";
    for (const item of reel) {
      html += `<li><p><strong>${escapeHtml(item.label)}:</strong> ${escapeHtml(answers[item.id].trim())}</p></li>`;
    }
    html += "</ul>";
  }
  const note = noteParagraphs(answers);
  if (note.length) {
    html += `<h2>A note to myself, for next December</h2>${note.map(paragraphHtml).join("")}`;
  }
  return html;
}
