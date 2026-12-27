"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CTAButton from "@/components/CTAButton";
import PrimaryButton from "@/components/PrimaryButton";
import NavBar from "@/components/clubs/NavBar";
import { useDraftCreation } from "@/hooks/useDraftCreation";
import "./zine.css";
import "./start.css";
import CoverPreview from "./CoverPreview";
import {
  TEMPLATES,
  clubStart,
  backgroundOf,
  firstCover,
  gridPhotos,
  inkOn,
  lookParam,
  looksFor,
  styleOf,
  takesPhotos,
} from "./covers";
import { drip } from "./drip";
import { loadCoverPhoto, loadZine, zineKey } from "./store";
import {
  MIN_PIECES,
  sourcePath,
  type CoverStyle,
  type Look,
  type Zine,
  type ZineShelf,
  type ZineShelfItem,
  type ZineShelfPiece,
  type ZineSource,
} from "./types";
import { useFontsLoaded, writerNames } from "./ZineCover";

/** Something to make a zine from, with its pieces. */
interface Item extends Omit<ZineShelfItem, "pieceIds"> {
  id: string;
  pieces: ZineShelfPiece[];
  // The ones a zine from it starts with
  starts: ZineShelfPiece[];
}
/** A cover on the page: a look for a new zine, or one that's been started. */
interface Dealt {
  item: Item;
  look?: Look;
  zine?: Zine;
}

// Covers in a row, and in a section until the rest are asked for
const ROW = 4;
// Behind the top of the page
const BACKGROUND = "#01EFFC";

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const idOf = (source: ZineSource) => sourcePath(source).join("/");
const hrefOf = ({ item, look }: Dealt) =>
  `/zine/${item.id}${look ? `?look=${lookParam(look)}` : ""}`;
/** What a zine is called: a club can have several riffs, so not by its name alone. */
const titleOf = ({ source, words }: Item, cover?: Zine["cover"]) =>
  source.kind === "riff"
    ? cover?.title || words.title
    : cover?.name || words.name;

/** A cover from this person's own pieces. */
function Cover({
  item,
  look,
  zine,
  zineId,
  width,
  fontsLoaded,
}: {
  item: Item;
  look?: Look;
  // One that's been started, and where its own photo is kept
  zine?: Zine;
  zineId?: string;
  width: number;
  fontsLoaded: number;
}) {
  const { words } = item;
  const ownPhoto = zine?.cover.photo === "own" ? zineId : undefined;
  const [ownUrl, setOwnUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!ownPhoto) return;
    let url: string | null = null;
    let gone = false;
    loadCoverPhoto(ownPhoto)
      .then((photo) => {
        if (!photo || gone) return;
        url = URL.createObjectURL(photo);
        setOwnUrl(url);
      })
      .catch(() => {
        // Without it, it's a block of color
      });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ownPhoto]);
  const [bannerSize, setBannerSize] =
    useState<ComponentProps<typeof CoverPreview>["bannerSize"]>(null);
  useEffect(() => {
    if (!words.banner) return;
    const image = new window.Image();
    image.onload = () =>
      setBannerSize({ width: image.naturalWidth, height: image.naturalHeight });
    image.src = words.banner;
  }, [words.banner]);

  const drawn = useMemo(() => {
    const byId = new Map(item.pieces.map((p) => [p.id, p]));
    const pieces = zine
      ? zine.pieceIds.flatMap((id) => byId.get(id) ?? [])
      : item.starts;
    const cover = zine?.cover ?? firstCover(words, pieces, look);
    const photos = takesPhotos(cover.style)
      ? (zine?.shown ??
        gridPhotos(cover, cover.style, pieces, {}, words.banner))
      : [];
    return { cover, photos, pieces, names: writerNames(pieces) };
  }, [item, zine, look, words]);
  const { cover, photos } = drawn;
  const photo = cover.photo === "own" ? ownUrl : cover.photo;
  return (
    <CoverPreview
      {...drawn}
      style={styleOf(cover, {
        photo: !!photo,
        photos: photos.length,
        banner: !!words.banner,
      })}
      photo={photo}
      banner={words.banner}
      bannerSize={bannerSize}
      width={width}
      fontsLoaded={fontsLoaded}
    />
  );
}

const looksOf = (item: Item) => looksFor(item.starts, item.words.banner);

const hasPhoto = (style: CoverStyle) =>
  style === "banner" || !!TEMPLATES[style].photos;

/** The first number for a look that stands out from the top of the page. */
function seedFor({ words, starts }: Item, style: CoverStyle, from: number) {
  const seeds = [from, from + 1, from + 2];
  return (
    seeds.find((seed) => {
      const cover = firstCover(words, starts, { style, seed });
      return backgroundOf(cover, style) !== BACKGROUND;
    }) ?? from
  );
}

/**
 * Every zine there is to make, with a cover: its own once it's been started,
 * or else a design. Each design comes up before any comes up twice. They have
 * photos on them unless there are none to use, and a section never starts with
 * a collage, scrapbook or one of Riff's own designs.
 */
function dealCovers(items: Item[], saved: Record<string, Zine>): Dealt[] {
  const times = new Map<CoverStyle, number>();
  return items.map((item, n) => {
    const all = looksOf(item);
    const pictured = all.filter(hasPhoto);
    const leads = item.source.kind !== items[n - 1]?.source.kind;
    const styles = (pictured.length ? pictured : all).filter(
      (s) => !leads || !(TEMPLATES[s].shuffles || TEMPLATES[s].riffs)
    );
    const least = Math.min(...styles.map((s) => times.get(s) ?? 0));
    const style = styles.find((s) => (times.get(s) ?? 0) === least)!;
    times.set(style, least + 1);
    // (dealt either way, so that starting one doesn't change the others)
    const zine = saved[item.id];
    return zine
      ? { item, zine }
      : { item, look: { style, seed: seedFor(item, style, n) } };
  });
}

/**
 * Three covers for the top of the page, the big one first: the drafts, the
 * last one worked on first, then the others in order, with photos if any have
 * them. With only one or two, more designs for the first new one fill it up.
 */
function dealTop(covers: Dealt[], drafts: Dealt[]): Dealt[] {
  const fresh = covers.filter(({ look }) => look);
  const pictured = fresh.filter(({ look }) => hasPhoto(look!.style));
  const top = [...drafts, ...(pictured.length ? pictured : fresh)].slice(0, 3);
  const more = top.find(({ look }) => look);
  if (!more) return top;
  const looks = looksOf(more.item).filter(
    (style) =>
      !top.some(({ look }) => look?.style === style) &&
      hasPhoto(style) === hasPhoto(more.look!.style)
  );
  return [
    ...top,
    ...looks.slice(0, 3 - top.length).map((style, n) => ({
      item: more.item,
      look: { style, seed: seedFor(more.item, style, n + 1) },
    })),
  ];
}

const STEPS = [
  {
    title: "Pick a zine",
    text: "Start from your club, a riff, or your own writing.",
  },
  {
    title: "Make it yours",
    text: "Riff lays it out. Change what you like, and it saves as you go.",
  },
  {
    title: "Order copies",
    text: "Save the PDF and send it to a printer like MagCloud.",
  },
];

/** A row of covers, with the rest a click away. */
function Section({
  title,
  detail,
  covers,
  always = false,
}: {
  title: string;
  detail: string;
  covers: ReactNode[];
  // Even without covers
  always?: boolean;
}) {
  const [all, setAll] = useState(false);
  if (!covers.length && !always) return null;
  return (
    <section className="zs-section">
      <div className="zs-inner">
        <div className="zs-heading">
          <h2>{title}</h2>
          {covers.length > ROW && (
            <button
              type="button"
              onClick={() => setAll(!all)}
              aria-expanded={all}
              aria-label={`${all ? "View less" : "View all"}: ${title}`}
            >
              {all ? "View less" : "View all"}
            </button>
          )}
        </div>
        <p>{detail}</p>
        {covers.length > 0 && (
          <ul className="zs-row">{all ? covers : covers.slice(0, ROW)}</ul>
        )}
      </div>
    </section>
  );
}

/**
 * The first screen of the zine creator. Everything on it is a cover made from
 * this person's own pieces; clicking one starts a zine with that cover.
 */
export default function ZineStart({
  user,
  clubs,
  shelf,
}: {
  user: ComponentProps<typeof NavBar>["user"];
  clubs: ComponentProps<typeof NavBar>["clubs"];
  shelf: ZineShelf;
}) {
  const router = useRouter();
  const { createDraft, isCreating } = useDraftCreation();
  const fontsLoaded = useFontsLoaded();
  // Only what has enough pieces
  const items = useMemo<Item[]>(
    () =>
      shelf.sources
        .filter(({ pieceIds }) => pieceIds.length >= MIN_PIECES)
        .map(({ pieceIds, ...rest }) => {
          const pieces = pieceIds.map((id) => shelf.pieces[id]);
          const starts =
            rest.source.kind === "club" ? clubStart(pieces) : pieces;
          return { ...rest, id: idOf(rest.source), pieces, starts };
        }),
    [shelf]
  );

  // Zines already started, from this browser; opening one of those carries on
  // with it. Covers wait for them.
  const [saved, setSaved] = useState<Record<string, Zine> | null>(null);
  useEffect(() => {
    setSaved(
      Object.fromEntries(
        items.flatMap((item) => {
          const zine = loadZine(zineKey(user.id, item.source));
          return zine?.pieceIds.some((id) => shelf.pieces[id])
            ? [[item.id, zine]]
            : [];
        })
      )
    );
  }, [items, shelf, user.id]);
  const covers = useMemo(() => dealCovers(items, saved ?? {}), [items, saved]);
  // (the last one worked on first)
  const drafts = useMemo(
    () =>
      covers
        .filter(({ zine }) => zine)
        .sort((a, b) => (b.zine!.savedAt ?? 0) - (a.zine!.savedAt ?? 0)),
    [covers]
  );
  const [showDrafts, setShowDrafts] = useState(false);
  // They open under the top of the page, which can fill the window
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!showDrafts) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    header.current?.nextElementSibling?.scrollIntoView({
      behavior: calm ? "auto" : "smooth",
      block: "nearest",
    });
  }, [showDrafts]);

  const written =
    shelf.sources.find(({ source }) => source.kind === "mine")?.pieceIds
      .length ?? 0;

  // ── The top of the page ────────────────────────────────────────────────
  const samples = useMemo<Dealt[]>(
    () =>
      (["riff", "riff-band", "color"] as const).map((style, seed) => ({
        item: {
          id: "",
          source: { kind: "mine" },
          words: { ...shelf.sample, title: "The first issue" },
          pieces: [],
          starts: [],
        },
        look: { style, seed },
      })),
    [shelf.sample]
  );
  const top = useMemo(
    () => (items.length ? dealTop(covers, drafts) : samples),
    [items, covers, drafts, samples]
  );

  const cards = (row: Dealt[]) =>
    row.map((dealt) => {
      const { item, zine } = dealt;
      const { source, words, pieces } = item;
      const all = count((zine?.pieceIds ?? pieces).length, "piece");
      return (
        <li key={item.id}>
          <Link href={hrefOf(dealt)} className="zs-cover">
            <Cover
              {...dealt}
              zineId={zineKey(user.id, source)}
              width={220}
              fontsLoaded={fontsLoaded}
            />
            <strong>{titleOf(item, zine?.cover)}</strong>
            <span>
              {zine && <em>Draft</em>}
              {source.kind === "riff" ? `${words.name} · ${all}` : all}
            </span>
          </Link>
        </li>
      );
    });
  const of = (kind: ZineSource["kind"]) =>
    covers.filter(({ item }) => item.source.kind === kind);
  const [clubZines, riffZines, ownZine] = [of("club"), of("riff"), of("mine")];

  return (
    <div className="zs-page">
      <NavBar
        user={user}
        clubs={clubs}
        currentClub={null}
        showClubDropdown={false}
      />
      <header
        ref={header}
        className="zs-top"
        style={{ background: BACKGROUND, color: inkOn(BACKGROUND) }}
      >
        <div className="zs-inner">
          <div className="zs-pitch">
            <h1
              data-drips="true"
              data-text="Make a zine"
              style={drip(BACKGROUND, inkOn(BACKGROUND))}
            >
              Make a zine
            </h1>
            <p>Your best writing, in a magazine you can hold.</p>
            {!items.length && (
              <p>
                {written
                  ? `You’ve finished ${count(written, "piece")}. Finish ${MIN_PIECES - written} more to make your first.`
                  : `Finish ${MIN_PIECES} pieces, or host a riff, to make your first.`}
              </p>
            )}
            {drafts.length > 0 && (
              <div className="zs-actions zs-drafts">
                <PrimaryButton onClick={() => router.push(hrefOf(drafts[0]))}>
                  Keep going
                </PrimaryButton>
                {drafts.length > 1 && (
                  <CTAButton
                    onClick={() => setShowDrafts(!showDrafts)}
                    aria-expanded={showDrafts}
                  >
                    {showDrafts ? "Hide drafts" : "View drafts"}
                  </CTAButton>
                )}
              </div>
            )}
            {!items.length && (
              <div className="zs-actions">
                <PrimaryButton
                  loading={isCreating}
                  onClick={() => createDraft()}
                >
                  Write something
                </PrimaryButton>
              </div>
            )}
            <p className="zs-bigger">
              You’ll need a computer to make one. Open this page on a bigger
              screen.
            </p>
          </div>
          {saved && (
            <div className="zs-fan">
              {top.map((dealt) => {
                const { item, zine } = dealt;
                const cover = (
                  <Cover
                    {...dealt}
                    zineId={zineKey(user.id, item.source)}
                    width={340}
                    fontsLoaded={fontsLoaded}
                  />
                );
                return (
                  <div key={hrefOf(dealt)}>
                    {items.length ? (
                      <Link
                        href={hrefOf(dealt)}
                        className="zs-cover"
                        aria-label={
                          zine
                            ? `Keep going on ${titleOf(item, zine.cover)}`
                            : `Make a zine of ${titleOf(item)}`
                        }
                      >
                        {cover}
                      </Link>
                    ) : (
                      cover
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {showDrafts && (
        <Section
          title="Your drafts"
          detail="Saved in this browser, the last one you worked on first."
          covers={cards(drafts)}
        />
      )}

      <ol className="zs-steps">
        {STEPS.map(({ title, text }) => (
          <li key={title}>
            <strong>{title}</strong>
            <span>{text}</span>
          </li>
        ))}
      </ol>

      {saved && items.length > 0 && (
        <>
          <Section
            title={clubZines.length === 1 ? "Your club" : "Your clubs"}
            detail="A piece from each writer to start with."
            covers={cards(clubZines)}
          />
          <Section
            title={riffZines.length === 1 ? "Your riff" : "Your riffs"}
            detail="Everyone’s pieces, in the order they came in."
            covers={cards(riffZines)}
          />
          <Section
            title="Your writing"
            detail={
              written < MIN_PIECES
                ? `You’ve finished ${count(written, "piece")}. Finish ${MIN_PIECES - written} more to make one.`
                : "Pick from everything you’ve finished."
            }
            covers={cards(ownZine)}
            always
          />
        </>
      )}
    </div>
  );
}
