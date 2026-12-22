"use client";

import { useLayoutEffect } from "react";
import type { CSSProperties } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MotionConfig, useReducedMotion } from "framer-motion";
import CloseButton from "@/components/CloseButton";
import CTAButton from "@/components/CTAButton";
import NoiseBackground from "@/components/NoiseBackground";
import { useDraftCreation } from "@/hooks/useDraftCreation";
import {
  clubCreatedPath,
  riffCreatedPath,
  useCreationOverlay,
} from "@/hooks/useCreationOverlay";
import { markHomeStale } from "@/lib/home-refresh";
import PieceStory from "./PieceStory";
import RiffStory from "./RiffStory";
import ClubStory from "./ClubStory";
import { isPathId, pathInfo, PATHS, type Friend, type PathId } from "./content";
import styles from "./explore.module.css";

// Only signed-in visitors can create, so guests never download these
const CreateRiffOverlay = dynamic(
  () => import("@/components/riffs/CreateRiffOverlay")
);
const CreateClubOverlay = dynamic(
  () => import("@/components/clubs/CreateClubOverlay")
);

// The part of the browser's Navigation API used here; TypeScript's own DOM
// types don't have it yet. It lists only pages on this site.
interface RiffHistory {
  currentEntry: { index: number } | null;
  entries: () => { url: string | null }[];
}

const GUEST: Friend = { id: "you", name: "You", avatarUrl: null };

// Each story ends by opening the next one: one piece, one riff, one club
const ENDINGS: Record<
  PathId,
  { line: string; next: PathId; nextLine: string }
> = {
  piece: {
    line: "So, what’s on your mind?",
    next: "riff",
    nextLine: "What if they all wrote one too?",
  },
  riff: {
    line: "Who do you want to riff with?",
    next: "club",
    nextLine: "What if you never stopped?",
  },
  club: {
    line: "Somebody has to say “let’s riff.”",
    next: "piece",
    nextLine: "Rather start with just one piece?",
  },
};

export default function ExplorePage({
  viewer,
  userId,
}: {
  viewer: Friend | null;
  userId?: string;
}) {
  const router = useRouter();
  const param = useSearchParams().get("path");
  const path = isPathId(param) ? param : null;
  const reduceMotion = useReducedMotion();
  const riffOverlay = useCreationOverlay(riffCreatedPath);
  const clubOverlay = useCreationOverlay(clubCreatedPath);
  // So Home includes what they made here when they go back to it
  const refreshHome = () => {
    if (userId) markHomeStale(userId);
  };
  const { createDraft, isCreating } = useDraftCreation(refreshHome);

  // Each path is its own screen, so it always opens at the top
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [path]);

  const choose = (id: PathId) => {
    if (id === path) {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      return;
    }
    // Before the next story mounts, or it opens on its last step
    window.scrollTo({ top: 0, behavior: "instant" });
    window.history.pushState(null, "", `/explore?path=${id}`);
  };

  const backToChoices = () => window.history.pushState(null, "", "/explore");

  // Back to wherever they came from in Riff. Picking paths adds history too,
  // so skip past those; with nothing in Riff behind them, go Home.
  const leave = () => {
    const home = viewer ? "/home" : "/";
    const { navigation } = window as Window & { navigation?: RiffHistory };
    if (!navigation) {
      router.push(home);
      return;
    }
    const now = navigation.currentEntry?.index ?? 0;
    const before = navigation
      .entries()
      .slice(0, now)
      .findLastIndex((e) => e.url && new URL(e.url).pathname !== "/explore");
    if (before === -1) router.push(home);
    else window.history.go(before - now);
  };

  const start = (id: PathId) => {
    if (!viewer) router.push("/login");
    else if (id === "piece") createDraft();
    else if (id === "riff") riffOverlay.open();
    else clubOverlay.open();
  };

  const info = path && pathInfo(path);
  const ending = path && ENDINGS[path];

  return (
    <MotionConfig reducedMotion="user">
      <main className={styles.page}>
        {!path && (
          <section className={styles.intro}>
            <Link
              href={viewer ? "/home" : "/"}
              className={styles.logo}
              aria-label={viewer ? "Back to Home" : "Riff"}
            >
              <Image
                src="/images/riff_wordmark_white_outline.svg"
                alt=""
                width={72}
                height={46}
                priority
              />
            </Link>
            <h1 className="sr-only">Explore Riff</h1>
            <div className={styles.close}>
              <CloseButton onClick={leave} />
            </div>
            <div className={styles.choices}>
              {PATHS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={styles.choice}
                  style={{ "--accent": p.accent } as CSSProperties}
                  onClick={() => choose(p.id)}
                >
                  <span className={styles.intention}>“{p.intention}”</span>
                  <span className={styles.art} data-path={p.id} aria-hidden>
                    {p.covers.map((src, i) => (
                      <span
                        key={src}
                        style={
                          {
                            "--turn": i - (p.covers.length - 1) / 2,
                          } as CSSProperties
                        }
                      >
                        <Image src={src} alt="" fill sizes="280px" />
                      </span>
                    ))}
                  </span>
                  <span className={styles.name}>
                    {p.name} <span aria-hidden>→</span>
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className={styles.unsure}
              onClick={() => choose("riff")}
            >
              Not sure? Start with a riff. It’s the whole idea.
            </button>
          </section>
        )}

        {path && info && ending && (
          <div className={styles.story}>
            <nav className={styles.bar} aria-label="Explore">
              <Link
                href={viewer ? "/home" : "/"}
                aria-label={viewer ? "Back to Home" : "Riff"}
              >
                <Image
                  src="/images/landing/riff_logo.svg"
                  alt=""
                  width={39}
                  height={36}
                />
              </Link>
              <div>
                {PATHS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-current={p.id === path ? "true" : undefined}
                    style={{ "--accent": p.accent } as CSSProperties}
                    onClick={() => choose(p.id)}
                  >
                    {p.tab}
                  </button>
                ))}
              </div>
              <CTAButton
                className={styles.barCta}
                accentColor={info.accent}
                loading={isCreating}
                onClick={() => start(path)}
                style={{
                  padding: "8px 16px",
                  fontSize: "14px",
                  boxShadow: `4px 4px 0 0 ${info.accent}`,
                }}
              >
                {info.cta}
              </CTAButton>
              <div className={styles.close}>
                <CloseButton onClick={backToChoices} />
              </div>
            </nav>

            {path === "piece" && <PieceStory />}
            {path === "riff" && <RiffStory viewer={viewer ?? GUEST} />}
            {path === "club" && <ClubStory />}

            <section className={styles.ending}>
              <NoiseBackground style={{ opacity: 0.12 }} />
              <h2>{ending.line}</h2>
              <CTAButton
                accentColor={info.accent}
                loading={isCreating}
                onClick={() => start(path)}
                style={{ padding: "16px 48px" }}
              >
                {info.cta}
              </CTAButton>
              <button
                type="button"
                className={styles.next}
                onClick={() => choose(ending.next)}
              >
                {ending.nextLine} <span aria-hidden>→</span>
              </button>
            </section>
          </div>
        )}
      </main>

      {viewer && riffOverlay.isOpen && (
        <CreateRiffOverlay
          isOpen
          onClose={riffOverlay.close}
          onCreated={(id) => {
            refreshHome();
            riffOverlay.onCreated(id);
          }}
        />
      )}
      {viewer && clubOverlay.isOpen && (
        <CreateClubOverlay
          isOpen
          onClose={clubOverlay.close}
          onCreated={(id) => {
            refreshHome();
            clubOverlay.onCreated(id);
          }}
        />
      )}
    </MotionConfig>
  );
}
