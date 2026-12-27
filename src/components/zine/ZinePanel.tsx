"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import TextInput from "@/components/TextInput";
import { KINDS, type PieceKind } from "@/components/magazine/book/classify";
import { ACCENTS, type PrintedPiece } from "@/components/magazine/book/parts";
import type { ZineFacts } from "./ZinePages";
import { BLURRY_BELOW } from "./sheet";
import type {
  CoverChoice,
  Opener,
  PhotoChoice,
  PhotoPlace,
  PieceChoice,
  Selection,
  TextSize,
  Zine,
} from "./types";

const ACCENT_NAMES = ["Green", "Blue", "Yellow", "Orange"];

const PLACES: { value: PhotoPlace; label: string }[] = [
  { value: "auto", label: "Automatic" },
  { value: "text", label: "In the text" },
  { value: "wide", label: "Across the page" },
  { value: "page", label: "Full page" },
  { value: "group", label: "Shared page" },
  { value: "hide", label: "Leave out" },
];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="zn-field">
      <legend>{label}</legend>
      {children}
    </fieldset>
  );
}

function Options<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <Field label={label}>
      <div className="zn-options">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </Field>
  );
}

function Swatches({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <Field label="Color">
      <div className="zn-swatches">
        {ACCENTS.map((color, n) => (
          <button
            key={color}
            type="button"
            aria-label={ACCENT_NAMES[n]}
            aria-pressed={n === value % ACCENTS.length}
            style={{ background: color }}
            onClick={() => onChange(n)}
          />
        ))}
      </div>
    </Field>
  );
}

function Text({
  label,
  value,
  onChange,
  multiline,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  maxLength: number;
}) {
  const id = useId();
  return (
    <div className="zn-field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <TextInput
          id={id}
          multiline
          rows={6}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <TextInput
          id={id}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}

/** Click the photo where it should stay in view when it's cropped. */
function Focus({
  src,
  value,
  onChange,
}: {
  src: string;
  value: [number, number];
  onChange: (value: [number, number]) => void;
}) {
  return (
    <Field label="Keep in view">
      <button
        type="button"
        className="zn-focus"
        aria-label="Choose the part of the photo to keep in view. Arrow keys move it."
        onClick={(event) => {
          // (a press of Enter has no place on the photo)
          if (event.detail === 0) return;
          const box = event.currentTarget.getBoundingClientRect();
          const percent = (at: number, from: number, size: number) =>
            Math.round(Math.min(100, Math.max(0, ((at - from) / size) * 100)));
          onChange([
            percent(event.clientX, box.left, box.width),
            percent(event.clientY, box.top, box.height),
          ]);
        }}
        onKeyDown={(event) => {
          const step = {
            ArrowLeft: [-10, 0],
            ArrowRight: [10, 0],
            ArrowUp: [0, -10],
            ArrowDown: [0, 10],
          }[event.key];
          if (!step) return;
          event.preventDefault();
          const keep = (n: number) => Math.min(100, Math.max(0, n));
          onChange([keep(value[0] + step[0]), keep(value[1] + step[1])]);
        }}
      >
        <Image src={src} alt="" width={312} height={312} unoptimized />
        <i style={{ left: `${value[0]}%`, top: `${value[1]}%` }} />
      </button>
      <p className="zn-help">Click the part of the photo that matters most.</p>
    </Field>
  );
}

function Thumbs({
  photos,
  isPicked,
  isHidden,
  onPick,
}: {
  photos: string[];
  isPicked: (src: string) => boolean;
  isHidden?: (src: string) => boolean;
  onPick: (src: string) => void;
}) {
  return (
    <div className="zn-thumbs">
      {photos.map((src, n) => (
        <button
          key={src}
          type="button"
          aria-label={`Photo ${n + 1}`}
          aria-pressed={isPicked(src)}
          data-hidden={isHidden?.(src) ?? false}
          onClick={() => onPick(src)}
        >
          <Image
            src={src}
            alt=""
            fill
            unoptimized
            style={{ objectFit: "cover" }}
          />
        </button>
      ))}
    </div>
  );
}

function SoftNote({ ppi }: { ppi: number | undefined }) {
  if (!ppi) return null;
  return (
    <p className="zn-warn">
      {ppi < BLURRY_BELOW
        ? `This photo is small and will look blurry at this size (${ppi} pixels per inch). Print it smaller.`
        : `This photo may print a little soft at this size (${ppi} pixels per inch; printers like 300).`}
    </p>
  );
}

export default function ZinePanel({
  zine,
  pieces,
  facts,
  coverPhoto,
  coverError,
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
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onChange: (change: (zine: Zine) => Zine) => void;
  onOwnPhoto: (file: File) => void;
  onPickPieces: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const setCover = (change: Partial<CoverChoice>) =>
    onChange((z) => ({ ...z, cover: { ...z.cover, ...change } }));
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
  const move = (index: number, by: number) =>
    onChange((z) => {
      const pieceIds = [...z.pieceIds];
      const [id] = pieceIds.splice(index, 1);
      pieceIds.splice(index + by, 0, id);
      return { ...z, pieceIds };
    });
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
    const { cover } = zine;
    const photos = [
      ...new Set(
        pieces.flatMap((piece) => [
          ...(piece.coverImage ? [piece.coverImage] : []),
          ...(facts?.photos[piece.id] ?? []),
        ])
      ),
    ];
    return (
      <aside className="zn-panel" aria-label="Cover">
        {back({ kind: "zine" }, "Whole zine")}
        <h2 className="zn-heading">Cover</h2>
        <Options
          label="Style"
          value={coverPhoto ? cover.style : "color"}
          options={[
            { value: "color", label: "Color" },
            { value: "photo", label: "Full photo" },
            { value: "framed", label: "Framed photo" },
          ]}
          onChange={(style) =>
            setCover({
              style,
              // A photo style needs a photo: start with the first one
              photo:
                style === "color"
                  ? cover.photo
                  : (cover.photo ?? photos[0] ?? null),
            })
          }
        />
        <Field label="Photo">
          <Thumbs
            photos={photos}
            isPicked={(src) => cover.style !== "color" && cover.photo === src}
            onPick={(src) =>
              setCover({
                photo: src,
                focus: [50, 50],
                style: cover.style === "color" ? "photo" : cover.style,
              })
            }
          />
          <div className="zn-options">
            <button
              type="button"
              aria-pressed={cover.style !== "color" && cover.photo === "own"}
              onClick={() => fileInput.current?.click()}
            >
              Use a photo from this computer
            </button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            hidden
            aria-label="Cover photo"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onOwnPhoto(file);
            }}
          />
          {coverError && <p className="zn-warn">{coverError}</p>}
        </Field>
        {cover.style !== "color" && coverPhoto && (
          <>
            <SoftNote ppi={ppiOf(coverPhoto, null)} />
            <Focus
              src={coverPhoto}
              value={cover.focus}
              onChange={(focus) => setCover({ focus })}
            />
          </>
        )}
        {cover.style === "photo" && coverPhoto && (
          <Options
            label="Words"
            value={cover.whiteText ? "white" : "black"}
            options={[
              { value: "white", label: "White" },
              { value: "black", label: "Black" },
            ]}
            onChange={(ink) => setCover({ whiteText: ink === "white" })}
          />
        )}
        <Swatches
          value={cover.accent}
          onChange={(accent) => setCover({ accent })}
        />
        <Text
          label="Name"
          maxLength={60}
          value={cover.name}
          onChange={(name) => setCover({ name })}
        />
        <Text
          label="Title"
          maxLength={120}
          value={cover.title}
          onChange={(title) => setCover({ title })}
        />
        <Text
          label="Top line"
          maxLength={80}
          value={cover.kicker}
          onChange={(kicker) => setCover({ kicker })}
        />
        <Options
          label="Writers"
          value={cover.writers ? "show" : "hide"}
          options={[
            { value: "show", label: "Show" },
            { value: "hide", label: "Hide" },
          ]}
          onChange={(shown) => setCover({ writers: shown === "show" })}
        />
      </aside>
    );
  }

  if (selection.kind === "note" || selection.kind === "back") {
    const note = selection.kind === "note";
    return (
      <aside
        className="zn-panel"
        aria-label={note ? "Opening note" : "Back cover"}
      >
        {back({ kind: "zine" }, "Whole zine")}
        <h2 className="zn-heading">{note ? "Opening note" : "Back cover"}</h2>
        <Text
          label={note ? "Note" : "Words"}
          multiline
          maxLength={note ? 1200 : 600}
          value={note ? zine.note : zine.back}
          onChange={(words) =>
            onChange((z) =>
              note ? { ...z, note: words } : { ...z, back: words }
            )
          }
        />
        <p className="zn-help">
          {note
            ? "It has a page of its own near the front. Leave it empty to skip that page."
            : "The lower right corner stays empty: MagCloud puts a label there."}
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
        {back({ kind: "zine" }, "Whole zine")}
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
        It’s laid out and ready. Click any page or photo to change it.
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
                    onClick={() => move(n, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="zn-move"
                    aria-label={`Move ${p.title || "Untitled"} down`}
                    disabled={n === pieces.length - 1}
                    onClick={() => move(n, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="zn-move"
                    aria-label={`Remove ${p.title || "Untitled"}`}
                    disabled={pieces.length === 1}
                    onClick={() => setRemoving(p.id)}
                  >
                    ×
                  </button>
                </>
              )}
            </li>
          ))}
        </ol>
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
