"use client";

import { useState, type ReactNode } from "react";
import type history from "./history.json";
import s from "./data.module.css";

const labels = {
  commits: "Commits",
  prs: "PRs opened",
  features: "Features shipped",
};
type Metric = keyof typeof labels;
type Stats = Pick<typeof history, "months" | "daily" | "peaks">;

export default function Year({
  children,
  months,
  daily,
  peaks,
}: Stats & { children: ReactNode }) {
  const [metric, select] = useState<Metric>("commits");
  const [month, setMonth] = useState(() =>
    months.findIndex((m) => m.month === peaks.commits.month.label)
  );
  const chosen = months[month];
  const peak = peaks[metric];
  return (
    <div className={s.year}>
      <div className={s.summary}>{children}</div>
      <div className={s.controls} role="group" aria-label="Activity metric">
        {(Object.keys(labels) as Metric[]).map((key) => (
          <button
            key={key}
            aria-pressed={metric === key}
            onClick={() => {
              select(key);
              setMonth(
                months.findIndex((m) => m.month === peaks[key].month.label)
              );
            }}
          >
            {labels[key]}
          </button>
        ))}
        <span>Pick a month ↓</span>
      </div>
      <div
        className={s.chart}
        role="group"
        aria-label="Select a month"
        onPointerMove={(event) => {
          // Touch pointers stay captured by the first month as a finger moves.
          if (event.pointerType !== "touch") return;
          const { left, width } = event.currentTarget.getBoundingClientRect();
          const next = Math.floor(
            ((event.clientX - left) / width) * months.length
          );
          setMonth(Math.max(0, Math.min(months.length - 1, next)));
        }}
      >
        {months.map((m, i) => (
          <button
            key={m.month}
            aria-label={`${m.month}, ${m[metric]} ${labels[metric]}`}
            aria-pressed={month === i}
            onKeyDown={(event) => {
              const step =
                event.key === "ArrowRight"
                  ? 1
                  : event.key === "ArrowLeft"
                    ? -1
                    : 0;
              if (!step) return;
              event.preventDefault();
              const next = (i + step + months.length) % months.length;
              const target = event.currentTarget.parentElement?.children[next];
              if (target instanceof HTMLButtonElement)
                target.focus({ preventScroll: true });
            }}
            onFocus={() => setMonth(i)}
            onPointerEnter={() => setMonth(i)}
            onClick={() => setMonth(i)}
          >
            <svg
              viewBox="0 0 31 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M0 50 H31"
                stroke="currentColor"
                vectorEffect="non-scaling-stroke"
              />
              {daily
                .filter(
                  (d) => Number(d.date.slice(5, 7)) === i + 1 && d[metric]
                )
                .map((d) => {
                  const height = Math.sqrt(d[metric] / peak.day.count) * 100;
                  return (
                    <rect
                      key={d.date}
                      x={Number(d.date.slice(-2)) - 1}
                      y={50 - height / 2}
                      width=".9"
                      height={height}
                      fill="currentColor"
                    />
                  );
                })}
            </svg>
            <b>
              {m.month.slice(0, 1)}
              <span>{m.month.slice(1)}</span>
            </b>
          </button>
        ))}
      </div>
      <div className={s.readout} role="status" aria-atomic="true">
        <strong>{chosen.month} ’26</strong>
        <span>{chosen.commits} commits</span>
        <span>{chosen.prs} PRs</span>
        <span>{chosen.features} shipped</span>
      </div>
      <div
        className={s.peaks}
        aria-label={`Peak ${labels[metric].toLowerCase()}`}
      >
        {(["day", "week", "month"] as const).map((unit) => (
          <div key={unit}>
            Peak {unit}
            <strong>{peak[unit].count}</strong>
            <span>{peak[unit].label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
