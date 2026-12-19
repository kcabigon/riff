"use client";
import { useState } from "react";
import type history from "./history.json";
import s from "./rewind.module.css";
const labels = {
  commits: "Commits",
  prs: "PRs opened",
  features: "Features shipped",
};
type Metric = keyof typeof labels;
export default function Year({
  months,
  daily,
  peaks,
}: Pick<typeof history, "months" | "daily" | "peaks">) {
  const [metric, select] = useState<Metric>("commits");
  const [month, setMonth] = useState(() =>
    months.findIndex(
      (m) => m.commits === Math.max(...months.map((x) => x.commits))
    )
  );
  const chosen = months[month];
  const peak = peaks[metric];
  return (
    <div className={s.year}>
      <div className={s.controls}>
        {(Object.keys(labels) as Metric[]).map((key) => (
          <button
            key={key}
            aria-pressed={metric === key}
            onClick={() => {
              select(key);
              setMonth(
                months.findIndex((m) => m[key] === peaks[key].month.count)
              );
            }}
          >
            {labels[key]}
          </button>
        ))}
      </div>
      <div className={s.chart}>
        {months.map((m, i) => (
          <button
            type="button"
            key={m.month}
            aria-label={`${m.month}, ${m[metric]} ${labels[metric]}`}
            aria-pressed={month === i}
            onFocus={() => setMonth(i)}
            onPointerEnter={() => setMonth(i)}
            onClick={() => setMonth(i)}
          >
            <span>
              {daily
                .filter((d) => Number(d.date.slice(5, 7)) === i + 1)
                .map((d) => (
                  <i
                    key={d.date}
                    style={{
                      height: d[metric]
                        ? Math.sqrt(d[metric] / peak.day.count) * 100 + "%"
                        : "2px",
                    }}
                  />
                ))}
            </span>
            <b>
              {m.month.slice(0, 1)}
              <span>{m.month.slice(1)}</span>
            </b>
          </button>
        ))}
      </div>
      <div className={s.readout} aria-live="polite">
        <strong>{chosen.month} ’26</strong>
        <span>
          {chosen.commits} commits　/　{chosen.prs} PRs　/　{chosen.features}{" "}
          shipped
        </span>
      </div>
      <div className={s.peaks}>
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
