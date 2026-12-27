import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { activePublicShare } from "@/lib/piece-access";
import { prisma } from "@/lib/prisma";
import { getBaseUrl, isProduction } from "@/lib/env";
import { getPieceDisplayDate } from "@/lib/riff-utils";
import {
  buildQuoteOgImageUrl,
  formatQuoteText,
  normalizeQuoteAccent,
  normalizeQuoteTheme,
  parseQuoteRange,
} from "@/lib/quote-card";
import { extractQuoteFromHtml } from "@/lib/quote-card-server";
import PublicReadLayout from "./PublicReadLayout";

interface QuoteSearchParams {
  s?: string;
  e?: string;
  t?: string;
  c?: string;
}

async function getPiece(pieceId: string) {
  const piece = await prisma.piece.findUnique({
    where: { id: pieceId },
    select: {
      id: true,
      title: true,
      subtitle: true,
      currentContent: true,
      coverImage: true,
      wordCount: true,
      readLengthMin: true,
      publishedAt: true,
      author: {
        select: { id: true, name: true, username: true, avatarUrl: true },
      },
      newShares: {
        where: activePublicShare,
        select: { id: true },
        take: 1,
      },
      riffs: {
        where: { submittedAt: { not: null } },
        select: {
          submittedAt: true,
          riff: {
            select: {
              volumeNumber: true,
              club: { select: { name: true } },
            },
          },
        },
        orderBy: { submittedAt: "desc" },
        take: 1,
      },
    },
  });

  if (!piece || piece.newShares.length === 0) return null;

  const submittedAt = getPieceDisplayDate(
    piece.publishedAt,
    piece.riffs.map((r) => r.submittedAt)
  );
  const clubName = piece.riffs[0]?.riff.club?.name ?? null;
  const volumeNumber = piece.riffs[0]?.riff.volumeNumber ?? null;
  return { ...piece, submittedAt, clubName, volumeNumber };
}

function resolveSharedQuote(
  html: string,
  coverImage: string | null,
  params: QuoteSearchParams
) {
  const range = parseQuoteRange(params.s, params.e);
  if (!range) return null;
  const text = extractQuoteFromHtml(html, range.start, range.end);
  if (!text) return null;
  const requestedTheme = normalizeQuoteTheme(params.t);
  const theme =
    requestedTheme === "photo" && !coverImage ? "paper" : requestedTheme;
  const accent = normalizeQuoteAccent(params.c, theme);
  return { text, start: range.start, end: range.end, theme, accent };
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ pieceId: string }>;
  searchParams: Promise<QuoteSearchParams>;
}): Promise<Metadata> {
  const { pieceId } = await params;
  const sp = await searchParams;
  const piece = await getPiece(pieceId);
  if (!piece) return {};

  const title = piece.title || "Untitled";
  const authorName = piece.author.name || piece.author.username || "Anonymous";
  const sharedQuote = resolveSharedQuote(
    piece.currentContent,
    piece.coverImage,
    sp
  );

  if (sharedQuote) {
    let origin = getBaseUrl();
    if (!isProduction()) {
      const hdrs = await headers();
      const rawHost = hdrs.get("x-forwarded-host") ?? hdrs.get("host");
      const rawProto = hdrs.get("x-forwarded-proto");
      if (rawHost && /^[a-z0-9.-]+(:\d+)?$/i.test(rawHost)) {
        const proto =
          rawProto === "http" || rawProto === "https"
            ? rawProto
            : rawHost.startsWith("localhost") || rawHost.startsWith("127.0.0.1")
              ? "http"
              : "https";
        origin = `${proto}://${rawHost}`;
      }
    }
    const ogImageUrl = buildQuoteOgImageUrl(origin, piece.id, {
      start: sharedQuote.start,
      end: sharedQuote.end,
      theme: sharedQuote.theme,
      accent: sharedQuote.accent,
    });
    const description = `${formatQuoteText(sharedQuote.text)} — ${authorName}`;

    return {
      title: `${title} — ${authorName}`,
      description,
      robots: { index: false, follow: false },
      openGraph: {
        title: `${title} — ${authorName}`,
        description,
        type: "article",
        images: [
          {
            url: ogImageUrl,
            width: 1080,
            height: 1200,
            alt: description,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: `${title} — ${authorName}`,
        description,
        images: [ogImageUrl],
      },
    };
  }

  const description = piece.subtitle || `A piece by ${authorName} on Riff.`;

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: "article",
      ...(piece.coverImage ? { images: [{ url: piece.coverImage }] } : {}),
    },
    twitter: {
      card: piece.coverImage ? "summary_large_image" : "summary",
      title,
      description,
      ...(piece.coverImage ? { images: [piece.coverImage] } : {}),
    },
  };
}

export default async function PublicPiecePage({
  params,
  searchParams,
}: {
  params: Promise<{ pieceId: string }>;
  searchParams: Promise<QuoteSearchParams>;
}) {
  const { pieceId } = await params;
  const sp = await searchParams;
  const piece = await getPiece(pieceId);
  if (!piece) notFound();

  const sharedQuote = resolveSharedQuote(
    piece.currentContent,
    piece.coverImage,
    sp
  );

  return (
    <PublicReadLayout
      piece={piece}
      highlightedQuote={
        sharedQuote
          ? {
              text: sharedQuote.text,
              start: sharedQuote.start,
              end: sharedQuote.end,
              accent: sharedQuote.accent,
            }
          : null
      }
    />
  );
}
