// The Annual Review's script: every question, in order, in three parts.
//
//   Remember    pull the year back up before judging it (short answers)
//   Make sense  what it meant: this is where the writing is
//   Decide      a few choices for the year ahead
//
// Remembering goes by kind of memory (people, firsts, highs, lows), never by
// walking the calendar. The questions marked `core` are the essentials: the
// shorter path, for someone who has never done one of these. The rest are
// there to go deeper. Nothing says how long it takes: a review takes as long
// as it takes.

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
    title: "Remember",
    what: "Pull the year back up before you judge it: the people, the firsts, the best days and the hard ones. Short answers, skip freely.",
  },
  {
    title: "Make sense",
    what: "What gave you energy and what drained it, what worked, what didn't, and what the year taught you. This is where the writing is.",
  },
  {
    title: "Decide",
    what: "A few choices for next year: what to keep, stop and start, and the one big thing.",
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

// One short question on a screen of several
export interface Item {
  id: string;
  label: string;
  core?: boolean;
}

interface StepBase {
  id: string;
  // Index into PARTS
  part: number;
  chapter: string;
  accent: string;
  question: string;
  // A line under the question
  nudge: string;
  // Heading for this screen's answers in the finished review
  heading: string;
}

export type Step = StepBase &
  (
    | { kind: "group"; items: Item[] } // several short answers
    | { kind: "photo"; core?: boolean } // one photo
    | { kind: "scores"; core?: boolean } // sliders, with a why for each
    | {
        kind: "text";
        placeholder: string;
        core?: boolean;
        // A one-line answer, not a paragraph
        short?: boolean;
      }
  );

const ALL_STEPS: Step[] = [
  // ── Remember ──────────────────────────────────────────────────────────
  {
    kind: "group",
    id: "people",
    part: 0,
    chapter: "People",
    accent: ACCENTS.yellow,
    question: "Who was in your year?",
    nudge: "Names are enough. Add a few words if they come.",
    heading: "People",
    items: [
      { id: "most", label: "Who did you spend the most time with?" },
      { id: "new", label: "Who came into your life?" },
      { id: "lost", label: "Who did you lose, or drift from?" },
      {
        id: "person",
        label: "Your person of the year, and why",
        core: true,
      },
    ],
  },
  {
    kind: "group",
    id: "firsts",
    part: 0,
    chapter: "Places and firsts",
    accent: ACCENTS.cyan,
    question: "Where you went, and what was new.",
    nudge: "Big or small. A country counts, so does a new route to work.",
    heading: "Places and firsts",
    items: [
      { id: "went", label: "Where did you go?" },
      {
        id: "first",
        label: "What did you do for the first time?",
        core: true,
      },
      { id: "ended", label: "What ended this year?" },
    ],
  },
  {
    kind: "group",
    id: "highs",
    part: 0,
    chapter: "Highs",
    accent: ACCENTS.green,
    question: "The good stuff.",
    nudge: "Whatever comes to mind first is usually right.",
    heading: "Highs",
    items: [
      { id: "days", label: "Your best days", core: true },
      {
        id: "bests",
        label:
          "Best meal, best thing you read or watched, best thing you bought",
      },
      { id: "made", label: "What did you make or finish?" },
    ],
  },
  {
    kind: "photo",
    id: "photo",
    part: 0,
    chapter: "Highs",
    accent: ACCENTS.green,
    question: "Photo of the year.",
    nudge:
      "One photo. It goes on your card and at the top of your review, and stays on this device until you choose to keep it.",
    heading: "",
    core: true,
  },
  {
    kind: "group",
    id: "lows",
    part: 0,
    chapter: "Lows",
    accent: ACCENTS.purple,
    question: "The hard stuff.",
    nudge: "Nobody sees this unless you decide to share it.",
    heading: "Lows",
    items: [
      {
        id: "hardest",
        label: "The hardest day, or the hardest stretch",
        core: true,
      },
      { id: "gaveup", label: "What did you give up on?" },
      { id: "scared", label: "What scared you?" },
    ],
  },
  {
    kind: "group",
    id: "surprises",
    part: 0,
    chapter: "Surprises",
    accent: ACCENTS.orange,
    question: "What you didn't expect.",
    nudge: "The year never goes to plan. Where did it leave the plan?",
    heading: "Surprises",
    items: [
      { id: "unseen", label: "What didn't you see coming?" },
      { id: "mind", label: "What did you change your mind about?" },
    ],
  },

  // ── Make sense ────────────────────────────────────────────────────────
  {
    kind: "text",
    id: "energy",
    part: 1,
    chapter: "Energy",
    accent: ACCENTS.green,
    question: "What gave you energy, and what drained it?",
    nudge:
      "People, work, habits, places. Look back at what you remembered and sort it into two piles.",
    placeholder: "What you'd want more of, and what you'd want less of.",
    heading: "What gave me energy, and what drained it",
    core: true,
  },
  {
    kind: "text",
    id: "well",
    part: 1,
    chapter: "What worked",
    accent: ACCENTS.cyan,
    question: "What went well, and why did it work?",
    nudge: "Brag a little. Then say what you did that made it happen.",
    placeholder: "What you're proud of, and why it worked.",
    heading: "What went well",
    core: true,
  },
  {
    kind: "text",
    id: "notwell",
    part: 1,
    chapter: "What didn't",
    accent: ACCENTS.purple,
    question: "What didn't, and what was your part in it?",
    nudge: "No spin. Just what happened, and where you come into it.",
    placeholder: "What you'd do over.",
    heading: "What didn't go well",
    core: true,
  },
  {
    kind: "text",
    id: "complaint",
    part: 1,
    chapter: "The same old complaint",
    accent: ACCENTS.pink,
    question: "What did you keep complaining about?",
    nudge:
      "The thing you griped about this year and last year too. Then the honest part: how are you in your own way?",
    placeholder: "The complaint, then your part in it.",
    heading: "The complaint I keep repeating",
  },
  {
    kind: "text",
    id: "quiet",
    part: 1,
    chapter: "Unseen",
    accent: ACCENTS.yellow,
    question: "What are you proud of that nobody saw?",
    nudge: "The thing that took effort and got no applause.",
    placeholder: "What you did when no one was watching.",
    heading: "Proud of, though nobody saw it",
  },
  {
    kind: "text",
    id: "grateful",
    part: 1,
    chapter: "Thank you",
    accent: ACCENTS.orange,
    question: "Who do you owe a thank-you, and for what?",
    nudge: "Names first. Then what they did.",
    placeholder: "The people who showed up for you.",
    heading: "Thank you",
  },
  {
    kind: "scores",
    id: "scores",
    part: 1,
    chapter: "The scorecard",
    accent: ACCENTS.cyan,
    question: "Score your year.",
    nudge: "Out of ten, gut feel. Then a line on why.",
    heading: "The scorecard",
  },
  {
    kind: "text",
    id: "learned",
    part: 1,
    chapter: "The lesson",
    accent: ACCENTS.purple,
    question: "What did this year teach you?",
    nudge: "The thing you know now that you didn't in January.",
    placeholder: "If you had to hand it to a friend in a few sentences.",
    heading: "What this year taught me",
    core: true,
  },
  {
    kind: "text",
    id: "title",
    part: 1,
    chapter: "The title",
    accent: ACCENTS.green,
    question: "Give the year a title.",
    nudge: "If this year were a chapter in a book. It goes on your card.",
    placeholder: "The year I…",
    heading: "",
    short: true,
    core: true,
  },

  // ── Decide ────────────────────────────────────────────────────────────
  {
    kind: "group",
    id: "kss",
    part: 2,
    chapter: "Keep, stop, start",
    accent: ACCENTS.orange,
    question: "Keep, stop, start.",
    nudge: "One or two of each. A short list you'll actually follow.",
    heading: "Keep, stop, start",
    items: [
      { id: "keep", label: "Keep doing", core: true },
      { id: "stop", label: "Stop doing", core: true },
      { id: "start", label: "Start doing", core: true },
    ],
  },
  {
    kind: "text",
    id: "big",
    part: 2,
    chapter: "The big one",
    accent: ACCENTS.yellow,
    question: "One big thing for next year.",
    nudge:
      "Hard enough that you might fail, big enough that next December you'll say: that was the year I did that.",
    placeholder: "Run it, write it, build it, launch it.",
    heading: "My one big thing for next year",
    short: true,
    core: true,
  },
  {
    kind: "text",
    id: "time",
    part: 2,
    chapter: "Your people",
    accent: ACCENTS.cyan,
    question: "Who do you want more time with?",
    nudge: "Names. Then tell them.",
    placeholder: "The people you didn't see enough of.",
    heading: "Who I want more time with",
    short: true,
  },
  {
    kind: "text",
    id: "calendar",
    part: 2,
    chapter: "Make it happen",
    accent: ACCENTS.green,
    question: "What gets a date now, so it happens?",
    nudge:
      "A trip, a first, a thing with a friend you keep postponing. If it has no date it stays a wish.",
    placeholder: "What, and roughly when.",
    heading: "What I'm planning now",
  },
  {
    kind: "text",
    id: "say",
    part: 2,
    chapter: "Next December",
    accent: ACCENTS.purple,
    question: "What do you want to be able to say next December?",
    nudge: "One sentence, written as if it already happened.",
    placeholder: "This was the year I…",
    heading: "What I want to say next December",
    short: true,
  },
  {
    kind: "text",
    id: "note",
    part: 2,
    chapter: "A note to yourself",
    accent: ACCENTS.pink,
    question: "A note to yourself, to open in a year.",
    nudge: "What you'd want to be reminded of. What you hope is different.",
    placeholder: "Dear me,",
    heading: "A note to myself, for next December",
  },
];

export type Depth = "core" | "full";

/** The screens for a depth: every one, or only the essentials. */
export function stepsFor(depth: Depth): Step[] {
  if (depth === "full") return ALL_STEPS;
  return ALL_STEPS.flatMap((step): Step[] => {
    if (step.kind !== "group") return step.core ? [step] : [];
    const items = step.items.filter((item) => item.core);
    return items.length ? [{ ...step, items }] : [];
  });
}

/** How many questions a depth asks (the photo isn't one). */
export const questionCount = (depth: Depth) =>
  stepsFor(depth).reduce(
    (sum, step) =>
      sum +
      (step.kind === "group"
        ? step.items.length
        : step.kind === "photo"
          ? 0
          : 1),
    0
  );

export type Answers = Record<string, string>;
export type Scores = Record<string, number>;

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// A typed answer as paragraphs: a blank line starts a new one
const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${escapeHtml(part).replace(/\n/g, "<br>")}</p>`)
    .join("");

export const answered = (answers: Answers, id: string) =>
  (answers[id] ?? "").trim().length > 0;

/** A group's questions that have an answer. */
export const given = (answers: Answers, items: Item[]) =>
  items.filter((item) => answered(answers, item.id));

export const wordCount = (answers: Answers) =>
  Object.values(answers).join(" ").trim().split(/\s+/).filter(Boolean).length;

/**
 * The finished review as a piece: the title as a pull quote, the photo, then
 * every answer under its heading, in the order it was asked. Only what was
 * answered.
 */
export function reviewHtml(
  answers: Answers,
  scores: Scores | null,
  photoUrl: string | null
): string {
  let html = "";
  if (answered(answers, "title")) {
    html += `<blockquote><p>${escapeHtml(answers.title.trim())}</p></blockquote>`;
  }
  if (photoUrl) {
    html += `<img src="${escapeHtml(photoUrl)}" data-align="center">`;
  }
  for (const step of ALL_STEPS) {
    if (step.kind === "group") {
      const items = given(answers, step.items);
      if (!items.length) continue;
      html += `<h2>${escapeHtml(step.heading)}</h2>`;
      for (const item of items) {
        html += `<p><strong>${escapeHtml(item.label)}</strong></p>${paragraphs(answers[item.id])}`;
      }
    } else if (step.kind === "scores") {
      if (!scores) continue;
      html += `<h2>${escapeHtml(step.heading)}</h2><ul>`;
      for (const area of AREAS) {
        const why = (answers[`why-${area.id}`] ?? "").trim();
        html += `<li><p><strong>${escapeHtml(area.label)}:</strong> ${scores[area.id] ?? DEFAULT_SCORE} out of 10${why ? `. ${escapeHtml(why)}` : ""}</p></li>`;
      }
      html += "</ul>";
    } else if (step.kind === "text") {
      if (!step.heading || !answered(answers, step.id)) continue;
      html += `<h2>${escapeHtml(step.heading)}</h2>${paragraphs(answers[step.id])}`;
    }
  }
  return html;
}
