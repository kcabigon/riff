"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import BackButton from "@/components/BackButton";
import PrimaryButton from "@/components/PrimaryButton";
import type { PrintedPiece } from "@/components/magazine/book/parts";
import { convertHeicToJpeg } from "@/lib/convert-heic";
import "@/app/write/[pieceId]/editor.css";
import "@/components/magazine/book/book.css";
import "./zine.css";
import ExportModal from "./ExportModal";
import SmallScreen from "./SmallScreen";
import ZinePages, { type ZineFacts } from "./ZinePages";
import ZinePanel from "./ZinePanel";
import ZinePicker from "./ZinePicker";
import { allPhotos, gridPhotos, clubStart, takesOnePhoto } from "./covers";
import {
  loadCoverPhoto,
  loadZine,
  newZine,
  newZineId,
  saveCoverPhoto,
  removeZine,
  saveZine,
  zineKey,
} from "./store";
import {
  MIN_PIECES,
  PIECES_AT_ONCE,
  sourcePath,
  type Look,
  type Selection,
  type Zine,
  type ZinePieceContent,
  type ZineSource,
  type ZineSourceInfo,
} from "./types";

/** What's picked to start with. */
function firstPick(source: ZineSource, info: ZineSourceInfo): string[] {
  // Your own archive is yours to choose from; a riff is printed whole
  if (source.kind === "mine") return [];
  if (source.kind === "riff") return info.pieces.map((p) => p.id);
  // A club starts with everyone's newest piece (they're listed newest first)
  return clubStart(info.pieces).map((p) => p.id);
}

/**
 * Making a zine: pick the pieces, then change what looks off on pages that
 * are already laid out, and save them as a PDF for the printer.
 */
export default function ZineCreator({
  userId,
  source,
  info,
  look,
}: {
  userId: string;
  source: ZineSource;
  info: ZineSourceInfo;
  // The cover it was started from, on the first screen
  look: Look | null;
}) {
  const router = useRouter();
  // The one in the address, or else this starts another
  const params = useSearchParams();
  const [id] = useState(() => params.get("zine") ?? newZineId());
  const key = zineKey(userId, source, id);
  const [zine, setZine] = useState<Zine | null>(null);
  const [picking, setPicking] = useState(true);
  const [picked, setPicked] = useState<string[]>(() => firstPick(source, info));
  const [selection, setSelection] = useState<Selection>({ kind: "cover" });
  const [facts, setFacts] = useState<ZineFacts | null>(null);
  const [exporting, setExporting] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  // ── The zine kept in this browser ──────────────────────────────────────
  const save = useCallback(
    (zine: Zine) => {
      const kept = saveZine(key, zine);
      // Reloading, or coming back to this page, finds the same one
      const address = `${window.location.pathname}?zine=${id}`;
      if (kept && !window.location.href.endsWith(address)) {
        window.history.replaceState(null, "", address);
      }
      return kept;
    },
    [key, id]
  );
  useEffect(() => {
    const saved = loadZine(key);
    if (!saved) return;
    // Pieces can have gone since (deleted, or a club left)
    const pieceIds = saved.pieceIds.filter((id) =>
      info.pieces.some((p) => p.id === id)
    );
    if (!pieceIds.length) return;
    setZine({ ...saved, pieceIds });
    setPicked(pieceIds);
    // (with too few left, it's back to picking)
    setPicking(pieceIds.length < MIN_PIECES);
  }, [key, info]);
  useEffect(() => {
    if (!zine) return;
    const { cover } = zine;
    // (its photos are known once the pages are laid out)
    const shown = facts
      ? gridPhotos(
          cover,
          cover.style,
          zine.pieceIds.flatMap(
            (id) => info.pieces.find((p) => p.id === id) ?? []
          ),
          facts.photos,
          info.banner
        )
      : zine.shown;
    setUnsaved(!save({ ...zine, shown }));
  }, [save, zine, facts, info]);
  const change = useCallback(
    (edit: (zine: Zine) => Zine) => setZine((z) => (z ? edit(z) : z)),
    []
  );

  // ── The cover's own photo ──────────────────────────────────────────────
  const [ownPhoto, setOwnPhoto] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const usesOwnPhoto = zine?.cover.photo === "own";
  const showOwnPhoto = useCallback((photo: Blob) => {
    setOwnPhoto((before) => {
      if (before) URL.revokeObjectURL(before);
      return URL.createObjectURL(photo);
    });
  }, []);
  useEffect(() => {
    if (!usesOwnPhoto || ownPhoto) return;
    let cancelled = false;
    loadCoverPhoto(key)
      .then((photo) => {
        if (photo && !cancelled) showOwnPhoto(photo);
      })
      .catch(() => {
        // Without it the cover goes back to a block of color
      });
    return () => {
      cancelled = true;
    };
  }, [key, usesOwnPhoto, ownPhoto, showOwnPhoto]);
  const pickOwnPhoto = async (file: File) => {
    setCoverError(null);
    try {
      const photo = await convertHeicToJpeg(file);
      // (throws if it isn't a photo this browser can show)
      (await createImageBitmap(photo)).close();
      showOwnPhoto(photo);
      change((z) => ({
        ...z,
        cover: {
          ...z.cover,
          photo: "own",
          focus: { ...z.cover.focus, own: [50, 50] },
          style: takesOnePhoto(z.cover.style) ? z.cover.style : "photo",
        },
      }));
      await saveCoverPhoto(key, photo).catch(() =>
        setCoverError(
          "This photo couldn’t be kept in your browser. It’s on the cover until you close this page."
        )
      );
    } catch {
      setCoverError("That file couldn’t be opened. Try a JPEG or PNG.");
    }
  };
  const coverPhoto =
    zine?.cover.photo === "own" ? ownPhoto : (zine?.cover.photo ?? null);

  // ── The writing of the pieces picked ───────────────────────────────────
  const [writing, setWriting] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const asked = useRef(new Set<string>());
  const pieceIds = zine?.pieceIds;
  const load = useCallback(
    async (ids: string[]) => {
      const wanted = ids.filter((id) => !asked.current.has(id));
      if (!wanted.length) return;
      wanted.forEach((id) => asked.current.add(id));
      setFailed(false);
      try {
        const pieces: ZinePieceContent[] = [];
        for (let at = 0; at < wanted.length; at += PIECES_AT_ONCE) {
          const res = await fetch("/api/zine/pieces", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              source: sourcePath(source),
              ids: wanted.slice(at, at + PIECES_AT_ONCE),
            }),
          });
          if (!res.ok) throw new Error("Failed to load pieces");
          pieces.push(
            ...((await res.json()) as { pieces: ZinePieceContent[] }).pieces
          );
        }
        setWriting((before) => ({
          ...before,
          // (one that can't be read any more comes back missing)
          ...Object.fromEntries(wanted.map((id) => [id, ""])),
          ...Object.fromEntries(pieces.map((p) => [p.id, p.currentContent])),
        }));
      } catch {
        wanted.forEach((id) => asked.current.delete(id));
        setFailed(true);
      }
    },
    [source]
  );
  useEffect(() => {
    if (!picking && pieceIds) load(pieceIds);
  }, [picking, pieceIds, load]);

  const ready = !!pieceIds?.every((id) => id in writing);
  const pieces = useMemo<PrintedPiece[]>(() => {
    if (!pieceIds) return [];
    const byId = new Map(info.pieces.map((p) => [p.id, p]));
    return pieceIds.flatMap((id) => {
      const piece = byId.get(id);
      return piece && writing[id]
        ? [
            {
              id,
              title: piece.title,
              subtitle: piece.subtitle,
              coverImage: piece.coverImage,
              readLengthMin: piece.readLengthMin,
              author: piece.author,
              content: writing[id],
            },
          ]
        : [];
    });
  }, [pieceIds, info.pieces, writing]);

  // A cover photo goes when its piece does, or gets another photo: Riff
  // deletes the old one
  const photo = zine?.cover.photo;
  useEffect(() => {
    if (!photo || photo === "own" || photo === info.banner) return;
    if (!facts || !ready) return;
    const photos = allPhotos(pieces, facts.photos);
    if (photos.includes(photo)) return;
    change((z) => ({ ...z, cover: { ...z.cover, photo: photos[0] ?? null } }));
  }, [photo, info.banner, facts, ready, pieces, change]);

  // Someone who leaves while picking finds their pieces picked when they're
  // back. (Changes to a zine that's laid out wait until it's laid out again.)
  const pick = (ids: string[]) => {
    setPicked(ids);
    if (zine && zine.pieceIds.length >= MIN_PIECES) return;
    if (ids.length) {
      save(zine ? { ...zine, pieceIds: ids } : newZine(info, ids, look));
    } else removeZine(key);
  };

  const make = () => {
    setZine((z) => {
      if (!z) return newZine(info, picked, look);
      // Pieces already in keep their order; new ones go at the end
      const kept = z.pieceIds.filter((id) => picked.includes(id));
      return {
        ...z,
        pieceIds: [...kept, ...picked.filter((id) => !kept.includes(id))],
      };
    });
    // A new zine starts on its cover; one that's been changed, at its contents
    setSelection({ kind: zine ? "zine" : "cover" });
    setPicking(false);
  };

  const missing = MIN_PIECES - picked.length;

  return (
    <>
      <SmallScreen />
      <div className="zn-app">
        <header className="zn-bar">
          {picking && zine && zine.pieceIds.length >= MIN_PIECES ? (
            <BackButton onClick={() => setPicking(false)} size={24} />
          ) : (
            <BackButton href="/zine" size={24} />
          )}
          <h1>{picking ? "Pick the pieces" : zine?.cover.name || "Zine"}</h1>
          {picking ? (
            <PrimaryButton size="sm" disabled={missing > 0} onClick={make}>
              {missing > 0
                ? `Pick ${missing} more`
                : `Lay out ${picked.length} pieces`}
            </PrimaryButton>
          ) : (
            <>
              {facts && <span>{facts.pageCount} pages</span>}
              <PrimaryButton
                size="sm"
                disabled={!facts || !ready}
                onClick={() => setExporting(true)}
              >
                Save the PDF
              </PrimaryButton>
            </>
          )}
        </header>
        {unsaved && (
          <p className="zn-warn">
            Your browser isn’t letting Riff save this zine. Save the PDF before
            you close this page.
          </p>
        )}
        {picking ? (
          <div className="zn-pick">
            <div className="zn-pick-inner">
              <p>A zine needs at least {MIN_PIECES} pieces.</p>
              <ZinePicker
                pieces={info.pieces}
                byWriter={source.kind === "club"}
                picked={picked}
                onPick={pick}
              />
            </div>
          </div>
        ) : (
          <div className="zn-body">
            {zine && ready && pieces.length > 0 ? (
              <>
                <ZinePages
                  pieces={pieces}
                  zine={zine}
                  coverPhoto={coverPhoto}
                  banner={info.banner}
                  selection={selection}
                  onSelect={setSelection}
                  onFacts={setFacts}
                />
                <ZinePanel
                  zine={zine}
                  pieces={pieces}
                  facts={facts}
                  coverPhoto={coverPhoto}
                  banner={info.banner}
                  coverError={coverError}
                  selection={selection}
                  onSelect={setSelection}
                  onChange={change}
                  onOwnPhoto={pickOwnPhoto}
                  onPickPieces={() => {
                    setPicked(zine.pieceIds);
                    // (these pages are laid out again after)
                    setFacts(null);
                    setPicking(true);
                  }}
                />
              </>
            ) : (
              <div className="zn-pick-inner">
                {failed ? (
                  <>
                    <p>The pieces didn’t load.</p>
                    <button
                      type="button"
                      className="zn-button"
                      onClick={() => load(pieceIds ?? [])}
                    >
                      Try again
                    </button>
                  </>
                ) : ready ? (
                  <p>
                    These pieces can’t be printed any more. Go back and pick
                    others.
                  </p>
                ) : (
                  <p role="status">Getting the pieces…</p>
                )}
              </div>
            )}
          </div>
        )}
        {facts && (
          <ExportModal
            isOpen={exporting}
            onClose={() => setExporting(false)}
            name={zine?.cover.name || "Zine"}
            facts={facts}
            onFinish={
              zine && !zine.finishedAt
                ? () => {
                    save({
                      // (as it was last kept, with its cover's photos)
                      ...(loadZine(key) ?? zine),
                      finishedAt: Date.now(),
                    });
                    router.push("/zine");
                  }
                : undefined
            }
          />
        )}
      </div>
    </>
  );
}
