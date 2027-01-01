"use client";

import Link from "next/link";
import { useState } from "react";
import StatCard from "@/components/admin/StatCard";
import ActionRow from "@/components/shared/ActionRow";
import type { Report } from "@/lib/insights/report";
import styles from "./insights.module.css";

type Account = Report["accounts"][number];
type Flag = keyof Account["flags"];
const PAGE_SIZE = 25;
const metrics: [Flag, string, boolean?][] = [
  ["onboarded", "Completed onboarding"],
  ["draft", "Created a draft"],
  ["wrote", "Saved at least one word"],
  ["ten", "Reached 10 words"],
  ["hundred", "Reached 100 words"],
  ["finished", "Published or submitted"],
  ["empty", "Empty draft idle for 7+ days"],
  ["idle", "Unfinished writing idle for 7+ days"],
  ["clubStarted", "Opened club setup", true],
  ["setupDropped", "Started setup 24h+ ago, no club created", true],
  ["clubDetails", "Completed club details", true],
  ["clubCadence", "Selected cadence", true],
  ["created", "Created a club"],
  ["alone", "Only member of own club"],
  ["noReturn", "No visit after the first day of a club aged 7+ days", true],
  ["noRepeatVisit", "No visit after signup day · accounts aged 7+ days", true],
  ["read", "Read a riff piece"],
  ["replied", "Commented or reacted"],
  ["invited", "Copied or opened an invite to share", true],
  ["referred", "Joined via a tracked invitation", true],
];
const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export default function InsightsDashboard({
  report,
  start,
  referrers,
}: {
  report: Report;
  start: Date | null;
  referrers: Record<string, string>;
}) {
  const [filter, setFilter] = useState<Flag | null>(null);
  const [source, setSource] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  function showPage(index: number) {
    setPage(index);
    setExpanded(null);
  }
  function selectFilter(next: Flag | null) {
    setFilter(next);
    showPage(0);
  }
  const { accounts, signIns } = report;
  const group = accounts.filter(
    (account) => !source || account.source === source
  );
  const rows = group.filter((account) => !filter || account.flags[filter]);
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const current = Math.min(page, Math.max(0, pages - 1));
  const offset = current * PAGE_SIZE;
  const count = (flag: Flag) =>
    group.filter((account) => account.flags[flag]).length;
  const sources = [
    ...new Set(accounts.map((account) => account.source)),
  ].sort();
  const display = (value: string) => value.replaceAll("_", " ");

  return (
    <main className={styles.main}>
      <Link href="/admin">← Admin</Link>
      <h1>Riff Insights</h1>
      <p>
        {start
          ? `Accounts created since ${dateFormat.format(start)} UTC. This report covers up to 90 days.`
          : "Preview of all existing accounts."}{" "}
        Team accounts are excluded.
      </p>
      {!signIns && (
        <p className={styles.notice}>
          Event history unavailable. Counts reflect current records. Sign-in
          attempts, referral sources and return visits need event tracking.
        </p>
      )}
      {signIns && (
        <section>
          <h2>Sign-in across Riff</h2>
          <p>
            All entry points during this period, including returning users.
            Repeat attempts in the same browser count once per 24-hour journey.
          </p>
          <dl className={styles.stats}>
            {(
              [
                ["Signed-out visits", signIns.visitors],
                ["Started sign-in", signIns.started],
                ["Stopped before requesting a link · 24h", signIns.stopped],
                ["Email request failed", signIns.failed],
                ["Email link sent", signIns.sent],
                ["Signed in within 24h", signIns.complete],
                ["No sign-in within 24h", signIns.expired],
                ["Still within 24h", signIns.pending],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <section>
        <h2>{start ? "New accounts" : "All accounts"}</h2>
        {signIns && (
          <label>
            Source{" "}
            <select
              value={source}
              onChange={(event) => {
                setSource(event.target.value);
                showPage(0);
              }}
            >
              <option value="">All sources</option>
              {sources.map((item) => (
                <option key={item} value={item}>
                  {display(item)} (
                  {accounts.filter((user) => user.source === item).length})
                </option>
              ))}
            </select>
          </label>
        )}
        <div className={styles.cards}>
          <StatCard label="Accounts" value={group.length} accent="#000000" />
          <StatCard
            label="Started writing"
            value={count("wrote")}
            accent="#01EFFC"
          />
          <StatCard
            label="Finished a piece"
            value={count("finished")}
            accent="#00FF66"
          />
        </div>
        {signIns && (
          <>
            <h3>Return visits</h3>
            <p>
              Day 1 covers hours 24–48 after signup. Days 7 and 30 use the same
              24-hour window. Only accounts past that full window count.
            </p>
            <div className={styles.retention}>
              {[1, 7, 30].map((day) => {
                const eligible = group
                  .flatMap((account) => account.retention)
                  .filter((item) => item.day === day && item.value !== null);
                const returned = eligible.filter((item) => item.value).length;
                return (
                  <div key={day}>
                    Day {day}
                    <strong>
                      {eligible.length
                        ? `${returned} / ${eligible.length}`
                        : "Pending"}
                    </strong>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
      <section>
        <h2>Milestones and drop-offs</h2>
        <p>
          Select a row to filter journeys. Each account counts once per row and
          can reach several milestones.
        </p>
        <div className={styles.metrics}>
          {metrics
            .filter(([, , needsEvents]) => !needsEvents || signIns)
            .map(([key, label]) => {
              const total = count(key);
              const percent = group.length
                ? Math.round((total / group.length) * 100)
                : 0;
              return (
                <button
                  key={key}
                  aria-pressed={filter === key}
                  onClick={() => selectFilter(filter === key ? null : key)}
                >
                  <span>{label}</span>
                  <b>{total}</b>
                  <span className={styles.bar}>
                    <span style={{ width: percent + "%" }} />
                  </span>
                  <span>{group.length ? percent + "%" : "—"}</span>
                </button>
              );
            })}
        </div>
      </section>
      <section>
        <h2>Journeys ({rows.length})</h2>
        {filter && (
          <button className={styles.clear} onClick={() => selectFilter(null)}>
            Clear filter · {metrics.find(([key]) => key === filter)?.[1]} ×
          </button>
        )}
        {!rows.length && <p>No accounts match this selection.</p>}
        {rows.length > 0 && (
          <p>Times in UTC. Repeat reads show the latest read of each piece.</p>
        )}
        {pages > 1 && (
          <label className="mt-4 block">
            Journeys{" "}
            <select
              value={current}
              onChange={(event) => showPage(Number(event.target.value))}
            >
              {Array.from({ length: pages }, (_, index) => (
                <option key={index * PAGE_SIZE} value={index}>
                  {index * PAGE_SIZE + 1}–
                  {Math.min((index + 1) * PAGE_SIZE, rows.length)} of{" "}
                  {rows.length}
                </option>
              ))}
            </select>
          </label>
        )}
        {rows.slice(offset, offset + PAGE_SIZE).map((user) => (
          <div key={user.id} className={styles.journey}>
            <ActionRow
              arrow="expand"
              active={expanded === user.id}
              label={user.name + (signIns ? " · " + display(user.source) : "")}
              onClick={() => setExpanded(expanded === user.id ? null : user.id)}
            />
            {expanded === user.id && (
              <div className={styles.detail}>
                <Link href={`/profile/${user.id}`}>View profile</Link>
                {user.referrer && (
                  <p>
                    Invitation from{" "}
                    <Link href={`/profile/${user.referrer}`}>
                      {referrers[user.referrer] ?? "Former member"}
                    </Link>
                  </p>
                )}
                <ol>
                  {user.history.map((item) => (
                    <li key={item.at.toISOString() + item.label}>
                      <time dateTime={item.at.toISOString()}>
                        {dateFormat.format(item.at)}
                      </time>
                      {item.label}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        ))}
      </section>
    </main>
  );
}
