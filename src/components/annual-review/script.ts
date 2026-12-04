// The Annual Review's script: every screen the writer is walked through, in
// order. The questions borrow from people who have done this for years; each
// chapter says whose method it follows. Riff isn't affiliated with any of them.

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

// Riff's accents, one per chapter
export const ACCENTS = {
  green: "#00FF66",
  cyan: "#01EFFC",
  yellow: "#EECF01",
  orange: "#FF6B35",
  pink: "#C01582",
  purple: "#955CB5",
} as const;

export interface Step {
  // Where the answer is kept
  id: string;
  chapter: string;
  // Whose method the chapter follows
  after: string;
  accent: string;
  question: string;
  // A line under the question: where to look, or how to think about it
  nudge: string;
  placeholder: string;
  // Heading for this answer in the finished review ("" for the months, which
  // are gathered under one heading)
  heading: string;
  // Show the writer's month notes beside the question, to answer from
  showMonths?: boolean;
  // A short answer (one line), not a paragraph
  short?: boolean;
  // The month whose photos are shown with the question (the Rewind)
  month?: number;
  // The screen where photos are picked: no question to answer
  photos?: boolean;
}

const REWIND = {
  chapter: "The Rewind",
  after: "Tim Ferriss's Past Year Review",
  accent: ACCENTS.yellow,
};

// Where the photos are picked. They are the evidence the Rewind works from.
const BRING: Step = {
  ...REWIND,
  id: "photos",
  question: "Bring your year.",
  nudge:
    "Pick photos from this year: ten, thirty, whatever catches your eye as you scroll. We sort them by month. They stay on your phone until you choose to keep your review.",
  placeholder: "",
  heading: "",
  photos: true,
};

const monthStep = (month: number): Step => ({
  ...REWIND,
  id: `month-${month}`,
  question: MONTHS[month],
  nudge: "What was going on here?",
  placeholder: "Where you were, who you were with, how it felt.",
  heading: "",
  month,
});

// With no photos to go by, the year is walked a season at a time
const SEASONS = [
  "January to March",
  "April to June",
  "July to September",
  "October to December",
];
const seasonStep = (season: number): Step => ({
  ...REWIND,
  id: `season-${season}`,
  question: SEASONS[season],
  nudge:
    "What happened? Trips, people, wins, hard days. Your calendar will remind you.",
  placeholder: "A few lines is plenty.",
  heading: "",
});

const MISSED: Step = {
  ...REWIND,
  id: "missed",
  question: "What did the photos miss?",
  nudge:
    "The things nobody takes a picture of: the hard months, the quiet wins, the news you got on a Tuesday.",
  placeholder: "What else happened this year?",
  heading: "",
};

/**
 * The screens for this writer, in order: the photos, the Rewind (a screen for
 * each month they have photos from, or four seasons if they brought none),
 * then the questions.
 */
export function stepsFor(photoMonths: number[]): Step[] {
  const months = [...new Set(photoMonths.filter((m) => m >= 0))].sort(
    (a, b) => a - b
  );
  const rewind = months.length
    ? [...months.map(monthStep), MISSED]
    : SEASONS.map((_, season) => seasonStep(season));
  return [BRING, ...rewind, ...QUESTIONS];
}

export const QUESTIONS: Step[] = [
  {
    id: "peaks",
    chapter: "Peaks and Pits",
    after: "Tim Ferriss's Past Year Review",
    accent: ACCENTS.green,
    question: "What gave you the most energy?",
    nudge:
      "Look back over your months. Which people, places and things lit you up? Name them.",
    placeholder: "The people, the places, the things you did.",
    heading: "What gave me energy",
    showMonths: true,
  },
  {
    id: "pits",
    chapter: "Peaks and Pits",
    after: "Tim Ferriss's Past Year Review",
    accent: ACCENTS.green,
    question: "What drained you?",
    nudge:
      "Same list, other column. The commitments, people and habits you'd happily never repeat.",
    placeholder: "Be specific. Nobody sees this unless you share it.",
    heading: "What drained me",
    showMonths: true,
  },
  {
    id: "grateful",
    chapter: "Thank You",
    after: "Tiago Forte's Annual Life Review",
    accent: ACCENTS.pink,
    question: "Who and what are you grateful for?",
    nudge:
      "Gratitude before goals. Who showed up for you this year? What went right that you didn't earn?",
    placeholder: "Names first.",
    heading: "Grateful for",
  },
  {
    id: "well",
    chapter: "The Honest Part",
    after: "James Clear's three questions",
    accent: ACCENTS.cyan,
    question: "What went well this year?",
    nudge: "Brag a little. This is the one place it's allowed.",
    placeholder: "What you're proud of.",
    heading: "What went well",
  },
  {
    id: "notwell",
    chapter: "The Honest Part",
    after: "James Clear's three questions",
    accent: ACCENTS.cyan,
    question: "What didn't go so well?",
    nudge: "No spin. Just what happened.",
    placeholder: "What you'd do over.",
    heading: "What didn't go so well",
  },
  {
    id: "learned",
    chapter: "The Honest Part",
    after: "James Clear's three questions",
    accent: ACCENTS.cyan,
    question: "What did you learn?",
    nudge:
      "If you had to hand this year's lesson to a friend in two sentences, what would you say?",
    placeholder: "The thing you know now that you didn't in January.",
    heading: "What I learned",
  },
  {
    id: "complaint",
    chapter: "The Same Old Complaint",
    after: "Sam Parr's five-year journal and Shaan Puri's questions",
    accent: ACCENTS.purple,
    question: "What are you still complaining about?",
    nudge:
      "The thing you griped about this year that you also griped about last year. And the honest follow-up: how are you in your own way?",
    placeholder: "The complaint, then your part in it.",
    heading: "The complaint I keep repeating",
  },
  {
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
    id: "adventures",
    chapter: "Next Year",
    after: "Jesse Itzler's Kevin's Rule",
    accent: ACCENTS.orange,
    question: "Six small adventures.",
    nudge:
      "One every two months. A day or a weekend you'd never take unless it was on the calendar. Name as many as you can.",
    placeholder: "A trip, a first, a thing with a friend you keep postponing.",
    heading: "Six small adventures",
  },
  {
    id: "habit",
    chapter: "Next Year",
    after: "Jesse Itzler's winning habit",
    accent: ACCENTS.orange,
    question: "One habit for the first quarter.",
    nudge: "Just one, just for three months. What would change the most?",
    placeholder: "Small enough to actually do.",
    heading: "One habit to start",
    short: true,
  },
  {
    id: "line",
    chapter: "One Line",
    after: "",
    accent: ACCENTS.green,
    question: "Your year in one sentence.",
    nudge:
      "This is the line that goes on your card. Read back what you wrote and say it plainly.",
    placeholder: "The year I…",
    heading: "",
    short: true,
  },
];

// The chapters and whose method each follows, for the front door
export const CHAPTERS = [
  { chapter: REWIND.chapter, after: REWIND.after },
  ...QUESTIONS.filter(
    (step, index) =>
      index === 0 || QUESTIONS[index - 1].chapter !== step.chapter
  ).map(({ chapter, after }) => ({ chapter, after })),
].filter(
  (entry, index, all) =>
    all.findIndex((other) => other.chapter === entry.chapter) === index
);

export type Answers = Record<string, string>;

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

// What was written in the Rewind, in order, each under its label
export function rewindNotes(
  answers: Answers
): { id: string; label: string; month: number | null; text: string }[] {
  const notes = [
    ...MONTHS.map((label, month) => ({
      id: `month-${month}`,
      label,
      month: month as number | null,
    })),
    ...SEASONS.map((label, season) => ({
      id: `season-${season}`,
      label,
      month: null,
    })),
    { id: "missed", label: "And the rest", month: null },
  ];
  return notes
    .map((note) => ({ ...note, text: (answers[note.id] ?? "").trim() }))
    .filter((note) => note.text);
}

export const wordCount = (answers: Answers) =>
  Object.values(answers).join(" ").trim().split(/\s+/).filter(Boolean).length;

/**
 * The finished review as a piece: the one line as a pull quote, the year as
 * it was rewound (each month's photos under its note), then each answer
 * under its heading. Only what was answered. `photoUrls` gives the uploaded
 * address of each month's photos.
 */
export function reviewHtml(
  answers: Answers,
  photoUrls: Record<number, string[]> = {}
): string {
  let html = "";
  if (answered(answers, "line")) {
    html += `<blockquote><p>${escapeHtml(answers.line.trim())}</p></blockquote>`;
  }
  const notes = rewindNotes(answers);
  const shown = new Set<number>();
  if (notes.length || Object.keys(photoUrls).length) {
    html += "<h2>The year</h2>";
    for (const { label, month, text } of notes) {
      html += `<p><strong>${escapeHtml(label)}.</strong> ${escapeHtml(text).replace(/\n+/g, " ")}</p>`;
      if (month !== null) {
        shown.add(month);
        for (const url of photoUrls[month] ?? []) {
          html += `<img src="${escapeHtml(url)}" data-align="center">`;
        }
      }
    }
    // Photos from months nothing was written about still belong in the year
    for (const [month, urls] of Object.entries(photoUrls)) {
      if (shown.has(Number(month))) continue;
      for (const url of urls) {
        html += `<img src="${escapeHtml(url)}" data-align="center">`;
      }
    }
  }
  for (const step of QUESTIONS) {
    if (!step.heading || !answered(answers, step.id)) continue;
    html += `<h2>${escapeHtml(step.heading)}</h2>${paragraphs(answers[step.id])}`;
  }
  return html;
}
