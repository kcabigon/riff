// Run from the repo root with node scripts/rewind.ts on Node 24+ (authenticated gh + git).
// Keep the aggregate results and selected PR fields in the server-only snapshot.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";

interface Pull {
  number: number;
  title: string;
  state: "MERGED" | "OPEN" | "CLOSED";
  author: { login: string };
  createdAt: string;
  mergedAt: string | null;
  mergeCommit: { oid: string } | null;
  headRefOid: string;
  headRefName: string;
  baseRefName: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  commits: { totalCount: number };
}

const command = (program: string, ...args: string[]) =>
  execFileSync(program, args, {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  }).trim();
const git = (...args: string[]) => command("git", ...args);
const query = `query($endCursor:String) {
  repository(owner:"kcabigon", name:"riff") {
    pullRequests(first:100, after:$endCursor) {
      nodes {
        number title state createdAt mergedAt mergeCommit { oid } author { login }
        headRefOid headRefName baseRefName additions deletions changedFiles commits { totalCount }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;
const pulls: Pull[] = command(
  "gh",
  "api",
  "graphql",
  "--paginate",
  "-f",
  `query=${query}`,
  "--jq",
  ".data.repository.pullRequests.nodes[]"
)
  .split("\n")
  .map((line) => JSON.parse(line));

// Include closed PRs and deleted branches whose heads GitHub still retains.
// Fetch objects without creating or moving any local or remote-tracking refs.
const branches = git("ls-remote", "--heads", "origin")
  .split("\n")
  .map((row) => row.split("\t")[0]);
const heads = [...new Set([...branches, ...pulls.map((p) => p.headRefOid)])];
git(
  "fetch",
  "--quiet",
  "--no-tags",
  "--no-write-fetch-head",
  "--refmap=",
  "origin",
  ...heads
);

const day = 86400000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const asOf = iso(Math.min(Date.now(), Date.parse("2026-12-31")));
const year = (date: string) =>
  date.startsWith("2026-") && date.slice(0, 10) <= asOf;
const month = (date: string) =>
  new Date(date).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
const label = (date: string) => `${month(date)} ${Number(date.slice(8, 10))}`;
const monday = (date: string) =>
  iso(Date.parse(date) - ((new Date(date).getUTCDay() + 6) % 7) * day);
const daily = Array.from(
  { length: 1 + (Date.parse(asOf) - Date.parse("2026-01-01")) / day },
  (_, i) => ({
    date: iso(Date.parse("2026-01-01") + i * day),
    commits: 0,
    prs: 0,
    features: 0,
  })
);
const days = new Map(daily.map((row) => [row.date, row]));

const names: Record<string, string> = {
  kcabigon: "Kyle",
  jarric22: "Jarric",
  pedersennnnn: "Chris",
  djorgensen316: "Derek",
};
// Same local-machine aliases as src/app/leaderboard/page.tsx.
const aliases: Record<string, string> = {
  ...names,
  "kyle.cabigon": "Kyle",
  kyle: "Kyle",
  kimberly: "Kyle",
  cdpeders: "Chris",
};
const merged = pulls.filter(
  (p) => p.baseRefName === "develop" && p.mergedAt && year(p.mergedAt)
);
const releases = pulls
  .filter((p) => p.baseRefName === "main" && p.mergedAt && year(p.mergedAt))
  .sort((a, b) => a.mergedAt!.localeCompare(b.mergedAt!));

// Date a launch by the first main PR containing its develop merge. A rewritten
// merge (#24) has a different object id but the same merge number and timestamp.
const shipped = new Map<string, string>();
for (const release of releases) {
  const log = git("log", "--format=%H%x09%ct%x09%s", release.mergeCommit!.oid);
  for (const row of log.split("\n")) {
    const [sha, time, subject] = row.split("\t");
    if (!shipped.has(sha)) shipped.set(sha, release.mergedAt!);
    const number = subject?.match(/^Merge pull request #(\d+) from /)?.[1];
    const key = `${number}-${time}`;
    if (number && !shipped.has(key)) shipped.set(key, release.mergedAt!);
  }
}

const openedThisYear = pulls.filter((p) => year(p.createdAt));
const isPromotion = (p: Pull) =>
  (p.baseRefName === "staging" && p.headRefName === "develop") ||
  (p.baseRefName === "main" &&
    ["staging", "develop"].includes(p.headRefName)) ||
  (["staging", "main"].includes(p.baseRefName) &&
    p.headRefName.startsWith("promote/"));
const promotions = openedThisYear.filter(isPromotion);
const prs = openedThisYear.filter((p) => !isPromotion(p));
const owner = (p: Pull) => names[p.author.login];
function displayTitle(p: Pull) {
  // #323 quotes a literal GitHub handle. Reject future contact details and
  // links before writing the snapshot, so a human can supply a clean title.
  const title =
    p.number === 323 ? "fix: update Chris's GitHub handle" : p.title;
  const text = title.replace(
    /\b(ARCHITECTURE\.md|Riff\.clubId|trash\.png|robots\.txt)\b/g,
    ""
  );
  assert(
    !/@|:\/\/|\b[\w-]+\.[a-z]{2,}\b/i.test(text) &&
      !Object.keys(names).some((handle) => text.toLowerCase().includes(handle)),
    `Check title of PR #${p.number} for private details`
  );
  return title;
}
for (const p of prs) {
  assert(owner(p), `Unknown author on #${p.number}`);
  days.get(p.createdAt.slice(0, 10))!.prs++;
}
const work = merged.map((p) => {
  const date =
    shipped.get(p.mergeCommit!.oid) ??
    shipped.get(`${p.number}-${Date.parse(p.mergedAt!) / 1000}`);
  const feature = /^feat:/i.test(p.title) ? date : undefined;
  if (feature) days.get(feature.slice(0, 10))!.features++;
  return {
    ...p,
    feature,
    shipped: date?.slice(0, 10) ?? null,
    wait: date
      ? Math.floor((Date.parse(date) - Date.parse(p.mergedAt!)) / day)
      : null,
  };
});
const releaseDates = new Map(work.map((p) => [p.number, p.shipped]));
const archive = prs
  .map((p) => ({
    number: p.number,
    name: owner(p),
    title: displayTitle(p),
    created: p.createdAt.slice(0, 10),
    merged: p.mergedAt?.slice(0, 10) ?? null,
    shipped:
      releaseDates.get(p.number) ??
      (p.mergeCommit && shipped.get(p.mergeCommit.oid)?.slice(0, 10)) ??
      null,
    state: p.state,
    commits: p.commits.totalCount,
    files: p.changedFiles,
    edits: p.additions + p.deletions,
  }))
  .sort((a, b) => b.number - a.number);

// Count original authored work, once per author/time/subject across rebases.
// Exclude merge commits and GitHub squash copies, retaining the PR originals.
const copies = new Set(merged.map((p) => p.mergeCommit!.oid));
const log = git(
  "log",
  "--no-merges",
  "--name-only",
  "--no-renames",
  "--format=%x1e%H%x09%ae%x09%at%x09%s",
  ...heads
);
const seen = new Set<string>();
const commits: {
  name: string | undefined;
  date: string;
  fix: boolean;
  weekend: boolean;
  paths: string[];
}[] = [];
for (const entry of log.split("\x1e").slice(1)) {
  const [header, ...paths] = entry.trim().split("\n");
  const [sha, email, time, subject] = header.split("\t");
  const date = iso(Number(time) * 1000);
  const key = `${email}-${time}-${subject}`;
  if (!year(date) || copies.has(sha) || seen.has(key)) continue;
  seen.add(key);
  const alias = email
    .split("@")[0]
    .replace(/^\d+\+/, "")
    .toLowerCase();
  const name = aliases[alias];
  assert(name || email === "noreply@anthropic.com", `Unknown author at ${sha}`);
  days.get(date)!.commits++;
  commits.push({
    name,
    date,
    fix: /^fix:/i.test(subject),
    weekend: [0, 6].includes(new Date(date).getUTCDay()),
    paths: paths.filter((path) => path.startsWith("src/")),
  });
}

function highest<T>(rows: T[], score: (row: T) => number) {
  return rows.reduce((a, b) => (score(b) > score(a) ? b : a));
}
function stats(name?: string) {
  const personal = commits.filter((c) => !name || c.name === name);
  const opened = prs.filter((p) => !name || owner(p) === name);
  const contributions = work.filter((p) => !name || owner(p) === name);
  const files = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const commit of personal) {
    counts.set(commit.date, (counts.get(commit.date) ?? 0) + 1);
    for (const path of commit.paths)
      files.set(path, (files.get(path) ?? 0) + 1);
  }
  const [path, count] = highest([...files], (pair) => pair[1]);
  const [best, high] = highest([...counts].sort(), (pair) => pair[1]);
  let streak = 0,
    current = 0;
  for (const d of daily) {
    current = counts.has(d.date) ? current + 1 : 0;
    streak = Math.max(current, streak);
  }
  return {
    commits: personal.length,
    prs: opened.length,
    promotions: promotions.filter((p) => !name || owner(p) === name).length,
    merged: contributions.length,
    features: contributions.filter((p) => p.feature).length,
    pending: contributions.filter((p) => p.wait === null).length,
    days: counts.size,
    weekends: personal.filter((c) => c.weekend).length,
    fixes: personal.filter((c) => c.fix).length,
    additions: contributions.reduce((sum, p) => sum + p.additions, 0),
    deletions: contributions.reduce((sum, p) => sum + p.deletions, 0),
    streak,
    bestDay: { label: label(best), count: high },
    file: { path, count },
  };
}

const totals = {
  ...stats(),
  releases: releases.length,
  unassigned: commits.filter((c) => !c.name).length,
};
const months = [...new Set(daily.map((row) => month(row.date)))].map((m) => {
  const rows = daily.filter((d) => month(d.date) === m);
  return {
    month: m,
    days: rows.filter((r) => r.commits).length,
    commits: rows.reduce((s, r) => s + r.commits, 0),
    prs: rows.reduce((s, r) => s + r.prs, 0),
    features: rows.reduce((s, r) => s + r.features, 0),
  };
});
const people = Object.values(names).map((name) => {
  const summary = stats(name);
  const activity = months.map(({ month }) => ({
    month,
    commits: 0,
    prs: 0,
    features: 0,
  }));
  const bucket = (date: string) => activity[Number(date.slice(5, 7)) - 1];
  for (const c of commits) if (c.name === name) bucket(c.date).commits++;
  for (const p of prs) if (owner(p) === name) bucket(p.createdAt).prs++;
  for (const p of work)
    if (owner(p) === name && p.feature) bucket(p.feature).features++;
  for (const key of ["commits", "prs", "features"] as const) {
    assert.equal(
      activity.reduce((sum, m) => sum + m[key], 0),
      summary[key]
    );
  }
  return { name, ...summary, months: activity };
});
function peak(metric: "commits" | "prs" | "features") {
  const weeks = new Map<string, number>();
  for (const d of daily) {
    const week = monday(d.date);
    weeks.set(week, (weeks.get(week) ?? 0) + d[metric]);
  }
  const bestDay = highest(daily, (d) => d[metric]);
  const bestMonth = highest(months, (d) => d[metric]);
  const [week, count] = highest([...weeks], (pair) => pair[1]);
  const end = iso(Date.parse(week) + 6 * day);
  assert.equal(
    months.reduce((sum, m) => sum + m[metric], 0),
    totals[metric]
  );
  return {
    day: { label: label(bestDay.date), count: bestDay[metric] },
    week: {
      label: `${label(week)}–${month(end) === month(week) ? Number(end.slice(8)) : label(end)}`,
      count,
    },
    month: { label: bestMonth.month, count: bestMonth[metric] },
  };
}
const peaks = {
  commits: peak("commits"),
  prs: peak("prs"),
  features: peak("features"),
};
function record(score: (p: (typeof work)[number]) => number) {
  const p = highest(work, score);
  return {
    name: owner(p),
    number: p.number,
    title: displayTitle(p),
    count: score(p),
  };
}
const records = {
  edits: record((p) => p.additions + p.deletions),
  commits: record((p) => p.commits.totalCount),
  files: record((p) => p.changedFiles),
  wait: record((p) => p.wait ?? -1),
};
writeFileSync(
  "src/app/admin/2026-rewind/history.json",
  JSON.stringify(
    { asOf, totals, people, months, peaks, records, daily, prs: archive },
    null,
    2
  ) + "\n"
);
