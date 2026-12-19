"use client";

import { useState } from "react";
import TextInput from "@/components/TextInput";
import type history from "./history.json";
import s from "./rewind.module.css";

const pageSize = 6;
export default function Archive({ prs }: { prs: typeof history.prs }) {
  const [query, setQuery] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState("");
  const [order, setOrder] = useState("number");
  const [page, setPage] = useState(0);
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
  const last = Math.ceil(shown.length / pageSize) - 1;
  return (
    <section id="archive" className={s.archive}>
      <h2>Deep cuts.</h2>
      <p>{prs.length} PRs. Even the ones we left on the cutting room floor.</p>
      <div className={s.filters}>
        <TextInput
          type="search"
          placeholder="Search titles or #PR"
          aria-label="Search pull requests"
          value={query}
          onChange={(e) => {
            setPage(0);
            setQuery(e.target.value);
          }}
        />
        <select
          aria-label="Contributor"
          value={author}
          onChange={(e) => {
            setPage(0);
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
            setPage(0);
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
            setPage(0);
            setOrder(e.target.value);
          }}
        >
          <option value="number">Newest</option>
          <option value="edits">Most edits</option>
          <option value="commits">Most commits</option>
        </select>
      </div>
      <div className={s.pages}>
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          ← Prev
        </button>
        <span role="status">
          {shown.length
            ? `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, shown.length)} of ${shown.length}`
            : "No matches"}
        </span>
        <button disabled={page >= last} onClick={() => setPage(page + 1)}>
          Next →
        </button>
      </div>
      {shown.slice(page * pageSize, (page + 1) * pageSize).map((p) => (
        <a
          key={p.number}
          href={`https://github.com/kcabigon/riff/pull/${p.number}`}
          className={s.entry}
          target="_blank"
          rel="noreferrer"
        >
          <b>
            #{p.number}　{p.name}
          </b>
          <span>{p.title}</span>
          <small>
            {p.created.slice(5)}　{p.state.toLowerCase()}　·　{p.commits}{" "}
            {p.commits === 1 ? "commit" : "commits"}　·　
            {p.edits.toLocaleString("en-US")} edits ↗
          </small>
        </a>
      ))}
    </section>
  );
}
