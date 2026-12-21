"use client";

import { useState, type ReactNode } from "react";
import type history from "./history.json";
import s from "./rewind.module.css";

const metrics = {
  commits: "Commits",
  prs: "PRs",
  fixes: "Fixes",
  features: "Features",
  days: "Active days",
  streak: "Day streak",
  weekends: "Weekend commits",
  additions: "Lines added",
  deletions: "Lines cut",
};
type Metric = keyof typeof metrics;
type Member = (typeof history.people)[number] & { avatar: ReactNode };

export default function Board({ people }: { people: Member[] }) {
  const [metric, select] = useState<Metric>("commits");
  const sorted = [...people].sort((a, b) => b[metric] - a[metric]);
  const high = sorted[0][metric];
  const low = sorted[sorted.length - 1][metric];
  return (
    <div className={s.board}>
      <div className={s.controls}>
        {(Object.keys(metrics) as Metric[]).map((key) => (
          <button
            key={key}
            aria-pressed={metric === key}
            onClick={() => select(key)}
          >
            {metrics[key]}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {sorted.map((member) => (
          <div key={member.name} className={s.rank}>
            {member.avatar}
            <b>{member.name}</b>
            <span>
              <i style={{ width: (100 * member[metric]) / high + "%" }} />
            </span>
            <strong>{member[metric].toLocaleString("en-US")}</strong>
          </div>
        ))}
        <p className={s.detail}>
          {metrics[metric]}　/　Most by{" "}
          {sorted
            .filter((p) => p[metric] === high)
            .map((p) => p.name)
            .join(" & ")}{" "}
          · Fewest by{" "}
          {sorted
            .filter((p) => p[metric] === low)
            .map((p) => p.name)
            .join(" & ")}
        </p>
      </div>
    </div>
  );
}
