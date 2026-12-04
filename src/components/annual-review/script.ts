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
}

const rewind: Step[] = MONTHS.map((month, index) => ({
  id: `month-${index}`,
  chapter: "The Rewind",
  after: "Tim Ferriss's Past Year Review",
  accent: ACCENTS.yellow,
  question: month,
  nudge:
    index === 0
      ? "Open your camera roll and scroll to January. Then your calendar. Don't trust your memory: go look. What happened?"
      : `Camera roll, then calendar. What happened in ${month}?`,
  placeholder: "Trips, people, wins, hard days. A few lines is plenty.",
  heading: "",
}));

export const STEPS: Step[] = [
  ...rewind,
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

export const CHAPTERS = [...new Set(STEPS.map((step) => step.chapter))];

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

export const monthsAnswered = (answers: Answers) =>
  MONTHS.filter((_, index) => answered(answers, `month-${index}`)).length;

export const wordCount = (answers: Answers) =>
  Object.values(answers).join(" ").trim().split(/\s+/).filter(Boolean).length;

/**
 * The finished review as a piece: the one line as a pull quote, the year month
 * by month, then each answer under its heading. Only what was answered.
 */
export function reviewHtml(answers: Answers): string {
  let html = "";
  if (answered(answers, "line")) {
    html += `<blockquote><p>${escapeHtml(answers.line.trim())}</p></blockquote>`;
  }
  const months = MONTHS.map((month, index) => ({
    month,
    text: (answers[`month-${index}`] ?? "").trim(),
  })).filter((entry) => entry.text);
  if (months.length) {
    html += "<h2>The year, month by month</h2>";
    for (const { month, text } of months) {
      html += `<p><strong>${month}.</strong> ${escapeHtml(text).replace(/\n+/g, " ")}</p>`;
    }
  }
  for (const step of STEPS) {
    if (!step.heading || !answered(answers, step.id)) continue;
    html += `<h2>${escapeHtml(step.heading)}</h2>${paragraphs(answers[step.id])}`;
  }
  return html;
}
