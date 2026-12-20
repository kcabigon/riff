"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import { createRewindAudio } from "./rewind-audio";
import { setupDecks } from "./deck";
import { PreviewContext, usePreviewWindow } from "./usePreviewWindow";
import { setupSnapping } from "./snap";
import s from "./rewind.module.css";

export default function Player({ children }: { children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const previews = usePreviewWindow(root);
  const audio = useRef<ReturnType<typeof createRewindAudio>>(null);
  const position = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [available, setAvailable] = useState(true);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    const scope = root.current!;
    const header = scope.querySelector("header")!;
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: scope,
        start: "top top",
        end: "bottom bottom",
        onUpdate: ({ progress }) => {
          header.style.setProperty("--position", String(progress));
          position.current = progress;
          audio.current?.setProgress(progress);
        },
      });
      media.add(
        "(prefers-reduced-motion: no-preference)",
        () => {
          const intro = {
            trigger: "#intro",
            start: "top top",
            end: "bottom top",
            scrub: true,
          };
          gsap.to("[data-hub]", {
            rotation: -540,
            transformOrigin: "center center",
            ease: "none",
            scrollTrigger: intro,
          });
          gsap.to("[data-tape]", {
            rotation: 14,
            yPercent: 20,
            ease: "none",
            scrollTrigger: intro,
          });
          gsap.to("[data-title]", {
            yPercent: -34,
            ease: "none",
            scrollTrigger: intro,
          });
          scope.querySelectorAll<HTMLElement>("[data-disc]").forEach((disc) =>
            gsap.fromTo(
              disc,
              { rotation: -120 },
              {
                rotation: 120,
                ease: "none",
                scrollTrigger: {
                  trigger: disc.parentElement,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: true,
                },
              }
            )
          );
          return setupDecks(scope);
        },
        scope
      );
    }, scope);
    const removeSnapping = setupSnapping(scope);
    // The tracks use dvh. Even a small change in browser chrome shifts
    // every subsequent card, below ScrollTrigger's mobile resize threshold.
    const layout = new ResizeObserver(() => ScrollTrigger.refresh(true));
    layout.observe(scope);
    document.fonts.ready.then(() => {
      if (root.current) ScrollTrigger.refresh();
    });
    return () => {
      layout.disconnect();
      removeSnapping();
      media.revert();
      ctx.revert();
      audio.current?.dispose();
      audio.current = null;
    };
  }, []);
  function toggle() {
    if (playing) {
      audio.current?.dispose();
      audio.current = null;
      setPlaying(false);
      return;
    }
    const song = createRewindAudio(position.current);
    if (!song) {
      setAvailable(false);
      return;
    }
    audio.current = song;
    setPlaying(true);
  }
  return (
    <main ref={root} className={s.root}>
      <header className={s.header}>
        <a href="#intro" className={s.logo} aria-label="Riff, back to start">
          <Image
            src="/images/landing/riff_logo.svg"
            alt="Riff"
            width={30}
            height={28}
            priority
          />
          <span>Riff</span>
        </a>
        <nav>
          <a href="#year">The year</a>
          <a href="#mix">Tracks</a>
          <a href="#credits">Awards</a>
        </nav>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={playing}
          disabled={!available}
        >
          <span className={s.levels} aria-hidden>
            {[6, 14, 20, 10, 16, 8].map((h, i) => (
              <i
                key={h}
                style={{ height: h, animationDelay: `-${0.21 * i}s` }}
              />
            ))}
          </span>
          {available ? (playing ? "Sound on" : "Sound off") : "No audio"}
        </button>
      </header>
      <PreviewContext.Provider value={previews}>
        {children}
      </PreviewContext.Provider>
    </main>
  );
}
