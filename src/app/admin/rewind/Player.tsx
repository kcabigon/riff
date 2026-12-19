"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  createWrappedAudio,
  type WrappedAudio,
} from "@/components/wrapped/wrapped-audio";
import RiffMark from "@/components/shared/RiffMark";
import s from "./rewind.module.css";

export default function Player({ children }: { children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const audio = useRef<WrappedAudio | null>(null);
  const [playing, setPlaying] = useState(false);
  const [available, setAvailable] = useState(true);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    const scope = root.current!;
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: scope,
        start: "top top",
        end: "bottom bottom",
        onUpdate: ({ progress }) => {
          scope.style.setProperty("--position", String(progress));
          audio.current?.setScene(0.28 + progress * 0.72);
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
          // The aperture opens on entry, holds for reading, then closes on exit (MWG 121).
          scope
            .querySelectorAll<HTMLElement>("[data-media]")
            .forEach((frame) => {
              const timeline = gsap.timeline({
                scrollTrigger: {
                  trigger: frame,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: true,
                },
              });
              timeline
                .fromTo(
                  frame,
                  { clipPath: "inset(0 16%)" },
                  {
                    clipPath: "inset(0 0%)",
                    ease: "power2.out",
                    duration: 0.28,
                  }
                )
                .to(
                  frame,
                  {
                    clipPath: "inset(0 16%)",
                    duration: 0.26,
                    ease: "power2.in",
                  },
                  0.74
                )
                .fromTo(
                  frame.firstElementChild,
                  { yPercent: -4 },
                  { yPercent: 4, ease: "none", duration: 1 },
                  0
                );
              gsap.fromTo(
                frame.querySelector("[data-after]"),
                { clipPath: "inset(0 100% 0 0)" },
                {
                  clipPath: "inset(0 0% 0 0)",
                  ease: "power2.inOut",
                  duration: 0.55,
                  scrollTrigger: {
                    trigger: frame,
                    start: "center 54%",
                    toggleActions: "play none none reverse",
                  },
                }
              );
            });
        },
        scope
      );
    }, scope);
    const refresh = () => ScrollTrigger.refresh();
    document.fonts.ready.then(() => {
      if (root.current) refresh();
    });
    return () => {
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
    const song = createWrappedAudio();
    if (!song) {
      setAvailable(false);
      return;
    }
    audio.current = song;
    song.wake();
    song.setScene(0.42);
    setPlaying(true);
  }
  return (
    <main ref={root} className={s.root}>
      <header className={s.header}>
        <a href="#intro" className={s.logo} aria-label="Riff, back to start">
          <RiffMark width={30} />
          Riff
        </a>
        <nav>
          <a href="#year">The year</a>
          <a href="#mix">Tracks</a>
          <a href="#archive">PRs</a>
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
      {children}
    </main>
  );
}
