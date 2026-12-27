"use client";

import { useMemo } from "react";
import Image from "next/image";
import type { ZinePieceInfo } from "./types";

function PieceCard({
  piece,
  picked,
  onToggle,
  byline,
}: {
  piece: ZinePieceInfo;
  picked: boolean;
  onToggle: () => void;
  byline: boolean;
}) {
  const year = new Date(piece.date).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
  return (
    <button
      type="button"
      className="zn-card"
      aria-pressed={picked}
      onClick={onToggle}
    >
      <span className="zn-card-photo">
        {piece.coverImage && (
          <Image
            src={piece.coverImage}
            alt=""
            fill
            sizes="56px"
            style={{ objectFit: "cover" }}
          />
        )}
      </span>
      <span className="zn-card-text">
        <strong>{piece.title || "Untitled"}</strong>
        <span>
          {[
            byline ? piece.author.name : piece.riffTitle,
            piece.draft ? "Draft" : year,
            `${piece.wordCount.toLocaleString("en-US")} words`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <span className="zn-check" aria-hidden="true">
        {picked ? "✓" : ""}
      </span>
    </button>
  );
}

/** Chooses the pieces. A club's are grouped by who wrote them. */
export default function ZinePicker({
  pieces,
  byWriter,
  picked,
  onPick,
}: {
  pieces: ZinePieceInfo[];
  byWriter: boolean;
  picked: string[];
  onPick: (ids: string[]) => void;
}) {
  const writers = useMemo(() => {
    const groups = new Map<string, ZinePieceInfo[]>();
    for (const piece of pieces) {
      const group = groups.get(piece.author.id) ?? [];
      group.push(piece);
      groups.set(piece.author.id, group);
    }
    return [...groups.values()].sort((a, b) =>
      a[0].author.name.localeCompare(b[0].author.name)
    );
  }, [pieces]);
  const toggle = (id: string) =>
    onPick(
      picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]
    );
  const cards = (list: ZinePieceInfo[], byline: boolean) => (
    <div className="zn-cards">
      {list.map((piece) => (
        <PieceCard
          key={piece.id}
          piece={piece}
          picked={picked.includes(piece.id)}
          onToggle={() => toggle(piece.id)}
          byline={byline}
        />
      ))}
    </div>
  );

  if (!pieces.length) return <p>There’s nothing to print here yet.</p>;
  if (byWriter) {
    return (
      <>
        <p>
          We picked everyone’s newest piece to start. Swap, add or remove any
          you like.
        </p>
        {writers.map((group) => (
          <section key={group[0].author.id}>
            <h2 className="zn-heading">{group[0].author.name}</h2>
            {cards(group, false)}
          </section>
        ))}
      </>
    );
  }
  return (
    <section>
      <div className="zn-options">
        <button type="button" onClick={() => onPick(pieces.map((p) => p.id))}>
          Pick all
        </button>
        <button type="button" onClick={() => onPick([])}>
          Clear
        </button>
      </div>
      {cards(pieces, writers.length > 1)}
    </section>
  );
}
