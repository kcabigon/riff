"use client";

import { useEffect, useRef, useState } from "react";
import TextInput from "@/components/TextInput";
import type history from "./history.json";
import s from "./data.module.css";

const day = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export default function Archive({ prs }: { prs: typeof history.prs }) {
  const [query, setQuery] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState("");
  const [order, setOrder] = useState("number");
  const [offset, setOffset] = useState(0);
  const [pageSize, setPageSize] = useState(4);
  const list = useRef<HTMLDivElement>(null);

  // Fit complete rows between the filters and pager, including after rotation.
  useEffect(() => {
    const rows = list.current!;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const height = parseFloat(
        getComputedStyle(rows).getPropertyValue("--row")
      );
      setPageSize(
        Math.max(1, Math.min(10, Math.floor(contentRect.height / height)))
      );
    });
    observer.observe(rows);
    return () => observer.disconnect();
  }, []);

  const shown = prs.filter(
    (p) =>
      (!author || p.name === author) &&
      (!status || p.state === status) &&
      `#${p.number} ${p.title} ${p.name} ${p.created}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  shown.sort((a, b) =>
    order === "edits"
      ? b.edits - a.edits
      : order === "commits"
        ? b.commits - a.commits
        : b.number - a.number
  );
  const start = Math.floor(offset / pageSize) * pageSize;
  const end = Math.min(start + pageSize, shown.length);
  return (
    <div className={s.archive}>
      <div className={s.heading}>
        <h2>Deep cuts.</h2>
        <p>
          {prs.length} PRs. Even the ones we left on the cutting room floor.
        </p>
      </div>
      <div className={s.filters}>
        <TextInput
          type="search"
          placeholder="Search PRs"
          aria-label="Search pull requests"
          style={{ height: "var(--field)", padding: "0 12px" }}
          value={query}
          onChange={(e) => {
            setOffset(0);
            setQuery(e.target.value);
          }}
        />
        <select
          aria-label="Contributor"
          value={author}
          onChange={(e) => {
            setOffset(0);
            setAuthor(e.target.value);
          }}
        >
          <option value="">Everyone</option>
          {[...new Set(prs.map((p) => p.name))].sort().map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => {
            setOffset(0);
            setStatus(e.target.value);
          }}
        >
          <option value="">All PRs</option>
          <option value="MERGED">Merged</option>
          <option value="OPEN">Open</option>
          <option value="CLOSED">Closed</option>
        </select>
        <select
          aria-label="Sort by"
          value={order}
          onChange={(e) => {
            setOffset(0);
            setOrder(e.target.value);
          }}
        >
          <option value="number">Newest</option>
          <option value="edits">Most edits</option>
          <option value="commits">Most commits</option>
        </select>
      </div>
      <div
        ref={list}
        className={s.list}
        style={{ gridTemplateRows: `repeat(${pageSize},minmax(0,1fr))` }}
      >
        {shown.slice(start, end).map((p) => (
          <a
            key={p.number}
            href={`https://github.com/kcabigon/riff/pull/${p.number}`}
            className={s.entry}
            target="_blank"
            rel="noreferrer"
            title={p.title}
          >
            <b>
              <span>#{p.number}</span> {p.name}
            </b>
            <span>{p.title}</span>
            <small>
              <time dateTime={p.created}>
                {day.format(new Date(p.created))}
              </time>{" "}
              · {p.state.toLowerCase()} · {p.commits}{" "}
              {p.commits === 1 ? "commit" : "commits"} ·{" "}
              {p.edits.toLocaleString("en-US")} edits ↗
            </small>
          </a>
        ))}
        {!shown.length && (
          <button
            className={s.reset}
            onClick={() => {
              setStatus("");
              setAuthor("");
              setQuery("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      <div className={s.pages}>
        <button disabled={!start} onClick={() => setOffset(start - pageSize)}>
          ← Prev
        </button>
        <span role="status">
          {shown.length
            ? `${start + 1}–${end} of ${shown.length}`
            : "No matches"}
        </span>
        <button disabled={end >= shown.length} onClick={() => setOffset(end)}>
          Next →
        </button>
      </div>
    </div>
  );
}
