"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import Image from "next/image";
import Link from "next/link";
import Avatar from "@/components/shared/Avatar";
// integration: antenna
import { ANTENNA_NODE } from "@/integrations/antenna";
import PieceReader, { type CommentData } from "@/components/read/PieceReader";
import ReadToggle from "@/components/read/ReadToggle";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import MagazineBook from "./book/MagazineBook";
import { fitToWidth } from "./fitText";
import type { CommentAuthor } from "@/types";
import "@/app/write/[pieceId]/editor.css";
import "./magazine.css";

export type MagazineComment = CommentData;

export interface MagazinePiece {
  id: string;
  title: string;
  subtitle: string | null;
  content: string;
  coverImage: string | null;
  readLengthMin: number;
  isPublic?: boolean;
  comments: MagazineComment[];
  author: { id: string; name: string; avatarUrl: string | null };
}

export interface MagazineIssueData {
  riffId: string;
  clubId: string | null;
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

// The fixed bar's height, matching .mag-bar in magazine.css
const BAR_HEIGHT = 56;

// Computers (a wide screen and a mouse or trackpad) turn pages; phones and
// tablets scroll
const PAGE_TURNING = "(min-width: 1024px) and (pointer: fine)";

const twoDigits = (n: number) => String(n).padStart(2, "0");

function accentStyle(index: number): CSSProperties {
  return { "--mag-accent": ACCENTS[index % ACCENTS.length] } as CSSProperties;
}

// How long a piece's last lines must stay on screen before it counts as read,
// so jumping or flicking past the end of a piece doesn't mark it
const READ_DWELL_MS = 1500;

function Article({
  piece,
  index,
  issue,
  currentUser,
  isRiffMode,
  onRiffMode,
  next,
}: {
  piece: MagazinePiece;
  index: number;
  issue: MagazineIssueData;
  currentUser: CommentAuthor;
  isRiffMode: boolean;
  onRiffMode: (on: boolean) => void;
  next: MagazinePiece | null;
}) {
  const { riffId } = issue;
  const endRef = useRef<HTMLDivElement>(null);
  const isOwnPiece = piece.author.id === currentUser.id;

  // Reaching the end of a piece and staying there marks it read, as finishing
  // it on the read page does. Your own piece is never a "read".
  useEffect(() => {
    const end = endRef.current;
    if (!end || isOwnPiece) return;
    let timer: number | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (!entry.isIntersecting) return;
      timer = window.setTimeout(() => {
        observer.disconnect();
        fetch(`/api/riffs/${riffId}/read`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pieceId: piece.id }),
        }).catch(() => {
          // Not worth interrupting the reader; the read page can mark it later
        });
      }, READ_DWELL_MS);
    });
    observer.observe(end);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [riffId, piece.id, isOwnPiece]);

  return (
    <article
      id={`piece-${piece.id}`}
      data-piece-id={piece.id}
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

      <PieceReader
        piece={{ id: piece.id, currentContent: piece.content }}
        riffId={riffId}
        clubId={issue.clubId}
        currentUser={currentUser}
        initialComments={piece.comments}
        quoteContext={
          currentUser.id === piece.author.id
            ? {
                pieceId: piece.id,
                pieceTitle: piece.title,
                authorName: piece.author.name,
                authorAvatarUrl: piece.author.avatarUrl,
                authorId: piece.author.id,
                coverImage: piece.coverImage,
                clubName: issue.clubName,
                volumeNumber: issue.volumeNumber,
                isPublic: Boolean(piece.isPublic),
                isAuthor: true,
              }
            : undefined
        }
        isRiffMode={isRiffMode}
        // integration: antenna (a different way to present the pieces)
        excludeExtensions={[ANTENNA_NODE]}
        endRef={endRef}
        className="mag-reader"
        columnClassName="mag-body"
        footer={
          <footer className="mag-article-end">
            <span className="mag-endmark" aria-hidden="true" />
            <button
              type="button"
              className="mag-link"
              onClick={() => onRiffMode(!isRiffMode)}
            >
              {isRiffMode ? "Hide comments" : "Comment on this piece"}
            </button>
            {next && (
              <a className="mag-next" href={`#piece-${next.id}`}>
                <span className="mag-kicker">Next</span>
                <span className="mag-next-title">
                  {next.title || "Untitled"}
                </span>
                <span className="mag-next-author">{next.author.name}</span>
              </a>
            )}
          </footer>
        }
      />
    </article>
  );
}

/**
 * A revealed riff as a magazine. Computers get the book (tall facing pages
 * that turn); phones and tablets get the scrolling issue.
 */
export default function MagazineIssue(props: {
  issue: MagazineIssueData;
  currentUser: CommentAuthor;
}) {
  const asBook = useMediaQuery(PAGE_TURNING);
  return asBook ? <MagazineBook {...props} /> : <ScrollingIssue {...props} />;
}

function ScrollingIssue({
  issue,
  currentUser,
}: {
  issue: MagazineIssueData;
  currentUser: CommentAuthor;
}) {
  const { pieces } = issue;
  const rootRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLElement>(null);
  const [scrolledPastCover, setScrolledPastCover] = useState(false);

  const pastCover = scrolledPastCover;

  // One switch for the whole issue: reading, or reading with comments
  const [isRiffMode, setIsRiffMode] = useState(false);
  // Riff mode narrows photos to make room for the comment margin, which moves
  // everything below. Keep what the reader was looking at where it was.
  const scrollAnchor = useRef<{ el: Element; top: number } | null>(null);
  const changeRiffMode = useCallback((on: boolean) => {
    const blocks =
      rootRef.current?.querySelectorAll(
        ".mag-opener, .mag-body .ProseMirror > *, .mag-article-end"
      ) ?? [];
    for (const el of blocks) {
      const rect = el.getBoundingClientRect();
      if (rect.bottom > BAR_HEIGHT) {
        scrollAnchor.current = { el, top: rect.top };
        break;
      }
    }
    setIsRiffMode(on);
  }, []);
  useLayoutEffect(() => {
    const anchor = scrollAnchor.current;
    scrollAnchor.current = null;
    if (!anchor || !anchor.el.isConnected) return;
    window.scrollBy({
      top: anchor.el.getBoundingClientRect().top - anchor.top,
      behavior: "instant",
    });
  }, [isRiffMode]);

  // The bar sits clear over the cover and turns solid once it's scrolled away
  useEffect(() => {
    const cover = coverRef.current;
    if (!cover) return;
    const observer = new IntersectionObserver(
      ([entry]) => setScrolledPastCover(!entry.isIntersecting),
      { rootMargin: `-${BAR_HEIGHT}px 0px 0px 0px` }
    );
    observer.observe(cover);
    return () => observer.disconnect();
  }, []);

  // The cover is type on a block of color, a different one each volume.
  // Piece covers are kept for the pieces: each opens its own article.
  const coverAccent = accentStyle(issue.volumeNumber ?? 0);

  const masthead = issue.clubName ?? "Riff";
  // The masthead is sized so its longest word fits the cover's width
  const mastheadChars = Math.max(
    6,
    ...masthead.split(/\s+/).map((word) => word.length)
  );
  // That's a guess from letter counts; then the real thing is measured and
  // made smaller until no word runs past the cover's edge
  const mastheadRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = mastheadRef.current;
    if (!el) return;
    const fit = () => fitToWidth(el);
    fit();
    document.fonts?.ready.then(fit).catch(() => {});
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [masthead]);
  const volume = issue.volumeNumber
    ? `Volume ${twoDigits(issue.volumeNumber)}`
    : null;
  const headline = issue.riffTitle || issue.title;
  const coverLines = pieces.slice(0, MAX_COVER_LINES);
  const moreCount = pieces.length - coverLines.length;

  return (
    <div
      ref={rootRef}
      className={isRiffMode ? "magazine mag-riffing" : "magazine"}
    >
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
        <span className="mag-bar-actions">
          <a href="#contents" className="mag-bar-link">
            Contents
          </a>
          {pieces.length > 0 && (
            <ReadToggle isRiffMode={isRiffMode} onToggle={changeRiffMode} />
          )}
        </span>
      </nav>

      <div className="mag-strip">
        <header ref={coverRef} className="mag-cover" style={coverAccent}>
          <div className="mag-cover-inner">
            <p className="mag-cover-meta">
              {[volume, issue.issueDate].filter(Boolean).join(" · ")}
            </p>
            <h1
              ref={mastheadRef}
              className="mag-masthead"
              style={{ "--mag-masthead-chars": mastheadChars } as CSSProperties}
            >
              {masthead}
            </h1>
            <div className="mag-cover-foot">
              <div className="mag-cover-headline">
                <p className="mag-cover-title">{headline}</p>
                {issue.prompt && (
                  <p className="mag-cover-deck">{issue.prompt}</p>
                )}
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
            issue={issue}
            currentUser={currentUser}
            isRiffMode={isRiffMode}
            onRiffMode={changeRiffMode}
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
    </div>
  );
}
