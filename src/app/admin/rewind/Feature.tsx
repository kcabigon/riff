"use client";
import Image from "next/image";
import { useRef, useState } from "react";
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
  const [second, setSecond] = useState(false);
  const path = "/admin/rewind/media/";

  const frame = (after: boolean) => (
    <picture>
      <source
        media="(max-width: 700px) and (orientation: portrait)"
        srcSet={path + "mobile" + slug + (after ? "-2" : "") + ".webp"}
      />
      <Image
        unoptimized
        loading="lazy"
        onLoad={(event) => event.currentTarget.setAttribute("data-ready", "")}
        onError={(event) => event.currentTarget.setAttribute("data-failed", "")}
        src={path + slug + (after ? "-2" : "") + ".webp"}
        alt={title + (after ? ", second frame" : "")}
        width={1600}
        height={1200}
      />
    </picture>
  );
  return (
    <>
      <button
        className={s.media}
        data-media=""
        aria-label={`Enlarge ${title}`}
        onClick={(event) => {
          const target = event.target;
          setSecond(
            target instanceof Element && Boolean(target.closest("[data-after]"))
          );
          dialog.current?.showModal();
        }}
      >
        <span>
          {frame(false)}
          <span data-after="">{frame(true)}</span>
        </span>
        <b aria-hidden>↗</b>
      </button>
      <dialog
        ref={dialog}
        className={s.zoom}
        aria-label={title}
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
            {frame(second)}
          </button>
        </div>
      </dialog>
    </>
  );
}
