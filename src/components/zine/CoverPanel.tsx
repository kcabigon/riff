"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PrintedPiece } from "@/components/magazine/book/parts";
import ZineCover, { fitCover, useFontsLoaded, writerNames } from "./ZineCover";
import type { ZineFacts } from "./ZinePages";
import {
  Colors,
  Field,
  Focus,
  Options,
  SoftNote,
  Text,
  Thumbs,
} from "./controls";
import {
  COVER_COLORS,
  INK_COLORS,
  MATCH_NAME,
  MIN_GRID,
  TEMPLATES,
  allPhotos,
  anotherBackground,
  backgroundOf,
  contrast,
  edgeColorOf,
  edgeOf,
  gridPhotos,
  isRiffs,
  inkOf,
  inkOnLight,
  lightOf,
  maxPhotos,
  nameColorOf,
  noisesFor,
  takesAutoName,
  takesEdge,
  takesNameColor,
  takesFonts,
  takesShuffle,
  takesOnePhoto,
  takesPhotos,
  wordsOn,
} from "./covers";
import { SHEET } from "./sheet";
import { shuffled } from "./chance";
import { COVER_FONTS, fontVariables } from "./fonts";
import { useNameArea } from "./photoInk";
import type {
  CoverChoice,
  CoverStyle,
  CoverTab,
  CoverWords,
  Selection,
} from "./types";

const TABS: { value: CoverTab; label: string }[] = [
  { value: "design", label: "Design" },
  { value: "photos", label: "Photo" },
  { value: "colors", label: "Colors" },
  { value: "words", label: "Words" },
];
// Under this, type is hard to read on what's behind it (WCAG, for large type)
const READABLE = 3;

// Width of a template's preview; three fit side by side in the panel
const PREVIEW_WIDTH = 94;

/** A template with this zine's own photos and words, in miniature. */
function Preview({
  label,
  picked,
  onPick,
  ...cover
}: {
  label: string;
  picked: boolean;
  onPick: () => void;
} & Parameters<typeof ZineCover>[0]) {
  const ref = useRef<HTMLSpanElement>(null);
  // (draws again, and so fits again, when a font comes in)
  useFontsLoaded();
  useLayoutEffect(() => {
    if (ref.current) fitCover(ref.current);
  });
  const scale = PREVIEW_WIDTH / SHEET.width;
  return (
    <button
      type="button"
      className="zn-template"
      aria-pressed={picked}
      onClick={onPick}
    >
      <span
        ref={ref}
        className="zn-template-page"
        style={{ height: SHEET.height * scale }}
        aria-hidden="true"
      >
        <span
          style={{
            width: SHEET.width,
            height: SHEET.height,
            transform: `scale(${scale})`,
          }}
        >
          <ZineCover {...cover} />
        </span>
      </span>
      {label}
    </button>
  );
}

/** Everything about the front cover. */
export default function CoverPanel({
  cover,
  pieces,
  facts,
  coverPhoto,
  coverError,
  banner,
  clicked,
  onChange,
  onOwnPhoto,
}: {
  cover: CoverChoice;
  pieces: PrintedPiece[];
  facts: ZineFacts | null;
  coverPhoto: string | null;
  coverError: string | null;
  banner: string | null;
  // The cover, with what was last clicked on it
  clicked: Extract<Selection, { kind: "cover" }>;
  onChange: (edit: (cover: CoverChoice) => CoverChoice) => void;
  onOwnPhoto: (file: File) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  // The photo of a grid whose crop is being changed
  const [adjusting, setAdjusting] = useState<string | null>(null);

  const [tab, setTab] = useState<CoverTab>(clicked.tab ?? "design");
  const fields = useRef<Partial<Record<CoverWords, HTMLElement | null>>>({});
  useEffect(() => {
    if (!clicked.tab) return;
    setTab(clicked.tab);
    if (clicked.src) setAdjusting(clicked.src);
  }, [clicked]);
  // (once the words' own controls are up)
  useEffect(() => {
    if (tab === "words" && clicked.words)
      fields.current[clicked.words]?.focus();
  }, [tab, clicked]);

  const set = (change: Partial<CoverChoice>) =>
    onChange((c) => ({ ...c, ...change }));
  const setFocus = (key: string, focus: [number, number]) =>
    onChange((c) => ({ ...c, focus: { ...c.focus, [key]: focus } }));

  const { style } = cover;
  const inPieces = facts?.photos ?? {};
  const fromPieces = allPhotos(pieces, inPieces);
  const photos = [...new Set([...fromPieces, ...(banner ? [banner] : [])])];
  const photosFor = (template: CoverStyle) =>
    takesPhotos(template)
      ? gridPhotos(cover, template, pieces, inPieces, banner)
      : [];
  const grid = photosFor(style);
  const most = maxPhotos(style);
  const onePhoto = takesOnePhoto(style);
  // What a one-photo template shows before a photo is picked for it
  const firstPhoto = coverPhoto ?? photos[0] ?? null;
  const ppiOf = (src: string) =>
    facts?.soft.find((s) => s.src === src && s.pieceId === null)?.ppi;

  // (one photo can also come from this computer)
  const canUse = (value: CoverStyle) =>
    value === "banner"
      ? !!banner
      : !takesPhotos(value) || photos.length >= MIN_GRID;
  const hasPhotos = onePhoto || takesPhotos(style);
  const pickStyle = (value: CoverStyle) => {
    set({
      style: value,
      photo: takesOnePhoto(value) && !coverPhoto ? firstPhoto : cover.photo,
    });
    // It can't be drawn without one, so that's next
    if (takesOnePhoto(value) && !firstPhoto) setTab("photos");
  };
  const setInk = (color: string | undefined) =>
    onChange((c) => ({ ...c, inks: { ...c.inks, [c.style]: color } }));
  const edge = edgeOf(cover, style);
  const edgeColor = edgeColorOf(cover);
  const words = wordsOn(cover, style);
  const shownTab = tab === "photos" && !hasPhotos ? "design" : tab;

  // ── Whether the name can be read ───────────────────────────────────────
  const poster = style === "poster" ? coverPhoto : null;
  const nameArea = useNameArea(poster, cover.focus[cover.photo ?? ""]);
  const nameColor = cover.inks?.poster ?? inkOnLight(nameArea?.average ?? 1);
  const lost =
    !!nameArea &&
    [nameArea.darkest, nameArea.lightest].some(
      (light) => contrast(light, lightOf(nameColor)) < READABLE
    );
  const background = backgroundOf(cover, style);
  const togglePhoto = (src: string) => {
    const next = grid.includes(src)
      ? grid.filter((s) => s !== src)
      : [...grid, src];
    if (next.length >= MIN_GRID && next.length <= most) set({ photos: next });
  };
  // The whole cover, or only the photos or colors from their own tabs
  const shuffle = (what: CoverTab) =>
    onChange((c) => {
      const next = { ...c };
      if (what === "design") next.seed = (c.seed ?? 0) + 1;
      if (what !== "colors") {
        // Photos someone picked stay, and change places. With only a few, a
        // shuffle can land where it was, so it goes again.
        const shown = (choice: CoverChoice) =>
          gridPhotos(choice, c.style, pieces, inPieces, banner).join();
        for (let tries = 0; tries < 20; tries++) {
          next.photos = c.photos && shuffled(c.photos, Math.random);
          next.photoSeed = (next.photoSeed ?? 0) + 1;
          if (shown(next) !== shown(c)) break;
        }
      }
      if (what !== "photos") {
        next.colorSeed = (c.colorSeed ?? 0) + 1;
        next.backgrounds = {
          ...c.backgrounds,
          [c.style]: anotherBackground(c, c.style, Math.random),
        };
      }
      return next;
    });
  const faint =
    style === "two-ink" &&
    !!background &&
    contrast(lightOf(background), lightOf(inkOf(cover))) < READABLE;
  const adjusted = adjusting && grid.includes(adjusting) ? adjusting : null;

  return (
    <aside className="zn-panel" aria-label="Cover">
      <h2 className="zn-heading">Cover</h2>

      <div className="zn-tabs" role="tablist" aria-label="Cover controls">
        {TABS.filter(({ value }) => value !== "photos" || hasPhotos).map(
          ({ value, label }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={value === shownTab}
              onClick={() => setTab(value)}
            >
              {value === "photos" && !onePhoto ? "Photos" : label}
            </button>
          )
        )}
      </div>
      {lost && shownTab !== "words" && (
        <p className="zn-warn">
          The name may be hard to read on this photo. Try another name color,
          move the photo, or use the Shaded design.
        </p>
      )}

      {takesShuffle(style) && shownTab !== "words" && (
        <div>
          <button
            type="button"
            className="zn-button"
            onClick={() => shuffle(shownTab)}
          >
            {shownTab === "design"
              ? "Shuffle everything"
              : `Shuffle the ${shownTab}`}
          </button>
        </div>
      )}

      {shownTab === "design" && (
        <>
          {TEMPLATES.filter(({ styles }) =>
            styles.some(({ value }) => canUse(value))
          ).map(({ label, styles }) => (
            <Field key={label} label={label}>
              <div className="zn-templates">
                {styles
                  .filter(({ value }) => canUse(value))
                  .map(({ value, label: name }) => (
                    <Preview
                      key={value}
                      label={name}
                      picked={value === style}
                      onPick={() => pickStyle(value)}
                      cover={
                        takesOnePhoto(value) && !coverPhoto
                          ? { ...cover, photo: firstPhoto }
                          : cover
                      }
                      style={value}
                      photo={firstPhoto}
                      photos={photosFor(value)}
                      banner={banner}
                      pieces={pieces}
                      names={writerNames(pieces)}
                      bannerSize={facts?.bannerSize ?? null}
                    />
                  ))}
              </div>
            </Field>
          ))}
          <p className="zn-help">
            Click a photo or any words on the cover to change them.
          </p>
        </>
      )}

      {shownTab === "photos" && onePhoto && (
        <>
          <Field label="Photo">
            <Thumbs
              photos={photos}
              isPicked={(src) => cover.photo === src}
              onPick={(src) => set({ photo: src })}
            />
            <div className="zn-options">
              <button
                type="button"
                aria-pressed={cover.photo === "own"}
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
          {coverPhoto && (
            <>
              <SoftNote ppi={ppiOf(coverPhoto)} />
              <Focus
                src={coverPhoto}
                value={cover.focus[cover.photo ?? ""] ?? [50, 50]}
                onChange={(focus) => setFocus(cover.photo ?? "", focus)}
              />
            </>
          )}
        </>
      )}
      {shownTab === "photos" && !onePhoto && (
        <>
          <Field label="Photos">
            <Thumbs
              photos={photos}
              isPicked={(src) => grid.includes(src)}
              onPick={togglePhoto}
            />
            <p className="zn-help">
              Pick {MIN_GRID} to {most}. They go on the cover in the order you
              pick them.
            </p>
            {cover.photos && (
              <div>
                <button
                  type="button"
                  className="zn-button"
                  onClick={() => set({ photos: null })}
                >
                  Pick for me
                </button>
              </div>
            )}
          </Field>
          {adjusted ? (
            <>
              <SoftNote ppi={ppiOf(adjusted)} />
              <Focus
                src={adjusted}
                value={cover.focus[adjusted] ?? [50, 50]}
                onChange={(focus) => setFocus(adjusted, focus)}
              />
            </>
          ) : (
            <p className="zn-help">
              To move a photo in its frame, click it on the cover.
            </p>
          )}
        </>
      )}

      {shownTab === "colors" && (
        <>
          {takesNameColor(style) && (
            <Colors
              label="Name"
              colors={COVER_COLORS}
              value={nameColorOf(cover, style)}
              onChange={setInk}
              onNone={
                takesAutoName(style) ? () => setInk(undefined) : undefined
              }
              noneLabel="Black or white"
            />
          )}
          {background && (
            <Colors
              label={style === "two-ink" ? "Light ink" : "Background"}
              colors={COVER_COLORS}
              noises={noisesFor(style)}
              value={background}
              onChange={(value) =>
                onChange((c) => ({
                  ...c,
                  backgrounds: { ...c.backgrounds, [c.style]: value },
                }))
              }
            />
          )}
          {style === "two-ink" && (
            <Colors
              label="Dark ink"
              colors={INK_COLORS}
              value={inkOf(cover)}
              onChange={setInk}
            />
          )}
          {faint && (
            <p className="zn-warn">
              These two colors are close, so the name and photo will be hard to
              make out.
            </p>
          )}
          {takesEdge(style) && (
            <Options
              label="Edge"
              value={edge}
              options={[
                { value: "none", label: "None" },
                { value: "spine", label: "Spine strip" },
                { value: "border", label: "Border" },
              ]}
              onChange={(picked) => set({ edge: picked })}
            />
          )}
          {edge !== "none" && (
            <Colors
              label={edge === "spine" ? "Strip color" : "Border color"}
              colors={COVER_COLORS}
              value={edgeColor === MATCH_NAME ? null : edgeColor}
              onChange={(color) => set({ edgeColor: color })}
              onNone={() => set({ edgeColor: MATCH_NAME })}
              noneLabel="Same as the name"
            />
          )}
        </>
      )}

      {shownTab === "words" && (
        <>
          {takesFonts(style) && (
            <Options
              label="Fonts"
              className={`zn-fonts ${fontVariables}`}
              value={cover.fonts ?? "classic"}
              options={COVER_FONTS}
              onChange={(fonts) => set({ fonts })}
            />
          )}
          {isRiffs(style) && (
            <Options
              label="Lettering"
              className={`zn-fonts ${fontVariables}`}
              value={cover.italic ? "riff-italic" : "classic"}
              options={[
                { value: "classic", label: "Upright" },
                { value: "riff-italic", label: "Italic" },
              ]}
              onChange={(fonts) => set({ italic: fonts === "riff-italic" })}
            />
          )}
          <Text
            label="Name"
            maxLength={60}
            value={cover.name}
            onChange={(name) => set({ name })}
            inputRef={(el) => {
              fields.current.name = el;
            }}
          />
          <Text
            label="Title"
            maxLength={120}
            value={cover.title}
            onChange={(title) => set({ title })}
            help={words.title ? undefined : "Only inside, with this design."}
            inputRef={(el) => {
              fields.current.title = el;
            }}
          />
          <Text
            label="Issue number"
            maxLength={40}
            value={cover.issue}
            onChange={(issue) => set({ issue })}
            inputRef={(el) => {
              fields.current.issue = el;
            }}
          />
          <Text
            label="Date"
            maxLength={40}
            value={cover.date}
            onChange={(date) => set({ date })}
            help={words.date ? undefined : "Only inside, with this design."}
            inputRef={(el) => {
              fields.current.date = el;
            }}
          />
          {words.writers && (
            <Options
              label={style === "color" ? "Pieces and writers" : "Writers"}
              value={cover.writers ? "show" : "hide"}
              options={[
                { value: "show", label: "Show" },
                { value: "hide", label: "Hide" },
              ]}
              onChange={(shown) => set({ writers: shown === "show" })}
            />
          )}
        </>
      )}
    </aside>
  );
}
