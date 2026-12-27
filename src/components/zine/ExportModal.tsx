"use client";

import { useState } from "react";
import Modal from "@/components/shared/Modal";
import PrimaryButton from "@/components/PrimaryButton";
import type { ZineFacts } from "./ZinePages";
import { MAX_PAGES, MAX_STAPLED } from "./sheet";

// Give up waiting on a photo after this long and say so
const PHOTO_WAIT_MS = 15000;

/** Waits for every photo on the pages; false if one didn't make it. */
async function photosReady(): Promise<boolean> {
  const photos = [
    ...document.querySelectorAll<HTMLImageElement>(".zn-page img"),
  ];
  const loads = photos.map((img) => {
    // Some wait to be scrolled to, which never happens on paper
    img.loading = "eager";
    return img.decode().then(
      () => true,
      () => false
    );
  });
  const late = new Promise<boolean[]>((resolve) =>
    window.setTimeout(() => resolve([false]), PHOTO_WAIT_MS)
  );
  return (await Promise.race([Promise.all(loads), late])).every(Boolean);
}

/** Chrome, Edge and the like; others don't keep to the page's size. */
const canSavePdf = () =>
  /\b(Chrome|HeadlessChrome|Edg)\//.test(navigator.userAgent);

export default function ExportModal({
  isOpen,
  onClose,
  name,
  facts,
}: {
  isOpen: boolean;
  onClose: () => void;
  // What the PDF is called
  name: string;
  facts: ZineFacts;
}) {
  const [waiting, setWaiting] = useState(false);
  const [photosFailed, setPhotosFailed] = useState(false);
  const { pageCount } = facts;

  const save = async () => {
    setWaiting(true);
    const ready = await photosReady();
    setWaiting(false);
    if (!ready && !photosFailed) {
      setPhotosFailed(true);
      return;
    }
    // The browser names the PDF after the page
    const title = document.title;
    document.title = name;
    window.addEventListener(
      "afterprint",
      () => {
        document.title = title;
      },
      { once: true }
    );
    window.print();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Save the PDF" size="lg">
      <div className="zn-export">
        {isOpen && !canSavePdf() && (
          <p className="zn-warn" style={{ marginBottom: 24 }}>
            Open this page in Chrome or Edge to save the PDF. This browser may
            change the page size or drop the colors. Your zine is saved in this
            browser, so you’d need to make it again there.
          </p>
        )}
        {pageCount > MAX_PAGES ? (
          <p className="zn-warn" style={{ marginBottom: 24 }}>
            At {pageCount} pages this is longer than the {MAX_PAGES} MagCloud
            prints. Take out some pieces or make the text smaller.
          </p>
        ) : (
          <p style={{ margin: "0 0 24px", lineHeight: 1.5 }}>
            {pageCount} pages at MagCloud’s Magazine size.{" "}
            {pageCount > MAX_STAPLED
              ? "That’s too many to staple, so choose perfect binding."
              : "Saddle stitch (stapled) works at this length."}
            {facts.soft.length > 0 &&
              ` ${facts.soft.length === 1 ? "One photo" : `${facts.soft.length} photos`} may print soft; they’re listed beside your pages.`}
          </p>
        )}
        <ol className="zn-steps">
          <li>
            In the print window, set the destination to <b>Save as PDF</b>.
            Leave the other settings alone.
          </li>
          <li>
            On{" "}
            <a
              href="https://www.magcloud.com/formats/details/magazine"
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: "underline" }}
            >
              MagCloud
            </a>
            , start a Magazine and upload the PDF.
          </li>
          <li>
            If you choose perfect binding, pick a spine color to match your
            cover. Then check MagCloud’s preview before you order.
          </li>
        </ol>
        {(photosFailed || facts.missing.length > 0) && (
          <p className="zn-warn" style={{ marginBottom: 24 }}>
            Some photos didn’t load. Reload the page to try again, or save
            without them.
          </p>
        )}
        <PrimaryButton
          onClick={save}
          loading={waiting}
          disabled={pageCount > MAX_PAGES}
        >
          {waiting ? "Loading photos…" : "Save as PDF"}
        </PrimaryButton>
      </div>
    </Modal>
  );
}
