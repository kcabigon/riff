"use client";

import {
  useEffect,
  useMemo,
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
  look: Look;
}

// Covers in a row
const ROW = 4;
// Covers in a section before the rest are asked for
const FIRST = 8;
// Behind the top of the page
const BACKGROUND = "#01EFFC";

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const idOf = (source: ZineSource) => sourcePath(source).join("/");
const hrefOf = ({ item, look }: Dealt) =>
  `/zine/${item.id}?look=${lookParam(look)}`;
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
 * the ones already on the page.
 */
function dealer(before: Dealt[]) {
  const times = new Map<CoverStyle, number>();
  before.forEach(({ look }) => times.set(look.style, 1));
  let dealt = before.length;
  return (item: Item): Dealt => {
    const styles = looksOf(item);
    const least = Math.min(...styles.map((style) => times.get(style) ?? 0));
    const style = styles.find((s) => (times.get(s) ?? 0) === least)!;
    times.set(style, least + 1);
    return { item, look: { style, seed: dealt++ } };
  };
}

const isOne = (row: Dealt[]) => row.length > 0 && row[0].item === row[1]?.item;

const hasPhoto = (style: CoverStyle) =>
  style === "banner" || !!TEMPLATES[style].photos;

/**
 * Three covers for the top of the page, the big one first, from what's first
 * on the shelf. They have photos on them unless there are none to use, and
 * Riff's own designs are the last resort.
 */
function dealTop(items: Item[]): Dealt[] {
  if (!items.length) return [];
  const pictured = items.filter((item) => looksOf(item).some(hasPhoto));
  const from = pictured.length ? pictured : items;
  const styles = new Set<CoverStyle>();
  return [0, 1, 2].map((n) => {
    const item = from[n % from.length];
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
    return { item, look: { style, seed } };
  });
}

/** What to say under the headline, by what the big cover is made from. */
function pitch(
  first: Item | undefined,
  items: Item[],
  written: number
): string {
  if (!first) {
    return written
      ? `You’ve written ${count(written, "piece")}. Write ${MIN_PIECES - written} more and Riff will turn them into a magazine you can hold.`
      : `Write ${MIN_PIECES} pieces, or join a riff, and Riff will turn them into a magazine you can hold.`;
  }
  const pieces = count(first.pieces.length, "piece");
  const riffs = items.filter(({ source }) => source.kind === "riff").length;
  if (first.source.kind === "club") {
    return `${first.words.name} has written ${pieces}. Pick a cover and Riff lays them out as a real magazine, ready to print for the whole club.`;
  }
  if (first.source.kind === "riff") {
    return `You’ve been in ${count(riffs, "riff")}. Pick a cover and Riff lays out everyone’s writing as a real magazine, ready to print.`;
  }
  return `You’ve written ${pieces}. Pick a cover and Riff lays them out as a real magazine, with your name on the front.`;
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
}: {
  title: string;
  detail?: string;
  covers: ReactNode[];
}) {
  const [all, setAll] = useState(false);
  if (!covers.length) return null;
  return (
    <section className="zs-section">
      <div className="zs-inner">
        <h2>{title}</h2>
        {detail && <p>{detail}</p>}
        <ul className="zs-row">{all ? covers : covers.slice(0, FIRST)}</ul>
        {!all && covers.length > FIRST && (
          <div>
            <CTAButton onClick={() => setAll(true)}>
              Show all {covers.length}
            </CTAButton>
          </div>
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

  // Zines already started, from this browser. Covers wait for them.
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
  const started = items.filter(({ id }) => saved?.[id]);
  const fresh = useMemo(
    () => items.filter(({ id }) => !saved?.[id]),
    [items, saved]
  );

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
    () => (fresh.length ? dealTop(fresh) : items.length ? [] : samples),
    [fresh, items, samples]
  );
  // ── The covers under it ────────────────────────────────────────────────
  const rows = useMemo(() => {
    const deal = dealer(dealTop(fresh));
    // One cover each, or with a single thing to print, a choice of designs
    const row = (kind: ZineSource["kind"], hosted: boolean) => {
      const found = fresh.filter(
        (item) => item.source.kind === kind && item.hosted === hosted
      );
      return found.length === 1
        ? Array.from({ length: ROW }, () => deal(found[0]))
        : found.map(deal);
    };
    return {
      clubs: row("club", true),
      hostedRiffs: row("riff", true),
      riffs: row("riff", false),
      mine: row("mine", false),
    };
  }, [fresh]);

  /** The cards of a row: named by their design when they're all of one thing. */
  const cards = (row: Dealt[]) =>
    row.map((dealt) => {
      const { source, words, pieces } = dealt.item;
      const all = count(pieces.length, "piece");
      if (isOne(row)) return card(dealt, TEMPLATES[dealt.look.style].label);
      return source.kind === "riff"
        ? card(dealt, words.title, `${words.name} · ${all}`)
        : card(dealt, words.name, all);
    });
  const card = (dealt: Dealt, title: string, detail?: string) => (
    <li key={hrefOf(dealt)}>
      <Link href={hrefOf(dealt)} className="zs-cover">
        <Cover {...dealt} width={220} fontsLoaded={fontsLoaded} />
        <strong>{title}</strong>
        {detail && <span>{detail}</span>}
      </Link>
    </li>
  );

  return (
    <div className="zs-page">
      <NavBar
        user={user}
        clubs={clubs}
        currentClub={null}
        showClubDropdown={false}
      />
      <header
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
            <p>
              {saved && !fresh.length && started.length
                ? "Yours is started and saved in this browser. Finish it off and get it printed."
                : pitch(
                    items.length ? top[0]?.item : undefined,
                    items,
                    written
                  )}
            </p>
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
                const cover = (
                  <Cover {...dealt} width={340} fontsLoaded={fontsLoaded} />
                );
                return (
                  <div key={lookParam(dealt.look)}>
                    {items.length ? (
                      <Link
                        href={hrefOf(dealt)}
                        className="zs-cover"
                        aria-label={`Make a zine of ${dealt.item.words.title || dealt.item.words.name} with this cover`}
                      >
                        {cover}
                      </Link>
                    ) : (
                      cover
                    )}
                  </div>
                );
              })}
              {/* (with nothing new to make, what's been started) */}
              {!top.length &&
                started.slice(0, 3).map((item) => (
                  <div key={item.id}>
                    <Link
                      href={`/zine/${item.id}`}
                      className="zs-cover"
                      aria-label={`Keep going on ${titleOf(item, saved[item.id].cover)}`}
                    >
                      <Cover
                        item={item}
                        zine={saved[item.id]}
                        zineId={zineKey(user.id, item.source)}
                        width={340}
                        fontsLoaded={fontsLoaded}
                      />
                    </Link>
                  </div>
                ))}
            </div>
          )}
        </div>
      </header>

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
            title="Pick up where you left off"
            covers={started.map((item) => (
              <li key={item.id}>
                <Link href={`/zine/${item.id}`} className="zs-cover">
                  <Cover
                    item={item}
                    zine={saved[item.id]}
                    zineId={zineKey(user.id, item.source)}
                    width={220}
                    fontsLoaded={fontsLoaded}
                  />
                  <strong>{titleOf(item, saved[item.id].cover)}</strong>
                  <span>{count(saved[item.id].pieceIds.length, "piece")}</span>
                </Link>
              </li>
            ))}
          />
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
            detail="Pick from everything you’ve written, drafts too."
            covers={cards(rows.mine)}
          />
        </>
      )}
    </div>
  );
}
