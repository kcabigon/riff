"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import CloseButton from "@/components/CloseButton";
import s from "./rewind.module.css";

export default function Feature({
  slug,
  title,
}: {
  slug: string;
  title: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [second, setSecond] = useState(false);
  const [nearby, setNearby] = useState(false);
  // The whole deck looks visible to native lazy loading. Use the untransformed
  // snap targets so only the current and adjacent tracks request both frames.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNearby(true);
        observer.disconnect();
      },
      { rootMargin: "95% 0px" }
    );
    observer.observe(dialog.current!.closest("article")!);
    return () => observer.disconnect();
  }, []);

  const frame = (after: boolean) =>
    nearby ? (
      <Frame
        file={slug + (after ? "-2" : "")}
        alt={title + (after ? ", second frame" : "")}
      />
    ) : (
      <picture />
    );
  return (
    <>
      <button
        className={s.media}
        data-media={slug}
        aria-label={`Enlarge ${title}`}
        onClick={(event) => {
          setSecond(event.currentTarget.hasAttribute("data-second"));
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <span data-before="">{frame(false)}</span>
        <span data-after="">
          {frame(true)}
          <span data-effects="" aria-hidden="true" />
        </span>
        <b aria-hidden>↗</b>
      </button>
      <dialog
        ref={dialog}
        className={s.zoom}
        aria-label={title}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <div>
          <div>
            <button onClick={() => setSecond(!second)}>
              Frame {second ? "2" : "1"} / 2　⇄
            </button>
            <CloseButton onClick={() => dialog.current?.close()} />
          </div>
          <button onClick={() => setSecond(!second)} aria-label="Switch frame">
            {open && frame(second)}
          </button>
        </div>
      </dialog>
    </>
  );
}

function Frame({ file, alt }: { file: string; alt: string }) {
  // A transient session lookup failure can interrupt a private image request.
  // Retry once through the same protected route before showing the fallback.
  const [attempt, setAttempt] = useState<"initial" | "waiting" | "retry">(
    "initial"
  );
  useEffect(() => {
    if (attempt !== "waiting") return;
    const timer = window.setTimeout(() => setAttempt("retry"), 1000);
    return () => window.clearTimeout(timer);
  }, [attempt]);
  const path = "/admin/rewind/media/";
  const src = file + ".webp" + (attempt === "retry" ? "?retry=1" : "");
  return (
    <picture key={src}>
      <source
        media="(max-width: 700px) and (orientation: portrait)"
        srcSet={path + "mobile" + src}
      />
      <Image
        unoptimized
        loading="eager"
        onLoad={({ currentTarget }) => {
          currentTarget.setAttribute("data-ready", "");
          currentTarget.dispatchEvent(
            new Event("frameready", { bubbles: true })
          );
        }}
        onError={(event) => {
          if (attempt === "retry")
            event.currentTarget.setAttribute("data-failed", "");
          else setAttempt("waiting");
        }}
        src={path + src}
        alt={alt}
        width={1600}
        height={1200}
      />
    </picture>
  );
}
