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
/** What a started zine is called: a club can have several riffs, so not by its name alone. */
const titleOf = ({ source, words }: Item, { name, title }: Zine["cover"]) =>
  source.kind === "riff" ? title || words.title : name || words.name;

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

/**
 * Deals looks so that each design comes up before any comes up twice, on from
 * the ones already on the page. A collage or scrapbook never leads a row.
 */
function dealer(before: Dealt[]) {
  const times = new Map<CoverStyle, number>();
  before.forEach(({ look }) => look && times.set(look.style, 1));
  let dealt = before.length;
  return (item: Item, place: number): Dealt => {
    const styles = looksOf(item).filter(
      (style) => place > 0 || !TEMPLATES[style].shuffles
    );
    const least = Math.min(...styles.map((style) => times.get(style) ?? 0));
    const style = styles.find((s) => (times.get(s) ?? 0) === least)!;
    times.set(style, least + 1);
    return { item, look: { style, seed: dealt++ } };
  };
}

/** Whether a row is all of one thing. */
const isOne = (row: Dealt[]) => new Set(row.map(({ item }) => item)).size === 1;

const hasPhoto = (style: CoverStyle) =>
  style === "banner" || !!TEMPLATES[style].photos;

/**
 * Up to three covers for the top of the page, the big one first: what this
 * person hosts, then their own writing. Riffs hosted by others are only there
 * for someone with neither. A zine that's been started has its own cover, and
 * the others have photos on them unless there are none to use, with Riff's own
 * designs as the last resort.
 */
function dealTop(items: Item[], saved: Record<string, Zine>): Dealt[] {
  const theirs = items.filter(
    ({ hosted, source }) => hosted || source.kind === "mine"
  );
  const pool = theirs.length ? theirs : items;
  const pictured = pool.filter(
    (item) => saved[item.id] || looksOf(item).some(hasPhoto)
  );
  const from = pictured.length ? pictured : pool;
  const styles = new Set<CoverStyle>();
  return [0, 1, 2].flatMap((n): Dealt[] => {
    if (!from.length) return [];
    const item = from[n % from.length];
    const zine = saved[item.id];
    if (zine) return n < from.length ? [{ item, zine }] : [];
    const all = looksOf(item);
    const looks = [
      ...all.filter(hasPhoto),
      ...all.filter((s) => !hasPhoto(s) && !TEMPLATES[s].riffs),
      ...all.filter((s) => TEMPLATES[s].riffs),
    ];
    const style = looks.find((s) => !styles.has(s)) ?? looks[0];
    styles.add(style);
    // The first one that stands out from what's behind it
    const seeds = [n, n + 1, n + 2];
    const seed =
      seeds.find((seed) => {
        const cover = firstCover(item.words, item.starts, { style, seed });
        return backgroundOf(cover, style) !== BACKGROUND;
      }) ?? n;
    return [{ item, look: { style, seed } }];
  });
}

const STEPS = [
  {
    title: "Pick the pieces",
    text: "Riff lays them out, photos and all.",
  },
  {
    title: "Flip through it",
    text: "Change the cover, a photo, or anything that looks off.",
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

/** What's in a club's zine to start with. */
function clubDetail({ pieces }: Item) {
  const writers = new Set(pieces.map((p) => p.author.id)).size;
  const all = pieces.length;
  if (writers < MIN_PIECES) return `${count(all, "piece")} to print so far.`;
  return `It starts with a piece from each of its ${writers} writers${writers < all ? `, and you can swap in any of the ${all}` : ""}.`;
}

function riffDetail(row: Dealt[]) {
  if (!isOne(row)) return "Everyone’s pieces, in the order they came in.";
  const { words, pieces } = row[0].item;
  return `${words.title}, from ${words.name}. ${count(pieces.length, "piece")} in all.`;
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
  const started = items.flatMap((item): Dealt[] => {
    const zine = saved?.[item.id];
    return zine ? [{ item, zine }] : [];
  });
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
          hosted: false,
          words: { ...shelf.sample, title: "The first issue" },
          pieces: [],
          starts: [],
        },
        look: { style, seed },
      })),
    [shelf.sample]
  );
  const top = useMemo(
    () => (items.length ? dealTop(items, saved ?? {}) : samples),
    [items, samples, saved]
  );
  // ── The covers under it ────────────────────────────────────────────────
  const rows = useMemo(() => {
    const deal = dealer(dealTop(items, saved ?? {}));
    // One cover each, or with a single thing to print, a choice of designs
    const row = (kind: ZineSource["kind"], hosted: boolean) => {
      const found = items.filter(
        (item) => item.source.kind === kind && item.hosted === hosted
      );
      const [only] = found;
      if (found.length === 1 && !saved?.[only.id]) {
        return Array.from({ length: ROW }, (_, n) => deal(only, n));
      }
      return found.map((item, n): Dealt => {
        const zine = saved?.[item.id];
        return zine ? { item, zine } : deal(item, n);
      });
    };
    return {
      clubs: row("club", true),
      hostedRiffs: row("riff", true),
      riffs: row("riff", false),
      mine: row("mine", false),
    };
  }, [items, saved]);

  /** A row's cards, without names when they're all designs for one thing. */
  const cards = (row: Dealt[]) =>
    row.map((dealt) => {
      const { item, look, zine } = dealt;
      const { source, words, pieces } = item;
      const all = count((zine?.pieceIds ?? pieces).length, "piece");
      const named = source.kind === "riff" ? words.title : words.name;
      const [title, detail] = zine
        ? [titleOf(item, zine.cover), `Draft · ${all}`]
        : look && isOne(row)
          ? []
          : [named, source.kind === "riff" ? `${words.name} · ${all}` : all];
      return (
        <li key={hrefOf(dealt)}>
          <Link
            href={hrefOf(dealt)}
            className="zs-cover"
            aria-label={
              look && !title
                ? `Make a zine of ${named} with the ${TEMPLATES[look.style].label} cover`
                : undefined
            }
          >
            <Cover
              {...dealt}
              zineId={zineKey(user.id, source)}
              width={220}
              fontsLoaded={fontsLoaded}
            />
            {title && <strong>{title}</strong>}
            {detail && <span>{detail}</span>}
          </Link>
        </li>
      );
    });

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
                  : `Finish ${MIN_PIECES} pieces, or join a riff, to make your first.`}
              </p>
            )}
            {started.length > 0 && (
              <div className="zs-actions zs-drafts">
                <CTAButton
                  onClick={() => setShowDrafts(!showDrafts)}
                  aria-expanded={showDrafts}
                >
                  {showDrafts ? "Hide drafts" : "View drafts"}
                </CTAButton>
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
                            : `Make a zine of ${item.source.kind === "riff" ? item.words.title : item.words.name} with this cover`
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
          detail="Zines you’ve started, saved in this browser."
          covers={cards(started)}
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

      {saved && (
        <>
          <Section
            title={isOne(rows.clubs) ? "The club you host" : "Clubs you host"}
            detail={
              isOne(rows.clubs)
                ? `${rows.clubs[0].item.words.name}. ${clubDetail(rows.clubs[0].item)}`
                : "The best of a whole club, starting with a piece from each writer."
            }
            covers={cards(rows.clubs)}
          />
          <Section
            title={
              isOne(rows.hostedRiffs) ? "The riff you host" : "Riffs you host"
            }
            detail={riffDetail(rows.hostedRiffs)}
            covers={cards(rows.hostedRiffs)}
          />
          <Section
            title={
              isOne(rows.riffs)
                ? "A riff you’re part of"
                : "Riffs you’re part of"
            }
            detail={riffDetail(rows.riffs)}
            covers={cards(rows.riffs)}
          />
          <Section
            title="A zine of your own"
            detail={
              written < MIN_PIECES
                ? `You’ve finished ${count(written, "piece")}. Finish ${MIN_PIECES - written} more to make one.`
                : "Pick from everything you’ve finished."
            }
            // (with nothing at all to print, the top of the page says it)
            always={items.length > 0}
            covers={cards(rows.mine)}
          />
        </>
      )}
    </div>
  );
}
