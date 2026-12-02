"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { useEditor, EditorContent } from "@tiptap/react";
import { getSharedExtensions } from "@/components/editor/extensions/sharedExtensions";
import { extractFirstImage } from "@/lib/extract-first-image";
import Avatar from "@/components/shared/Avatar";
import "@/app/write/[pieceId]/editor.css";
import "./magazine.css";

export interface MagazinePiece {
  id: string;
  title: string;
  subtitle: string | null;
  content: string;
  coverImage: string | null;
  readLengthMin: number;
  author: { id: string; name: string; avatarUrl: string | null };
}

export interface MagazineIssueData {
  riffId: string;
  clubName: string | null;
  // "Volume 3: Title", as shown on the riff page
  title: string;
  volumeNumber: number | null;
  riffTitle: string | null;
  // Plain-text opening of the prompt
  prompt: string;
  // "December 2026"
  issueDate: string;
  pieces: MagazinePiece[];
}

// One accent per article, in order. Only the palette colors that black type
// reads well on, since text-led openers set the title on the accent.
const ACCENTS = ["#00FF66", "#01EFFC", "#EECF01", "#FF6B35"];

// How many pieces the cover names before "and more"
const MAX_COVER_LINES = 4;

const twoDigits = (n: number) => String(n).padStart(2, "0");

function accentStyle(index: number): CSSProperties {
  return { "--mag-accent": ACCENTS[index % ACCENTS.length] } as CSSProperties;
}

/** A piece's writing, laid out by magazine.css. Same extensions as the read page. */
function ArticleBody({ content }: { content: string }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: getSharedExtensions(),
    content,
    editable: false,
  });

  if (!editor) return <div className="mag-body mag-body-loading" />;

  return (
    <div className="mag-body write-editor">
      <EditorContent editor={editor} />
    </div>
  );
}

function Article({
  piece,
  index,
  riffId,
  next,
}: {
  piece: MagazinePiece;
  index: number;
  riffId: string;
  next: MagazinePiece | null;
}) {
  return (
    <article
      id={`piece-${piece.id}`}
      className={`mag-article ${piece.coverImage ? "mag-photo-led" : "mag-text-led"}`}
      style={accentStyle(index)}
    >
      <header className="mag-opener">
        {piece.coverImage && (
          <div className="mag-opener-photo">
            <Image
              src={piece.coverImage}
              alt=""
              fill
              sizes="100vw"
              style={{ objectFit: "cover" }}
              priority={index === 0}
            />
          </div>
        )}
        <div className="mag-opener-text">
          <p className="mag-kicker">No. {twoDigits(index + 1)}</p>
          <h2 className="mag-title">{piece.title || "Untitled"}</h2>
          {piece.subtitle && <p className="mag-subtitle">{piece.subtitle}</p>}
          <div className="mag-byline">
            <Avatar
              user={{
                id: piece.author.id,
                name: piece.author.name,
                username: null,
                avatarUrl: piece.author.avatarUrl,
              }}
              size={40}
            />
            <p>
              By <strong>{piece.author.name}</strong>
              <span className="mag-dot">·</span>
              {piece.readLengthMin} min read
            </p>
          </div>
        </div>
      </header>

      <ArticleBody content={piece.content} />

      <footer className="mag-article-end">
        <span className="mag-endmark" aria-hidden="true" />
        <Link
          className="mag-link"
          href={`/read/${piece.id}?riff=${riffId}`}
          prefetch={false}
        >
          Comment on this piece
        </Link>
        {next && (
          <a className="mag-next" href={`#piece-${next.id}`}>
            <span className="mag-kicker">Next</span>
            <span className="mag-next-title">{next.title || "Untitled"}</span>
            <span className="mag-next-author">{next.author.name}</span>
          </a>
        )}
      </footer>
    </article>
  );
}

export default function MagazineIssue({ issue }: { issue: MagazineIssueData }) {
  const { pieces } = issue;
  const coverRef = useRef<HTMLElement>(null);
  const [pastCover, setPastCover] = useState(false);

  // The bar sits clear over the cover and turns solid once it's scrolled away
  useEffect(() => {
    const cover = coverRef.current;
    if (!cover) return;
    const observer = new IntersectionObserver(
      ([entry]) => setPastCover(!entry.isIntersecting),
      { rootMargin: "-56px 0px 0px 0px" }
    );
    observer.observe(cover);
    return () => observer.disconnect();
  }, []);

  // The cover photo: the first piece cover, else the first photo in any piece
  let coverPhoto: string | null = null;
  for (const piece of pieces) {
    coverPhoto = piece.coverImage;
    if (coverPhoto) break;
  }
  if (!coverPhoto) {
    for (const piece of pieces) {
      coverPhoto = extractFirstImage(piece.content);
      if (coverPhoto) break;
    }
  }

  const masthead = issue.clubName ?? "Riff";
  // The masthead is sized so its longest word fits the cover's width
  const mastheadChars = Math.max(
    6,
    ...masthead.split(/\s+/).map((word) => word.length)
  );
  const volume = issue.volumeNumber
    ? `Volume ${twoDigits(issue.volumeNumber)}`
    : null;
  const headline = issue.riffTitle || issue.title;
  const coverLines = pieces.slice(0, MAX_COVER_LINES);
  const moreCount = pieces.length - coverLines.length;

  return (
    <div className="magazine">
      <nav
        className={`mag-bar ${pastCover ? "mag-bar-solid" : ""}`}
        aria-label="Magazine"
      >
        <Link href={`/riffs/${issue.riffId}`} className="mag-bar-link">
          Close
        </Link>
        <span className="mag-bar-title">
          {masthead}
          {volume && <span className="mag-bar-volume"> · {volume}</span>}
        </span>
        <a href="#contents" className="mag-bar-link">
          Contents
        </a>
      </nav>

      <header
        ref={coverRef}
        className={`mag-cover ${coverPhoto ? "" : "mag-cover-plain"}`}
      >
        {coverPhoto && (
          <>
            <Image
              src={coverPhoto}
              alt=""
              fill
              priority
              sizes="100vw"
              style={{ objectFit: "cover" }}
            />
            <div className="mag-cover-shade" />
          </>
        )}
        <div className="mag-cover-inner">
          <p className="mag-cover-meta">
            {[volume, issue.issueDate].filter(Boolean).join(" · ")}
          </p>
          <h1
            className="mag-masthead"
            style={{ "--mag-masthead-chars": mastheadChars } as CSSProperties}
          >
            {masthead}
          </h1>
          <div className="mag-cover-foot">
            <div className="mag-cover-headline">
              <p className="mag-cover-title">{headline}</p>
              {issue.prompt && <p className="mag-cover-deck">{issue.prompt}</p>}
            </div>
            {coverLines.length > 0 && (
              <ul className="mag-cover-lines">
                {coverLines.map((piece) => (
                  <li key={piece.id}>
                    <a href={`#piece-${piece.id}`}>
                      <span className="mag-cover-line-title">
                        {piece.title || "Untitled"}
                      </span>
                      <span className="mag-cover-line-author">
                        {piece.author.name}
                      </span>
                    </a>
                  </li>
                ))}
                {moreCount > 0 && (
                  <li className="mag-cover-line-author">
                    and {moreCount} more
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      </header>

      <section id="contents" className="mag-contents">
        <div className="mag-contents-head">
          <p className="mag-kicker">In this issue</p>
          <h2>Contents</h2>
          <p className="mag-contents-note">
            {pieces.length === 1 ? "1 piece" : `${pieces.length} pieces`}
            {" · "}
            {pieces.reduce((sum, p) => sum + p.readLengthMin, 0)} min
          </p>
        </div>
        {pieces.length === 0 ? (
          <p className="mag-empty">No pieces were submitted to this riff.</p>
        ) : (
          <ol className="mag-contents-list">
            {pieces.map((piece, index) => (
              <li key={piece.id}>
                <a href={`#piece-${piece.id}`} style={accentStyle(index)}>
                  <span className="mag-contents-number">
                    {twoDigits(index + 1)}
                  </span>
                  <span className="mag-contents-text">
                    <span className="mag-contents-title">
                      {piece.title || "Untitled"}
                    </span>
                    <span className="mag-contents-author">
                      {piece.author.name}
                      <span className="mag-dot">·</span>
                      {piece.readLengthMin} min
                    </span>
                  </span>
                  {piece.coverImage && (
                    <span className="mag-contents-thumb">
                      <Image
                        src={piece.coverImage}
                        alt=""
                        fill
                        sizes="96px"
                        style={{ objectFit: "cover" }}
                      />
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ol>
        )}
      </section>

      {pieces.map((piece, index) => (
        <Article
          key={piece.id}
          piece={piece}
          index={index}
          riffId={issue.riffId}
          next={pieces[index + 1] ?? null}
        />
      ))}

      <footer className="mag-colophon">
        <p className="mag-kicker">
          {[masthead, volume].filter(Boolean).join(" · ")}
        </p>
        {pieces.length > 0 && (
          <p className="mag-colophon-names">
            Written by{" "}
            {[...new Set(pieces.map((p) => p.author.name))].join(", ")}
          </p>
        )}
        <Link href={`/riffs/${issue.riffId}`} className="mag-link">
          Back to the riff
        </Link>
      </footer>
    </div>
  );
}
