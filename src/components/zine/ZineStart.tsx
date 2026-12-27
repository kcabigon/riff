"use client";

import {
  useEffect,
  useMemo,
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
import { randomFrom, shuffled } from "./chance";
import {
  PAPER_COLORS,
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
// Riffs shown before the rest are asked for
const FIRST_RIFFS = 8;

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

const hasPhoto = (style: CoverStyle) =>
  style === "banner" || !!TEMPLATES[style].photos;

/**
 * Three covers for the top of the page, the big one first: what this person
 * hosts, then other riffs, then their own writing. They have photos on them
 * unless there are none to use, and Riff's own designs are the last resort.
 */
function dealTop(items: Item[], turn: number): Dealt[] {
  if (!items.length) return [];
  const random = randomFrom(turn);
  // (in order to start with)
  const mix = <T,>(list: T[]) => (turn ? shuffled(list, random) : list);
  const pictured = items.filter((item) => looksOf(item).some(hasPhoto));
  const from = pictured.length ? pictured : items;
  const isRiff = ({ source }: Item) => source.kind === "riff";
  const order = [
    ...mix(from.filter((item) => item.hosted)),
    ...mix(from.filter((item) => !item.hosted && isRiff(item))),
    ...from.filter((item) => !item.hosted && !isRiff(item)),
  ];
  const styles = new Set<CoverStyle>();
  return [0, 1, 2].map((n) => {
    const item = order[n % order.length];
    const all = looksOf(item);
    const looks = [
      ...mix(all.filter(hasPhoto)),
      ...all.filter((s) => !hasPhoto(s) && !TEMPLATES[s].riffs),
      ...mix(all.filter((s) => TEMPLATES[s].riffs)),
    ];
    const style = looks.find((s) => !styles.has(s)) ?? looks[0];
    styles.add(style);
    return {
      item,
      look: { style, seed: turn ? Math.floor(random() * 100) : n },
    };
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

function Section({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <section className="zs-section">
      <div className="zs-inner">
        <h2>{title}</h2>
        {detail && <p>{detail}</p>}
        {children}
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
  const [turn, setTurn] = useState(0);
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
    () => (fresh.length ? dealTop(fresh, turn) : items.length ? [] : samples),
    [fresh, items, samples, turn]
  );
  // Behind them, a color that none of them has
  const background = useMemo(() => {
    const taken = top.map(({ item, look }) =>
      backgroundOf(firstCover(item.words, item.starts, look), look.style)
    );
    const colors = turn
      ? shuffled(PAPER_COLORS, randomFrom(turn))
      : ["#EECF01", ...PAPER_COLORS];
    // (nor green, where the buttons would get lost)
    return colors.find((c) => c !== "#00FF66" && !taken.includes(c))!;
  }, [top, turn]);

  // ── The covers under it ────────────────────────────────────────────────
  const [allRiffs, setAllRiffs] = useState(false);
  const rows = useMemo(() => {
    const deal = dealer(dealTop(fresh, 0));
    const of = (kind: ZineSource["kind"]) =>
      fresh.filter(({ source }) => source.kind === kind);
    const several = (item: Item, n: number) =>
      Array.from({ length: n }, () => deal(item));
    const riffs = of("riff");
    return {
      clubs: of("club").map((item) => several(item, ROW)),
      riffs:
        riffs.length === 1 ? several(riffs[0], ROW) : riffs.map((r) => deal(r)),
      oneRiff: riffs.length === 1 ? riffs[0] : null,
      mine: of("mine").flatMap((item) => several(item, ROW)),
    };
  }, [fresh]);
  const riffs = allRiffs ? rows.riffs : rows.riffs.slice(0, FIRST_RIFFS);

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
        style={{ background, color: inkOn(background) }}
      >
        <div className="zs-inner">
          <div className="zs-pitch">
            <h1
              data-text="Make a zine"
              data-outlined={inkOn(background) === "#FFFFFF"}
              style={{ textShadow: drip(background) }}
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
            <div className="zs-actions">
              {!items.length ? (
                <div>
                  <PrimaryButton
                    loading={isCreating}
                    onClick={() => createDraft()}
                  >
                    Write something
                  </PrimaryButton>
                </div>
              ) : (
                saved &&
                (fresh.length > 0 ? (
                  <>
                    <div className="zs-make">
                      <PrimaryButton
                        onClick={() => router.push(hrefOf(top[0]))}
                      >
                        Make this one
                      </PrimaryButton>
                    </div>
                    <CTAButton
                      onClick={() =>
                        setTurn(Math.floor(Math.random() * 1e6) + 1)
                      }
                    >
                      Shuffle
                    </CTAButton>
                  </>
                ) : (
                  <div className="zs-make">
                    <PrimaryButton
                      onClick={() => router.push(`/zine/${started[0].id}`)}
                    >
                      Keep going
                    </PrimaryButton>
                  </div>
                ))
              )}
            </div>
            <p className="zs-bigger">
              You’ll need a computer to make one. Open this page on a bigger
              screen.
            </p>
          </div>
          {saved && (
            <div className="zs-fan" key={turn}>
              {top.map((dealt) => (
                <div key={lookParam(dealt.look)}>
                  <Cover {...dealt} width={340} fontsLoaded={fontsLoaded} />
                </div>
              ))}
              {/* (with nothing new to make, what's been started) */}
              {!top.length &&
                started.slice(0, 3).map((item) => (
                  <div key={item.id}>
                    <Cover
                      item={item}
                      zine={saved[item.id]}
                      zineId={zineKey(user.id, item.source)}
                      width={340}
                      fontsLoaded={fontsLoaded}
                    />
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

      {started.length > 0 && saved && (
        <Section title="Pick up where you left off">
          <ul className="zs-row">
            {started.map((item) => (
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
          </ul>
        </Section>
      )}

      {saved &&
        rows.clubs.map((covers) => {
          const { item } = covers[0];
          const writers = new Set(item.pieces.map((p) => p.author.id)).size;
          const all = item.pieces.length;
          return (
            <Section
              key={item.id}
              title={`Make ${item.words.name} a magazine`}
              detail={
                writers < MIN_PIECES
                  ? `You host this one. ${count(all, "piece")} to print so far.`
                  : `You host this one. It starts with a piece from each of its ${writers} writers${writers < all ? `, and you can swap in any of the ${all}` : ""}.`
              }
            >
              <ul className="zs-row">
                {covers.map((dealt) =>
                  card(dealt, TEMPLATES[dealt.look.style].label)
                )}
              </ul>
            </Section>
          );
        })}

      {saved && riffs.length > 0 && (
        <Section
          title={rows.oneRiff ? rows.oneRiff.words.title : "Print a riff"}
          detail={
            rows.oneRiff
              ? `${rows.oneRiff.words.name}’s riff, ${count(rows.oneRiff.pieces.length, "piece")} in all.`
              : "Everyone’s pieces, in the order they came in."
          }
        >
          <ul className="zs-row">
            {riffs.map((dealt) =>
              rows.oneRiff
                ? card(dealt, TEMPLATES[dealt.look.style].label)
                : card(
                    dealt,
                    dealt.item.words.title,
                    `${dealt.item.words.name} · ${count(dealt.item.pieces.length, "piece")}`
                  )
            )}
          </ul>
          {riffs.length < rows.riffs.length && (
            <div>
              <CTAButton onClick={() => setAllRiffs(true)}>
                Show all {rows.riffs.length}
              </CTAButton>
            </div>
          )}
        </Section>
      )}

      {saved && rows.mine.length > 0 && (
        <Section
          title="A zine of your own"
          detail="Pick from everything you’ve written, drafts too."
        >
          <ul className="zs-row">
            {rows.mine.map((dealt) =>
              card(dealt, TEMPLATES[dealt.look.style].label)
            )}
          </ul>
        </Section>
      )}
    </div>
  );
}
