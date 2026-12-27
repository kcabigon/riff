"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CTAButton from "@/components/CTAButton";
import DestructiveButton from "@/components/DestructiveButton";
import { noiseTileStyle } from "@/components/NoiseBackground";
import PrimaryButton from "@/components/PrimaryButton";
import NavBar from "@/components/clubs/NavBar";
import CreateRiffOverlay from "@/components/riffs/CreateRiffOverlay";
import type { DropdownItem } from "@/components/shared/Dropdown";
import Modal from "@/components/shared/Modal";
import ThreeDotButton from "@/components/shared/ThreeDotButton";
import Toast from "@/components/shared/Toast";
import {
  riffCreatedPath,
  useCreationOverlay,
} from "@/hooks/useCreationOverlay";
import { useDraftCreation } from "@/hooks/useDraftCreation";
import "./zine.css";
import "./start.css";
import CoverPreview from "./CoverPreview";
import {
  TEMPLATES,
  clubStart,
  firstCover,
  gridPhotos,
  lookParam,
  looksFor,
  styleOf,
  takesPhotos,
} from "./covers";
import { drip } from "./drip";
import {
  copyZine,
  finishZine,
  coverWords,
  listZines,
  loadCoverPhoto,
  newZineId,
  removeZine,
  zineKey,
  type SavedZine,
} from "./store";
import {
  MIN_PIECES,
  sourcePath,
  type CoverStyle,
  type Look,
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
/** A cover on the page: a look for a new zine, or one that's been made. */
interface Dealt {
  item: Item;
  look?: Look;
  saved?: SavedZine;
  // Its club or riff isn't this person's to print from any more
  gone?: boolean;
}

// Covers in a row, and in a section until the rest are asked for
const ROW = 4;

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const idOf = (source: ZineSource) => sourcePath(source).join("/");
const hrefOf = ({ item, look, saved }: Dealt) =>
  `/zine/${item.id}${saved ? `?zine=${saved.id}` : look ? `?look=${lookParam(look)}` : ""}`;
/** What a zine is called: a club can have several riffs, so not by its name alone. */
const titleOf = ({ item, saved }: Dealt) => {
  const { source, words } = item;
  const cover = saved?.zine.cover;
  const title =
    source.kind === "riff"
      ? cover?.title || words.title
      : cover?.name || words.name;
  return cover && saved.zine.copyOf === coverWords(cover)
    ? `${title} copy`
    : title;
};
/** The line under its title. */
const detailOf = ({ item, saved, gone }: Dealt) => {
  if (gone) return "You can’t print from this one any more";
  const { source, words } = item;
  const cover = saved?.zine.cover;
  const pieces = item.pieces.filter(
    ({ id }) => !saved || saved.zine.pieceIds.includes(id)
  );
  return [
    source.kind === "riff" ? cover?.name || words.name : cover?.title,
    count(pieces.length, "piece"),
  ]
    .filter(Boolean)
    .join(" · ");
};

/** A cover from this person's own pieces. */
function Cover({
  item,
  look,
  saved,
  width,
  fontsLoaded,
}: Dealt & {
  width: number;
  fontsLoaded: number;
}) {
  const { words } = item;
  const zine = saved?.zine;
  const ownPhoto = zine?.cover.photo === "own" ? saved?.key : undefined;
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

  // Photos on a saved cover can have been deleted since
  const [broken, setBroken] = useState<string[]>([]);
  useEffect(() => {
    if (!zine) return;
    let gone = false;
    for (const src of [zine.cover.photo, ...(zine.shown ?? [])]) {
      if (!src || src === "own") continue;
      const image = new window.Image();
      image.onerror = () => {
        if (!gone) setBroken((before) => [...before, src]);
      };
      image.src = src;
    }
    return () => {
      gone = true;
    };
  }, [zine]);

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
    return {
      cover,
      photos: photos.filter((src) => !broken.includes(src)),
      pieces,
      names: writerNames(pieces),
    };
  }, [item, zine, look, words, broken]);
  const { cover, photos } = drawn;
  const photo =
    cover.photo === "own"
      ? ownUrl
      : cover.photo && broken.includes(cover.photo)
        ? (drawn.pieces.find((p) => p.coverImage)?.coverImage ?? null)
        : cover.photo;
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

/** What a zine was made from, when only the zine is left. */
function goneItem({ from, zine }: SavedZine): Item {
  const [kind, id] = from.split("/");
  const { name, title, issue, date } = zine.cover;
  return {
    id: from,
    source:
      kind === "club" || kind === "riff" ? { kind, id } : { kind: "mine" },
    words: { name, title, issue, date, banner: null },
    pieces: [],
    starts: [],
  };
}

const looksOf = (item: Item) => looksFor(item.starts, item.words.banner);

const hasPhoto = (style: CoverStyle) =>
  style === "banner" || !!TEMPLATES[style].photos;

/**
 * Every zine there is to make, with a design for its cover. Each design comes
 * up before any comes up twice. They have photos on them unless there are none
 * to use, and a section never starts with a collage, scrapbook or one of
 * Riff's own designs.
 */
function dealCovers(items: Item[]): Dealt[] {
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
    return { item, look: { style, seed: n } };
  });
}

/**
 * Three covers for the top of the page, the big one first: the drafts, the
 * last one worked on first, then new ones in order, with photos if any have
 * them. With only one or two, more designs for the first new one fill it up.
 */
function dealTop(covers: Dealt[], drafts: Dealt[]): Dealt[] {
  const pictured = covers.filter(({ look }) => hasPhoto(look!.style));
  const top = [...drafts, ...(pictured.length ? pictured : covers)].slice(0, 3);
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
      look: { style, seed: n + 1 },
    })),
  ];
}

/** Three covers to show how it works with: not the top's, if there are more. */
function dealSteps(items: Item[]): Dealt[] {
  const covers = dealCovers(items);
  return dealTop([...covers.slice(3), ...covers.slice(0, 3)], []);
}

/** A cover, and the same zine in a few more designs. */
function redesigns({ item, look }: Dealt): Dealt[] {
  const others = looksOf(item).filter(
    (style) =>
      style !== look!.style &&
      hasPhoto(style) === hasPhoto(look!.style) &&
      !TEMPLATES[style].shuffles
  );
  return [
    { item, look },
    ...others.slice(0, 3).map((style, n) => ({
      item,
      look: { style, seed: n + 1 },
    })),
  ];
}

const SWATCHES = ["#00FF66", "#EECF01", "#FF6B35", "#C01582"];
// How long each design is up
const DESIGN_MS = 1500;

/** A cover trying on its designs, one after another. */
function Redesigns({
  designs,
  fontsLoaded,
}: {
  designs: Dealt[];
  fontsLoaded: number;
}) {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setTurn((n) => n + 1), DESIGN_MS);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="zs-designs">
      {designs.map((dealt, n) => (
        <div key={dealt.look!.style} data-up={n === turn % designs.length}>
          <Cover {...dealt} width={166} fontsLoaded={fontsLoaded} />
        </div>
      ))}
    </div>
  );
}

/** What making a zine takes, acted out by one of this person's own. */
function Steps({
  covers,
  fontsLoaded,
}: {
  // (none until they can be drawn)
  covers: Dealt[] | null;
  fontsLoaded: number;
}) {
  const designs = useMemo(() => covers && redesigns(covers[0]), [covers]);
  const draw = (dealt: Dealt, width: number) => (
    <Cover {...dealt} width={width} fontsLoaded={fontsLoaded} />
  );
  const steps = [
    {
      title: "Pick a zine",
      text: "Start from your club, a riff, or your own writing.",
      art: covers?.map((dealt) => (
        <div key={hrefOf(dealt)}>{draw(dealt, 150)}</div>
      )),
    },
    {
      title: "Make it yours",
      text: "Riff lays it out. Change what you like, and it saves as you go.",
      art: designs && (
        <>
          <Redesigns designs={designs} fontsLoaded={fontsLoaded} />
          <div className="zs-tools">
            <b>Aa</b>
            {SWATCHES.map((color) => (
              <i key={color} style={{ background: color }} />
            ))}
          </div>
        </>
      ),
    },
    {
      title: "Order copies",
      text: "Save the PDF and send it to a printer like MagCloud.",
      art:
        covers &&
        [0, 1, 2, 3].map((n) => <div key={n}>{draw(covers[0], 160)}</div>),
    },
  ];
  return (
    <section className="zs-section">
      <div className="zs-inner">
        <div className="zs-heading">
          <h2>How it works</h2>
        </div>
        <ol className="zs-steps">
          {steps.map(({ title, text, art }) => (
            <li key={title}>
              <div className="zs-art" aria-hidden="true">
                {art}
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** A row of covers under a heading, with the rest a click away. */
function Row({
  title,
  detail,
  covers,
  small = false,
}: {
  title: string;
  detail: string;
  covers: ReactNode[];
  // One of a few in a section
  small?: boolean;
}) {
  const [all, setAll] = useState(false);
  const Heading = small ? "h3" : "h2";
  return (
    <div className={small ? "zs-group" : undefined}>
      <div className="zs-heading">
        <Heading>{title}</Heading>
        <p>{detail}</p>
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
      {covers.length > 0 && (
        <ul className="zs-row">{all ? covers : covers.slice(0, ROW)}</ul>
      )}
    </div>
  );
}

function Section({
  ref,
  children,
}: {
  ref?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  return (
    <section ref={ref} className="zs-section" tabIndex={-1}>
      <div className="zs-inner">{children}</div>
    </section>
  );
}

function scrollTo(section: HTMLElement | null) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  section?.focus({ preventScroll: true });
  section?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}

/**
 * The first screen of the zine creator: carry on with a draft, create a new
 * zine, or look back at finished ones. Everything on it is a cover made from
 * this person's own pieces; clicking a new one starts a zine with that cover.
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
  const riffOverlay = useCreationOverlay(riffCreatedPath);
  const fontsLoaded = useFontsLoaded();
  const sources = useMemo<Item[]>(
    () =>
      shelf.sources.map(({ pieceIds, ...rest }) => {
        const pieces = pieceIds.map((id) => shelf.pieces[id]);
        const starts = rest.source.kind === "club" ? clubStart(pieces) : pieces;
        return { ...rest, id: idOf(rest.source), pieces, starts };
      }),
    [shelf]
  );
  // Only what has enough pieces for a new one
  const items = useMemo(
    () => sources.filter(({ pieces }) => pieces.length >= MIN_PIECES),
    [sources]
  );

  // Zines made in this browser. Covers wait for them.
  const [saved, setSaved] = useState<SavedZine[] | null>(null);
  useEffect(() => {
    const read = () => setSaved(listZines(user.id));
    read();
    // They can be changed in another tab
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, [user.id]);
  const covers = useMemo(() => dealCovers(items), [items]);
  const [drafts, past] = useMemo(() => {
    const made = (saved ?? []).map<Dealt & { saved: SavedZine }>((one) => {
      const item = sources.find(({ id }) => id === one.from);
      return item
        ? { item, saved: one }
        : { item: goneItem(one), saved: one, gone: true };
    });
    const finished = (dealt: { saved: SavedZine }) =>
      dealt.saved.zine.finishedAt ?? 0;
    return [
      made.filter((dealt) => !finished(dealt)),
      made.filter(finished).sort((a, b) => finished(b) - finished(a)),
    ];
  }, [saved, sources]);
  const open = useMemo(() => drafts.filter(({ gone }) => !gone), [drafts]);
  // With nothing to make one from, and none being made
  const isEmpty = !items.length && !open.length;

  // ── What can be done with one ──────────────────────────────────────────
  const draftsRef = useRef<HTMLElement>(null);
  const createRef = useRef<HTMLElement>(null);
  const [deleting, setDeleting] = useState<Dealt | null>(null);
  const [failed, setFailed] = useState(false);
  const changed = (kept: boolean) => {
    setFailed(!kept);
    setSaved(listZines(user.id));
  };
  const copy = async ({ item, saved }: Dealt & { saved: SavedZine }) => {
    const kept = await copyZine(
      saved.key,
      zineKey(user.id, item.source, newZineId())
    );
    changed(kept);
    // (once it's there to scroll to)
    if (kept) requestAnimationFrame(() => scrollTo(draftsRef.current));
  };
  const finish = ({ key }: SavedZine, finishedAt?: number) =>
    changed(finishZine(key, finishedAt));
  const menuFor = (dealt: Dealt & { saved: SavedZine }): DropdownItem[] => {
    const { zine } = dealt.saved;
    const remove: DropdownItem = {
      type: "action",
      label: "Delete",
      color: "#DC2626",
      onClick: () => setDeleting(dealt),
    };
    if (dealt.gone) return [remove];
    return [
      { type: "action", label: "Make a copy", onClick: () => copy(dealt) },
      ...(zine.finishedAt
        ? [
            {
              type: "action" as const,
              label: "Move to drafts",
              onClick: () => finish(dealt.saved),
            },
          ]
        : zine.pieceIds.length >= MIN_PIECES
          ? [
              {
                type: "action" as const,
                label: "Mark as finished",
                onClick: () => finish(dealt.saved, Date.now()),
              },
            ]
          : []),
      { type: "divider" },
      remove,
    ];
  };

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
    () => (isEmpty ? samples : dealTop(covers, open)),
    [isEmpty, covers, open, samples]
  );

  const stepCovers = useMemo(
    () => (items.length ? dealSteps(items) : samples),
    [items, samples]
  );

  const card = (dealt: Dealt, width: number) => {
    const inside = (
      <>
        <Cover {...dealt} width={width} fontsLoaded={fontsLoaded} />
        <strong>{titleOf(dealt)}</strong>
        <span>{detailOf(dealt)}</span>
      </>
    );
    return dealt.gone ? (
      <div className="zs-cover">{inside}</div>
    ) : (
      <Link href={hrefOf(dealt)} className="zs-cover">
        {inside}
      </Link>
    );
  };
  const made = (row: (Dealt & { saved: SavedZine })[]) =>
    row.map((dealt) => (
      <li key={dealt.saved.key}>
        {card(dealt, 220)}
        <div className="zs-menu">
          <ThreeDotButton
            variant="light"
            align="right"
            items={menuFor(dealt)}
          />
        </div>
      </li>
    ));
  const fresh = (kind: ZineSource["kind"]) =>
    covers
      .filter(({ item }) => item.source.kind === kind)
      .map((dealt) => <li key={dealt.item.id}>{card(dealt, 160)}</li>);
  const [clubZines, riffZines] = [fresh("club"), fresh("riff")];

  // Ahead of the zines for someone new, and last once they've made one
  const isNew = !drafts.length && !past.length;
  const steps = (
    <Steps covers={saved && stepCovers} fontsLoaded={fontsLoaded} />
  );

  return (
    <div className="zs-page">
      <NavBar
        user={user}
        clubs={clubs}
        currentClub={null}
        showClubDropdown={false}
      />
      <header className="zs-top" style={noiseTileStyle}>
        <div className="zs-inner">
          <div className="zs-pitch">
            <h1
              data-drips="true"
              data-text="Make a zine"
              style={drip("#FFFFFF", "#FFFFFF")}
            >
              Make a zine
            </h1>
            {isEmpty && (
              <p>
                <span>
                  To make your first, start a riff with friends or finish{" "}
                  {written
                    ? count(MIN_PIECES - written, "more piece")
                    : `${MIN_PIECES} pieces`}{" "}
                  of your own.
                </span>
              </p>
            )}
            {saved && !isEmpty && (
              <div className="zs-actions zs-make">
                {open.length || items.length === 1 ? (
                  <PrimaryButton onClick={() => router.push(hrefOf(top[0]))}>
                    {open.length ? "Keep going" : "Get started"}
                  </PrimaryButton>
                ) : (
                  <PrimaryButton onClick={() => scrollTo(createRef.current)}>
                    Choose one below
                  </PrimaryButton>
                )}
              </div>
            )}
            {isEmpty && (
              <div className="zs-actions">
                <PrimaryButton onClick={riffOverlay.open}>
                  Start a riff
                </PrimaryButton>
                <CTAButton disabled={isCreating} onClick={() => createDraft()}>
                  Write something
                </CTAButton>
              </div>
            )}
            <p className="zs-bigger">
              <span>
                You’ll need a computer to make one. Open this page on a bigger
                screen.
              </span>
            </p>
          </div>
          {saved && (
            <div className="zs-fan">
              {top.map((dealt, n) => {
                const cover = (
                  <Cover {...dealt} width={340} fontsLoaded={fontsLoaded} />
                );
                return (
                  <div key={hrefOf(dealt)}>
                    {!isEmpty ? (
                      <Link
                        href={hrefOf(dealt)}
                        className="zs-cover"
                        aria-label={
                          dealt.saved
                            ? `Keep going on ${titleOf(dealt)}`
                            : `Make a zine of ${titleOf(dealt)}`
                        }
                      >
                        {cover}
                        {dealt.saved && n === 0 && <em>Draft</em>}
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

      {drafts.length > 0 && (
        <Section ref={draftsRef}>
          <Row
            title={drafts.length === 1 ? "Your draft" : "Your drafts"}
            detail="Saved in this browser as you go."
            covers={made(drafts)}
          />
        </Section>
      )}
      {isNew && steps}
      {saved && items.length > 0 && (
        <Section ref={createRef}>
          <div className="zs-heading">
            <h2>Create a new zine</h2>
          </div>
          {clubZines.length > 0 && (
            <Row
              small
              title={clubZines.length === 1 ? "Your club" : "Your clubs"}
              detail="A piece from each writer to start with."
              covers={clubZines}
            />
          )}
          {riffZines.length > 0 && (
            <Row
              small
              title={riffZines.length === 1 ? "Your riff" : "Your riffs"}
              detail="Everyone’s pieces, in the order they came in."
              covers={riffZines}
            />
          )}
          <Row
            small
            title="Your writing"
            detail={
              written < MIN_PIECES
                ? `You’ve finished ${count(written, "piece")}. Finish ${MIN_PIECES - written} more to make one.`
                : "Pick from everything you’ve finished."
            }
            covers={fresh("mine")}
          />
        </Section>
      )}
      {past.length > 0 && (
        <Section>
          <Row
            title="Past zines"
            detail="The ones you’ve finished."
            covers={made(past)}
          />
        </Section>
      )}
      {!isNew && steps}

      {deleting && (
        <Modal
          isOpen
          onClose={() => setDeleting(null)}
          title="Delete zine?"
          size="sm"
          footer={
            <DestructiveButton
              size="lg"
              style={{ width: "100%" }}
              onClick={() => {
                removeZine(deleting.saved!.key);
                setDeleting(null);
                changed(true);
              }}
            >
              Delete
            </DestructiveButton>
          }
        >
          <p className="zs-confirm">
            Are you sure you want to delete <b>{titleOf(deleting)}</b>? This
            can’t be undone. The pieces in it stay on Riff.
          </p>
        </Modal>
      )}
      {failed && (
        <Toast
          type="error"
          message="Your browser didn’t have room to save that."
          onDismiss={() => setFailed(false)}
        />
      )}
      <CreateRiffOverlay
        isOpen={riffOverlay.isOpen}
        onClose={riffOverlay.close}
        onCreated={riffOverlay.onCreated}
      />
    </div>
  );
}
