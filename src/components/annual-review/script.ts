// The Annual Review's script: every screen the writer is walked through, in
// order. No screen asks the same thing as the one before it, and there are
// four ways of answering (a few words, a ballot of one-liners, sliders, a
// paragraph), so it never feels like a form filled in order.
//
// The questions borrow from people who have done this for years; each
// chapter says whose idea it follows. Riff isn't affiliated with any of them.

// Riff's accents, one per chapter
export const ACCENTS = {
  green: "#00FF66",
  cyan: "#01EFFC",
  yellow: "#EECF01",
  orange: "#FF6B35",
  pink: "#C01582",
  purple: "#955CB5",
} as const;

// The awards: one line each, answer the ones that spark
export const AWARDS = [
  { id: "person", label: "Person of the year" },
  { id: "day", label: "Best day" },
  { id: "meal", label: "Best meal" },
  { id: "place", label: "Best place you went" },
  { id: "bought", label: "Best thing you bought for under $100" },
  { id: "obsession", label: "Thing you couldn't stop recommending" },
  { id: "mind", label: "Thing you changed your mind about" },
  { id: "surprise", label: "Biggest surprise" },
  { id: "hardest", label: "Hardest day" },
  { id: "proud", label: "Thing you're proudest of" },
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

interface StepBase {
  id: string;
  chapter: string;
  // Whose idea the chapter follows
  after: string;
  accent: string;
  question: string;
  // A line under the question
  nudge: string;
}

export type Step = StepBase &
  (
    | { kind: "words" } // three single words
    | { kind: "ballot" } // the awards, all on one screen
    | { kind: "photo" } // one photo
    | { kind: "scores" } // the sliders
    | {
        kind: "text";
        placeholder: string;
        // Heading for this answer in the finished review ("" for none)
        heading: string;
        // A one-line answer, not a paragraph
        short?: boolean;
        // Show the awards and scores beside the question, to write from
        showYear?: boolean;
      }
  );

export const STEPS: Step[] = [
  {
    kind: "words",
    id: "words",
    chapter: "Three Words",
    after: "",
    accent: ACCENTS.yellow,
    question: "Your year in three words.",
    nudge: "First ones that come to mind. Don't polish.",
  },
  {
    kind: "ballot",
    id: "awards",
    chapter: "The Awards",
    after:
      "My First Million's Milly Awards and Tim Ferriss's favorite question",
    accent: ACCENTS.green,
    question: "Hand out your awards.",
    nudge: "One line each. Skip any that don't spark. No wrong winners.",
  },
  {
    kind: "photo",
    id: "photo",
    chapter: "The Awards",
    after: "",
    accent: ACCENTS.green,
    question: "Photo of the year.",
    nudge:
      "One photo. It goes on your card and at the top of your review, and stays on your phone until you choose to keep it.",
  },
  {
    kind: "scores",
    id: "scores",
    chapter: "The Scorecard",
    after: "the wheel of life",
    accent: ACCENTS.cyan,
    question: "Score your year.",
    nudge: "Out of ten, gut feel. It draws the shape of your year.",
  },
  {
    kind: "text",
    id: "well",
    chapter: "The Honest Part",
    after: "James Clear's three questions",
    accent: ACCENTS.purple,
    question: "What went well?",
    nudge: "Brag a little. This is the one place it's allowed.",
    placeholder: "What you're proud of, and why it worked.",
    heading: "What went well",
    showYear: true,
  },
  {
    kind: "text",
    id: "notwell",
    chapter: "The Honest Part",
    after: "James Clear's three questions",
    accent: ACCENTS.purple,
    question: "What didn't?",
    nudge: "No spin. Just what happened.",
    placeholder: "What you'd do over.",
    heading: "What didn't go so well",
    showYear: true,
  },
  {
    kind: "text",
    id: "learned",
    chapter: "The Honest Part",
    after: "James Clear's three questions",
    accent: ACCENTS.purple,
    question: "What did you learn?",
    nudge:
      "If you had to hand this year's lesson to a friend in two sentences.",
    placeholder: "The thing you know now that you didn't in January.",
    heading: "What I learned",
  },
  {
    kind: "text",
    id: "complaint",
    chapter: "The Same Old Complaint",
    after: "Sam Parr's five-year journal and Shaan Puri's questions",
    accent: ACCENTS.pink,
    question: "What are you still complaining about?",
    nudge:
      "The thing you griped about this year and last year too. Then the honest part: how are you in your own way?",
    placeholder: "The complaint, then your part in it.",
    heading: "The complaint I keep repeating",
  },
  {
    kind: "text",
    id: "grateful",
    chapter: "Thank You",
    after: "Tiago Forte's Annual Life Review",
    accent: ACCENTS.yellow,
    question: "Who do you owe a thank-you?",
    nudge: "Names first. Then what they did.",
    placeholder: "The people who showed up for you.",
    heading: "Grateful for",
  },
  {
    kind: "text",
    id: "misogi",
    chapter: "Next Year",
    after: "Jesse Itzler's misogi",
    accent: ACCENTS.orange,
    question: "What's your misogi?",
    nudge:
      "One year-defining thing. Hard enough that you might fail, big enough that next December you'll say: that was the year I did that.",
    placeholder: "Run it, write it, build it, launch it.",
    heading: "My misogi",
    short: true,
  },
  {
    kind: "text",
    id: "adventures",
    chapter: "Next Year",
    after: "Jesse Itzler's Kevin's Rule",
    accent: ACCENTS.orange,
    question: "Six small adventures.",
    nudge:
      "One every two months. A day or a weekend you'd never take unless it was planned. Name as many as you can.",
    placeholder: "A trip, a first, a thing with a friend you keep postponing.",
    heading: "Six small adventures",
  },
  {
    kind: "text",
    id: "line",
    chapter: "One Line",
    after: "",
    accent: ACCENTS.green,
    question: "Your year in one sentence.",
    nudge: "This is the line on your card. Say it plainly.",
    placeholder: "The year I…",
    heading: "",
    short: true,
  },
];

// The chapters and whose idea each follows, for the front door
export const CHAPTERS = STEPS.filter(
  (step, index, all) =>
    all.findIndex((other) => other.chapter === step.chapter) === index
).map(({ chapter, after }) => ({ chapter, after }));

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

export const threeWords = (answers: Answers) =>
  ["word-1", "word-2", "word-3"]
    .map((id) => (answers[id] ?? "").trim())
    .filter(Boolean);

export const awardsGiven = (answers: Answers) =>
  AWARDS.map((award) => ({
    ...award,
    winner: (answers[`award-${award.id}`] ?? "").trim(),
  })).filter((award) => award.winner);

export const wordCount = (answers: Answers) =>
  Object.values(answers).join(" ").trim().split(/\s+/).filter(Boolean).length;

/**
 * The finished review as a piece: the one line as a pull quote, the photo,
 * the three words, the awards and the scorecard, then each written answer
 * under its heading. Only what was answered.
 */
export function reviewHtml(
  answers: Answers,
  scores: Scores | null,
  photoUrl: string | null
): string {
  let html = "";
  if (answered(answers, "line")) {
    html += `<blockquote><p>${escapeHtml(answers.line.trim())}</p></blockquote>`;
  }
  if (photoUrl) {
    html += `<img src="${escapeHtml(photoUrl)}" data-align="center">`;
  }
  const words = threeWords(answers);
  if (words.length) {
    html += `<p><strong>In ${words.length === 1 ? "a word" : "three words"}:</strong> ${escapeHtml(words.join(", "))}.</p>`;
  }
  const awards = awardsGiven(answers);
  if (awards.length) {
    html += "<h2>The awards</h2><ul>";
    for (const { label, winner } of awards) {
      html += `<li><p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(winner)}</p></li>`;
    }
    html += "</ul>";
  }
  if (scores) {
    html += "<h2>The scorecard</h2><ul>";
    for (const area of AREAS) {
      html += `<li><p><strong>${escapeHtml(area.label)}:</strong> ${scores[area.id] ?? DEFAULT_SCORE} out of 10</p></li>`;
    }
    html += "</ul>";
  }
  for (const step of STEPS) {
    if (step.kind !== "text" || !step.heading) continue;
    if (!answered(answers, step.id)) continue;
    html += `<h2>${escapeHtml(step.heading)}</h2>${paragraphs(answers[step.id])}`;
  }
  return html;
}
