"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  createWrappedAudio,
  type WrappedAudio,
} from "@/components/wrapped/wrapped-audio";
import Image from "next/image";
import { setupSnapping } from "./snap";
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
          // MWG 042. Each incoming card waits one position behind the one
          // being lifted. The parent stays in normal flow as a native snap target.
          scope
            .querySelectorAll<HTMLElement>("[data-card]")
            .forEach((card, i) => {
              const track = card.parentElement!;
              const frame = card.querySelector<HTMLElement>("[data-media]")!;
              const timeline = gsap.timeline({
                scrollTrigger: {
                  trigger: track,
                  onRefresh: () =>
                    card.toggleAttribute(
                      "data-tall",
                      track.offsetHeight > innerHeight + 2
                    ),
                  start: "top bottom",
                  end: "bottom top",
                  scrub: true,
                  invalidateOnRefresh: true,
                },
              });
              timeline
                .fromTo(
                  card,
                  {
                    y: () =>
                      track.previousElementSibling
                        ? -track.offsetHeight * 0.945
                        : 0,
                    scale: 0.92,
                    rotation: i % 2 ? 2 : -2,
                    opacity: track.previousElementSibling ? 1 : 0,
                  },
                  {
                    y: 0,
                    scale: 1,
                    rotation: 0,
                    opacity: 1,
                    ease: "none",
                    duration: 1,
                  }
                )
                .to(card, {
                  yPercent: -24,
                  rotation: i % 2 ? -12 : 12,
                  scale: 1.04,
                  ease: "power1.in",
                  duration: 1,
                });
              gsap.fromTo(
                frame.querySelector("[data-after]"),
                { clipPath: "inset(0 100% 0 0)" },
                {
                  clipPath: "inset(0 0% 0 0)",
                  ease: "power2.inOut",
                  delay: 0.5,
                  duration: 0.55,
                  scrollTrigger: {
                    trigger: track,
                    start: "top 10%",
                    toggleActions: "play none none reverse",
                  },
                }
              );
            });
        },
        scope
      );
    }, scope);
    // A clipped second frame can be skipped by native lazy loading. Start
    // both downloads one track early, using the stable article bounds.
    const preload = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target
            .querySelectorAll<HTMLImageElement>("[data-media] img")
            .forEach((image) => {
              image.loading = "eager";
            });
          preload.unobserve(entry.target);
        }
      },
      { rootMargin: "100% 0px" }
    );
    scope
      .querySelectorAll("article")
      .forEach((track) => preload.observe(track));
    const removeSnapping = setupSnapping(scope);
    const refresh = () => ScrollTrigger.refresh();
    document.fonts.ready.then(() => {
      if (root.current) refresh();
    });
    return () => {
      preload.disconnect();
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
          <Image
            src="/images/landing/riff_logo.svg"
            alt="Riff"
            width={55}
            height={36}
            priority
          />
          <span>Riff</span>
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
