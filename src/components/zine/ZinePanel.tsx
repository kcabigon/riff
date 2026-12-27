"use client";

import { useState } from "react";
import { KINDS, type PieceKind } from "@/components/magazine/book/classify";
import type { PrintedPiece } from "@/components/magazine/book/parts";
import CoverPanel from "./CoverPanel";
import { BLURRY_BELOW } from "./sheet";
import type { ZineFacts } from "./ZinePages";
import { MIN_PIECES } from "./types";
import {
  Field,
  Focus,
  Options,
  SoftNote,
  Swatches,
  Text,
  Thumbs,
} from "./controls";
import type {
  Opener,
  PhotoChoice,
  PhotoPlace,
  PieceChoice,
  Selection,
  TextSize,
  Zine,
} from "./types";

const PLACES: { value: PhotoPlace; label: string }[] = [
  { value: "auto", label: "Automatic" },
  { value: "text", label: "In the text" },
  { value: "wide", label: "Across the page" },
  { value: "page", label: "Full page" },
  { value: "group", label: "Shared page" },
  { value: "hide", label: "Leave out" },
];

export default function ZinePanel({
  zine,
  pieces,
  facts,
  coverPhoto,
  coverError,
  banner,
  selection,
  onSelect,
  onChange,
  onOwnPhoto,
  onPickPieces,
}: {
  zine: Zine;
  pieces: PrintedPiece[];
  facts: ZineFacts | null;
  coverPhoto: string | null;
  coverError: string | null;
  banner: string | null;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onChange: (change: (zine: Zine) => Zine) => void;
  onOwnPhoto: (file: File) => void;
  onPickPieces: () => void;
}) {
  const [removing, setRemoving] = useState<string | null>(null);

  const setPiece = (id: string, change: Partial<PieceChoice>) =>
    onChange((z) => ({
      ...z,
      pieces: { ...z.pieces, [id]: { ...z.pieces[id], ...change } },
    }));
  const setPhoto = (id: string, src: string, change: Partial<PhotoChoice>) =>
    onChange((z) => {
      const photos = z.pieces[id]?.photos ?? {};
      return {
        ...z,
        pieces: {
          ...z.pieces,
          [id]: {
            ...z.pieces[id],
            photos: { ...photos, [src]: { ...photos[src], ...change } },
          },
        },
      };
    });
  // (by id: one that can't be printed any more is in the zine, but not listed)
  const swap = (id: string, other: string) =>
    onChange((z) => ({
      ...z,
      pieceIds: z.pieceIds.map((p) =>
        p === id ? other : p === other ? id : p
      ),
    }));
  const ppiOf = (src: string, pieceId: string | null) =>
    facts?.soft.find((s) => s.src === src && s.pieceId === pieceId)?.ppi;

  const back = (to: Selection, label: string) => (
    <div>
      <button type="button" className="zn-button" onClick={() => onSelect(to)}>
        ← {label}
      </button>
    </div>
  );

  if (selection.kind === "cover") {
    return (
      <CoverPanel
        cover={zine.cover}
        pieces={pieces}
        facts={facts}
        coverPhoto={coverPhoto}
        coverError={coverError}
        banner={banner}
        clicked={selection}
        onChange={(edit) => onChange((z) => ({ ...z, cover: edit(z.cover) }))}
        onOwnPhoto={onOwnPhoto}
      />
    );
  }

  if (selection.kind === "note") {
    return (
      <aside className="zn-panel" aria-label="Opening note">
        <h2 className="zn-heading">Opening note</h2>
        <Text
          label="Note"
          multiline
          maxLength={1200}
          value={zine.note}
          onChange={(note) => onChange((z) => ({ ...z, note }))}
        />
        {facts?.noteCut && (
          <p className="zn-warn">
            This is too long for its page, so the end won’t print. Make it
            shorter.
          </p>
        )}
        <p className="zn-help">
          It has a page of its own near the front. Leave it empty to skip that
          page.
        </p>
      </aside>
    );
  }

  if (selection.kind === "back") {
    return (
      <aside className="zn-panel" aria-label="Back cover">
        <h2 className="zn-heading">Back cover</h2>
        <Options
          label="Background"
          value={zine.back}
          options={[
            { value: "dark-noise", label: "Black noise" },
            { value: "noise", label: "White noise" },
            { value: "white", label: "White" },
          ]}
          onChange={(paper) => onChange((z) => ({ ...z, back: paper }))}
        />
        <p className="zn-help">
          MagCloud prints a small label in the lower right corner.
        </p>
      </aside>
    );
  }

  const piece =
    selection.kind === "zine"
      ? undefined
      : pieces.find((p) => p.id === selection.pieceId);

  if (piece && selection.kind === "photo") {
    const { src } = selection;
    const choices = zine.pieces[piece.id]?.photos ?? {};
    const choice = choices[src] ?? {};
    const place = choice.place ?? "auto";
    const others = (facts?.photos[piece.id] ?? []).filter((s) => s !== src);
    const shared = (s: string) => choices[s]?.place === "group";
    return (
      <aside className="zn-panel" aria-label="Photo">
        {back({ kind: "piece", pieceId: piece.id }, piece.title || "Untitled")}
        <h2 className="zn-heading">Photo</h2>
        <SoftNote ppi={ppiOf(src, piece.id)} />
        <Options
          label="Where it goes"
          value={place}
          options={PLACES.filter((p) => p.value !== "group" || others.length)}
          onChange={(value) => setPhoto(piece.id, src, { place: value })}
        />
        {place === "group" && (
          <Field label="Shares the page with">
            <Thumbs
              photos={others}
              isPicked={shared}
              onPick={(s) =>
                setPhoto(piece.id, s, { place: shared(s) ? "auto" : "group" })
              }
            />
            <p className="zn-help">
              Two to four photos fill one page. More start another.
            </p>
          </Field>
        )}
        {place === "page" && (
          <Options
            label="Fit"
            value={
              choice.whole === undefined
                ? "auto"
                : choice.whole
                  ? "whole"
                  : "fill"
            }
            options={[
              { value: "auto", label: "Automatic" },
              { value: "fill", label: "Fill the page" },
              { value: "whole", label: "Show it all" },
            ]}
            onChange={(fit) =>
              setPhoto(piece.id, src, {
                whole: fit === "auto" ? undefined : fit === "whole",
              })
            }
          />
        )}
        {place !== "hide" && (
          <Focus
            src={src}
            value={choice.focus ?? [50, 50]}
            onChange={(focus) => setPhoto(piece.id, src, { focus })}
          />
        )}
      </aside>
    );
  }

  if (piece) {
    const choice = zine.pieces[piece.id] ?? {};
    const index = pieces.indexOf(piece);
    const opener = facts?.openers[piece.id] ?? "color";
    const photos = facts?.photos[piece.id] ?? [];
    const guess = facts?.kinds[piece.id] ?? "prose";
    return (
      <aside className="zn-panel" aria-label="Piece">
        <h2 className="zn-heading">{piece.title || "Untitled"}</h2>
        <Options<Opener>
          label="Opens with"
          value={opener}
          options={[
            ...(piece.coverImage
              ? [
                  { value: "banner" as const, label: "Photo and title" },
                  { value: "photo" as const, label: "Full-page photo" },
                ]
              : []),
            { value: "color", label: "Title on color" },
            { value: "none", label: "Straight into the text" },
          ]}
          onChange={(value) => setPiece(piece.id, { opener: value })}
        />
        {(opener === "photo" || opener === "banner") && piece.coverImage && (
          <>
            <SoftNote ppi={ppiOf(piece.coverImage, piece.id)} />
            <Focus
              src={piece.coverImage}
              value={choice.photos?.[piece.coverImage]?.focus ?? [50, 50]}
              onChange={(focus) =>
                setPhoto(piece.id, piece.coverImage ?? "", { focus })
              }
            />
          </>
        )}
        {photos.length > 0 && (
          <Field label="Photos in this piece">
            <Thumbs
              photos={photos}
              isPicked={() => false}
              isHidden={(src) => choice.photos?.[src]?.place === "hide"}
              onPick={(src) =>
                onSelect({ kind: "photo", pieceId: piece.id, src })
              }
            />
            <p className="zn-help">
              Pick one here or on its page to change where it goes.
            </p>
          </Field>
        )}
        <Swatches
          value={choice.accent ?? index}
          onChange={(accent) => setPiece(piece.id, { accent })}
        />
        <Options<PieceKind>
          label="Set as"
          value={choice.kind ?? guess}
          options={[
            { value: "prose", label: KINDS.prose.label },
            { value: "verse", label: KINDS.verse.label },
            { value: "short-lines", label: KINDS["short-lines"].label },
          ]}
          onChange={(kind) =>
            // Going back to the page-maker's own reading keeps its fine
            // adjustments
            setPiece(piece.id, { kind: kind === guess ? undefined : kind })
          }
        />
        <p className="zn-help">
          {KINDS[choice.kind ?? guess].describe}. The words print as written.
        </p>
      </aside>
    );
  }

  return (
    <aside className="zn-panel" aria-label="Zine">
      <h2 className="zn-heading">Your zine</h2>
      <p className="zn-help">
        It’s laid out and ready. Flip through it, and click any page or photo to
        change it.
      </p>
      <Field label="Covers and note">
        <div className="zn-options">
          <button type="button" onClick={() => onSelect({ kind: "cover" })}>
            Cover
          </button>
          <button type="button" onClick={() => onSelect({ kind: "note" })}>
            Opening note
          </button>
          <button type="button" onClick={() => onSelect({ kind: "back" })}>
            Back cover
          </button>
        </div>
      </Field>
      <Field label={`Pieces (${pieces.length})`}>
        <ol className="zn-order">
          {pieces.map((p, n) => (
            <li key={p.id}>
              <button
                type="button"
                className="zn-order-name"
                onClick={() => onSelect({ kind: "piece", pieceId: p.id })}
              >
                <strong>{p.title || "Untitled"}</strong>
                <span>{p.author.name}</span>
              </button>
              {removing === p.id ? (
                <button
                  type="button"
                  className="zn-button"
                  onBlur={() => setRemoving(null)}
                  onClick={() => {
                    setRemoving(null);
                    onChange((z) => ({
                      ...z,
                      pieceIds: z.pieceIds.filter((id) => id !== p.id),
                    }));
                  }}
                  autoFocus
                >
                  Remove?
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="zn-move"
                    aria-label={`Move ${p.title || "Untitled"} up`}
                    disabled={n === 0}
                    onClick={() => swap(p.id, pieces[n - 1].id)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="zn-move"
                    aria-label={`Move ${p.title || "Untitled"} down`}
                    disabled={n === pieces.length - 1}
                    onClick={() => swap(p.id, pieces[n + 1].id)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="zn-move"
                    aria-label={`Remove ${p.title || "Untitled"}`}
                    disabled={pieces.length <= MIN_PIECES}
                    onClick={() => setRemoving(p.id)}
                  >
                    ×
                  </button>
                </>
              )}
            </li>
          ))}
        </ol>
        {pieces.length <= MIN_PIECES && (
          <p className="zn-help">
            A zine needs at least {MIN_PIECES} pieces. Swap one, or add another
            before you remove one.
          </p>
        )}
        <div>
          <button type="button" className="zn-button" onClick={onPickPieces}>
            Swap or add pieces
          </button>
        </div>
      </Field>
      <Options<TextSize>
        label="Text size"
        value={zine.textSize}
        options={[
          { value: "small", label: "Small" },
          { value: "standard", label: "Standard" },
          { value: "large", label: "Large" },
        ]}
        onChange={(textSize) => onChange((z) => ({ ...z, textSize }))}
      />
      {!!facts?.soft.length && (
        <Field label="Photos that may print soft">
          <ul className="zn-order">
            {facts.soft.map((soft) => (
              <li key={`${soft.pieceId}:${soft.src}`}>
                <button
                  type="button"
                  className="zn-order-name"
                  onClick={() => {
                    const { pieceId, src } = soft;
                    if (!pieceId) return onSelect({ kind: "cover" });
                    onSelect(
                      facts.photos[pieceId]?.includes(src)
                        ? { kind: "photo", pieceId, src }
                        : { kind: "piece", pieceId }
                    );
                  }}
                >
                  <strong>Page {soft.page}</strong>
                  <span>
                    {soft.ppi} pixels per inch
                    {soft.ppi < BLURRY_BELOW ? ", will look blurry" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Field>
      )}
    </aside>
  );
}
