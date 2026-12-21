"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Modal from "@/components/shared/Modal";
import CTAButton from "@/components/CTAButton";
import PrimaryButton from "@/components/PrimaryButton";
import type { BroadcastSegment } from "@/lib/admin-broadcast";
import type { AdminUserRow } from "./AdminDashboard";

interface FounderBroadcastSectionProps {
  users: AdminUserRow[];
  nowMs: number;
  currentAdminEmail: string;
  replyTo: string | null;
  customRecipientIds: string[] | null;
  onClearCustomRecipients: () => void;
  sectionRef?: React.RefObject<HTMLElement | null>;
}

interface PreviewResponse {
  subject: string;
  preview?: string;
  html: string;
  replyTo: string | null;
  recipientCount: number;
  sampleRecipients: Array<{ name: string; email: string }>;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SUBJECT_MOBILE_LIMIT = 45;

function toTimestamp(iso: string | null | undefined): number {
  return iso ? new Date(iso).getTime() : 0;
}

export default function FounderBroadcastSection({
  users,
  nowMs,
  currentAdminEmail,
  replyTo,
  customRecipientIds,
  onClearCustomRecipients,
  sectionRef,
}: FounderBroadcastSectionProps) {
  const [segment, setSegment] = useState<BroadcastSegment>("quiet14");
  const [subject, setSubject] = useState("Quick note from Riff");
  const [previewLine, setPreviewLine] = useState("");
  const [includeGreeting, setIncludeGreeting] = useState(true);
  const [body, setBody] = useState(
    "Chris here — just wanted to check in and share a quick prompt for the week.\n\nWhat's one small moment from the last month you don't want to forget?\n\nTwo paragraphs is plenty. Hit reply if you want a hand inviting a friend or starting a club."
  );
  const [signature, setSignature] = useState("— Chris");
  const [ctaLabel, setCtaLabel] = useState("Open Riff");
  const [ctaUrl, setCtaUrl] = useState("/home");

  const [previewWidth, setPreviewWidth] = useState<"desktop" | "mobile">(
    "desktop"
  );
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [testSending, setTestSending] = useState(false);
  const [preparingConfirm, setPreparingConfirm] = useState(false);
  const [confirmSnapshot, setConfirmSnapshot] = useState<{
    recipientCount: number;
    sampleRecipients: Array<{ name: string; email: string }>;
    replyTo: string | null;
  } | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeHeight, setIframeHeight] = useState(520);

  // Switch straight to "custom" whenever the admin clicks "Email filtered" in
  // the All Users table.
  useEffect(() => {
    if (customRecipientIds && customRecipientIds.length > 0) {
      setSegment("custom");
    }
  }, [customRecipientIds]);

  const optedInOnboarded = useMemo(
    () => users.filter((u) => u.onboarded && u.emailMarketing),
    [users]
  );

  const segmentRecipients = useMemo(() => {
    const customSet = customRecipientIds ? new Set(customRecipientIds) : null;
    const bySegment: Record<BroadcastSegment, AdminUserRow[]> = {
      all: [],
      quiet14: [],
      quiet30: [],
      no_pieces: [],
      no_clubs: [],
      custom: [],
    };
    for (const u of optedInOnboarded) {
      bySegment.all.push(u);
      const last = toTimestamp(u.lastActive?.at ?? u.lastLogin);
      if (last === 0 || nowMs - last >= 14 * DAY_MS) bySegment.quiet14.push(u);
      if (last === 0 || nowMs - last >= 30 * DAY_MS) bySegment.quiet30.push(u);
      if (u.pieceCount === 0) bySegment.no_pieces.push(u);
      if (u.clubCount === 0) bySegment.no_clubs.push(u);
      if (customSet?.has(u.id)) bySegment.custom.push(u);
    }
    return bySegment;
  }, [optedInOnboarded, nowMs, customRecipientIds]);

  const activeRecipients = segmentRecipients[segment];
  const optedOutCount = useMemo(
    () => users.filter((u) => u.onboarded && !u.emailMarketing).length,
    [users]
  );

  const buildPayload = useCallback(
    (
      mode: "preview" | "test" | "send",
      options?: { confirm?: boolean; expectedCount?: number }
    ) => ({
      mode,
      segment,
      userIds: segment === "custom" ? (customRecipientIds ?? []) : undefined,
      subject,
      preview: previewLine,
      includeGreeting,
      body,
      signature,
      ctaLabel,
      ctaUrl,
      confirm: options?.confirm ?? false,
      ...(mode === "send" ? { expectedCount: options?.expectedCount } : {}),
    }),
    [
      segment,
      customRecipientIds,
      subject,
      previewLine,
      includeGreeting,
      body,
      signature,
      ctaLabel,
      ctaUrl,
    ]
  );

  const refreshPreview = useCallback(async () => {
    if (!subject.trim() || !body.trim()) {
      setPreviewData(null);
      setPreviewError(null);
      return;
    }
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("preview")),
      });
      const data = (await res.json()) as PreviewResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not build preview");
      }
      setPreviewData(data);
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : "Could not build preview"
      );
    } finally {
      setPreviewLoading(false);
    }
  }, [buildPayload, subject, body]);

  // Debounced live preview as the founder edits.
  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshPreview();
    }, 350);
    return () => clearTimeout(timer);
  }, [refreshPreview]);

  const measureIframe = useCallback(() => {
    const doc = iframeRef.current?.contentDocument;
    if (doc?.documentElement) {
      setIframeHeight(Math.max(doc.documentElement.scrollHeight, 360));
    }
  }, []);

  const handleSendTest = async () => {
    setTestSending(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("test")),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sentTo?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Test send failed");
      setStatusMessage({
        kind: "success",
        text: `Test email sent to ${data.sentTo ?? currentAdminEmail}.`,
      });
    } catch (err) {
      setStatusMessage({
        kind: "error",
        text: err instanceof Error ? err.message : "Test send failed",
      });
    } finally {
      setTestSending(false);
    }
  };

  const handleOpenConfirm = async () => {
    setPreparingConfirm(true);
    setStatusMessage(null);
    setConfirmError(null);
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload("preview")),
      });
      const data = (await res.json()) as PreviewResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not verify audience");
      setPreviewData(data);
      if (data.recipientCount === 0) {
        setStatusMessage({
          kind: "error",
          text: "No opted-in recipients match this segment right now.",
        });
        return;
      }
      setConfirmSnapshot({
        recipientCount: data.recipientCount,
        sampleRecipients: data.sampleRecipients,
        replyTo: data.replyTo,
      });
      setConfirmOpen(true);
    } catch (err) {
      setStatusMessage({
        kind: "error",
        text: err instanceof Error ? err.message : "Could not verify audience",
      });
    } finally {
      setPreparingConfirm(false);
    }
  };

  const handleConfirmSend = async () => {
    if (!confirmSnapshot) return;
    setSending(true);
    setStatusMessage(null);
    setConfirmError(null);
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          buildPayload("send", {
            confirm: true,
            expectedCount: confirmSnapshot.recipientCount,
          })
        ),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sentCount?: number;
        failedCount?: number;
        recipientCount?: number;
        sampleRecipients?: Array<{ name: string; email: string }>;
        error?: string;
      };
      if (res.status === 409 && typeof data.recipientCount === "number") {
        // Audience changed since the modal opened — update the confirmation
        // snapshot in place so the admin explicitly confirms the new count.
        setConfirmSnapshot({
          recipientCount: data.recipientCount,
          sampleRecipients:
            data.sampleRecipients ?? confirmSnapshot.sampleRecipients,
          replyTo: confirmSnapshot.replyTo,
        });
        setConfirmError(
          data.error ||
            `Audience changed to ${data.recipientCount} people — review and confirm again.`
        );
        return;
      }
      if (!res.ok) throw new Error(data.error || "Broadcast failed");
      setConfirmOpen(false);
      setConfirmSnapshot(null);
      setStatusMessage({
        kind: "success",
        text:
          data.failedCount && data.failedCount > 0
            ? `Sent to ${data.sentCount} people (${data.failedCount} failed — check logs).`
            : `Sent to ${data.sentCount} ${data.sentCount === 1 ? "person" : "people"}.`,
      });
    } catch (err) {
      setConfirmError(
        err instanceof Error
          ? `${err.message} (Safe to retry — already-delivered recipients won't be emailed twice.)`
          : "Broadcast failed"
      );
    } finally {
      setSending(false);
    }
  };

  const segmentOptions: Array<{ id: BroadcastSegment; label: string }> = [
    {
      id: "quiet14",
      label: `Quiet 14d+ (${segmentRecipients.quiet14.length})`,
    },
    {
      id: "quiet30",
      label: `Quiet 30d+ (${segmentRecipients.quiet30.length})`,
    },
    {
      id: "no_pieces",
      label: `No pieces yet (${segmentRecipients.no_pieces.length})`,
    },
    {
      id: "no_clubs",
      label: `No clubs yet (${segmentRecipients.no_clubs.length})`,
    },
    { id: "all", label: `All opted-in (${segmentRecipients.all.length})` },
    ...(customRecipientIds && customRecipientIds.length > 0
      ? [
          {
            id: "custom" as const,
            label: `Filtered selection (${segmentRecipients.custom.length})`,
          },
        ]
      : []),
  ];

  const subjectOver = subject.trim().length > SUBJECT_MOBILE_LIMIT;
  const canSend =
    Boolean(subject.trim()) &&
    Boolean(body.trim()) &&
    !previewError &&
    activeRecipients.length > 0;

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    border: "2px solid #000000",
    backgroundColor: "#FFFFFF",
    fontFamily: "var(--font-dm-sans)",
    fontSize: "14px",
    fontWeight: 300,
    color: "#000000",
    boxSizing: "border-box",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontFamily: "var(--font-dm-sans)",
    fontSize: "11px",
    fontWeight: 700,
    color: "#808080",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    marginBottom: "6px",
  };

  return (
    <section ref={sectionRef} id="founder-broadcast">
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "8px 16px",
          marginBottom: "16px",
        }}
      >
        <div>
          <h2
            style={{
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "24px",
              fontWeight: 400,
              color: "#000000",
              margin: 0,
            }}
          >
            Founder Broadcast
          </h2>
          <p
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontSize: "14px",
              fontWeight: 300,
              color: "#808080",
              margin: "4px 0 0 0",
            }}
          >
            Send a personal note to opted-in users.{" "}
            {replyTo ? (
              <>
                Replies go to{" "}
                <strong style={{ fontWeight: 500, color: "#000000" }}>
                  {replyTo}
                </strong>
                .{" "}
              </>
            ) : (
              "Set EMAIL_REPLY_TO in Vercel to receive replies. "
            )}
            Always skips users with Reminders off ({optedOutCount} opted out).
          </p>
        </div>
      </div>

      <div
        style={{
          border: "2px solid #000000",
          boxShadow: "8px 8px 0px 0px #000000",
          backgroundColor: "#FFFFFF",
          padding: "24px",
        }}
      >
        {/* Segment chips */}
        <div style={{ marginBottom: "20px" }}>
          <span style={labelStyle}>Audience (onboarded + Reminders on)</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {segmentOptions.map((opt) => {
              const active = segment === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className="admin-focusable"
                  onClick={() => {
                    setSegment(opt.id);
                    if (opt.id !== "custom" && customRecipientIds) {
                      onClearCustomRecipients();
                    }
                  }}
                  style={{
                    padding: "6px 12px",
                    border: "2px solid #000000",
                    backgroundColor: active ? "#000000" : "#FFFFFF",
                    color: active ? "#FFFFFF" : "#000000",
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "12px",
                    fontWeight: active ? 700 : 300,
                    cursor: "pointer",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-column editor + live preview */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "24px",
            alignItems: "start",
          }}
        >
          {/* Left: composer fields */}
          <div
            style={{ display: "flex", flexDirection: "column", gap: "16px" }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                }}
              >
                <label htmlFor="broadcast-subject" style={labelStyle}>
                  Subject
                </label>
                <span
                  style={{
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: subjectOver ? "#DC2626" : "#808080",
                  }}
                >
                  {subject.trim().length} chars
                  {subjectOver ? ` · over ${SUBJECT_MOBILE_LIMIT}` : ""}
                </span>
              </div>
              <input
                id="broadcast-subject"
                type="text"
                className="admin-focusable"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                maxLength={160}
                placeholder="Quick note from Riff"
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="broadcast-preview" style={labelStyle}>
                Inbox preview line (optional)
              </label>
              <input
                id="broadcast-preview"
                type="text"
                className="admin-focusable"
                value={previewLine}
                onChange={(e) => setPreviewLine(e.target.value)}
                maxLength={140}
                placeholder="Defaults to the opening line of your message"
                style={inputStyle}
              />
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontFamily: "var(--font-dm-sans)",
                fontSize: "14px",
                fontWeight: 300,
                color: "#000000",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                className="admin-focusable"
                checked={includeGreeting}
                onChange={(e) => setIncludeGreeting(e.target.checked)}
                style={{
                  width: "16px",
                  height: "16px",
                  accentColor: "#000000",
                }}
              />
              Start with &ldquo;Hey [First name],&rdquo;
            </label>

            <div>
              <label htmlFor="broadcast-body" style={labelStyle}>
                Message (blank line = new paragraph)
              </label>
              <textarea
                id="broadcast-body"
                className="admin-focusable"
                rows={7}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a short, personal note..."
                style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }}
              />
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px",
              }}
            >
              <div>
                <label htmlFor="broadcast-cta-label" style={labelStyle}>
                  Button label (optional)
                </label>
                <input
                  id="broadcast-cta-label"
                  type="text"
                  className="admin-focusable"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Open Riff"
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="broadcast-cta-url" style={labelStyle}>
                  Button link
                </label>
                <input
                  id="broadcast-cta-url"
                  type="text"
                  className="admin-focusable"
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  placeholder="/home"
                  style={inputStyle}
                />
              </div>
            </div>

            <div>
              <label htmlFor="broadcast-signature" style={labelStyle}>
                Signature
              </label>
              <input
                id="broadcast-signature"
                type="text"
                className="admin-focusable"
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder="— Chris"
                style={inputStyle}
              />
            </div>

            {previewError && (
              <p
                role="alert"
                style={{
                  margin: 0,
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "#DC2626",
                }}
              >
                {previewError}
              </p>
            )}

            {statusMessage && (
              <div
                role="status"
                style={{
                  padding: "12px 16px",
                  border: `2px solid ${statusMessage.kind === "error" ? "#DC2626" : "#000000"}`,
                  backgroundColor:
                    statusMessage.kind === "error" ? "#FFFFFF" : "#00FF66",
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "14px",
                  fontWeight: 500,
                  color: statusMessage.kind === "error" ? "#DC2626" : "#000000",
                }}
              >
                {statusMessage.text}
              </div>
            )}

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "12px",
                alignItems: "center",
                paddingTop: "4px",
              }}
            >
              <CTAButton
                type="button"
                disabled={
                  testSending ||
                  !subject.trim() ||
                  !body.trim() ||
                  !!previewError
                }
                onClick={handleSendTest}
              >
                {testSending ? "Sending test..." : "Send test to me"}
              </CTAButton>

              <PrimaryButton
                type="button"
                size="sm"
                disabled={!canSend || sending || preparingConfirm}
                onClick={handleOpenConfirm}
              >
                {preparingConfirm
                  ? "Checking audience..."
                  : `Send to ${previewData?.recipientCount ?? activeRecipients.length} ${(previewData?.recipientCount ?? activeRecipients.length) === 1 ? "person" : "people"}...`}
              </PrimaryButton>
            </div>
          </div>

          {/* Right: live email preview */}
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "8px",
              }}
            >
              <span style={{ ...labelStyle, marginBottom: 0 }}>
                Live preview {previewLoading ? "· updating..." : ""}
              </span>
              <div style={{ display: "flex", border: "2px solid #000000" }}>
                {(["desktop", "mobile"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    className="admin-focusable"
                    onClick={() => setPreviewWidth(w)}
                    aria-pressed={previewWidth === w}
                    style={{
                      padding: "4px 10px",
                      border: "none",
                      borderLeft: w === "mobile" ? "2px solid #000000" : "none",
                      backgroundColor:
                        previewWidth === w ? "#000000" : "#FFFFFF",
                      color: previewWidth === w ? "#FFFFFF" : "#000000",
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "11px",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      cursor: "pointer",
                    }}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                border: "2px solid #000000",
                backgroundColor: "#F5F5F5",
                width: previewWidth === "mobile" ? "375px" : "100%",
                maxWidth: "100%",
                margin: previewWidth === "mobile" ? "0 auto" : undefined,
              }}
            >
              {previewData ? (
                <iframe
                  ref={iframeRef}
                  title="Founder broadcast preview"
                  srcDoc={previewData.html}
                  sandbox="allow-same-origin"
                  onLoad={() => {
                    measureIframe();
                    setTimeout(measureIframe, 300);
                  }}
                  style={{
                    display: "block",
                    width: "100%",
                    height: `${iframeHeight}px`,
                    border: "none",
                  }}
                />
              ) : (
                <div
                  style={{
                    padding: "40px 24px",
                    textAlign: "center",
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "14px",
                    fontWeight: 300,
                    color: "#808080",
                  }}
                >
                  Enter a subject and message to preview your email.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Explicit Send Confirmation Modal (always uses fresh server snapshot) */}
      <Modal
        isOpen={confirmOpen && Boolean(confirmSnapshot)}
        onClose={() => !sending && setConfirmOpen(false)}
        title={`Send to ${confirmSnapshot?.recipientCount ?? 0} ${(confirmSnapshot?.recipientCount ?? 0) === 1 ? "person" : "people"}?`}
        size="sm"
        footer={
          <div
            style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}
          >
            <CTAButton
              type="button"
              disabled={sending}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </CTAButton>
            <PrimaryButton
              type="button"
              size="sm"
              loading={sending}
              disabled={
                !confirmSnapshot || confirmSnapshot.recipientCount === 0
              }
              onClick={handleConfirmSend}
            >
              {sending
                ? "Sending..."
                : `Send now (${confirmSnapshot?.recipientCount ?? 0})`}
            </PrimaryButton>
          </div>
        }
      >
        {confirmSnapshot && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              fontFamily: "var(--font-dm-sans)",
              fontSize: "14px",
              fontWeight: 300,
              color: "#000000",
              lineHeight: 1.5,
            }}
          >
            {confirmError && (
              <p
                role="alert"
                style={{
                  margin: 0,
                  padding: "8px 12px",
                  border: "2px solid #DC2626",
                  color: "#DC2626",
                  fontSize: "12px",
                  fontWeight: 700,
                }}
              >
                {confirmError}
              </p>
            )}
            <p style={{ margin: 0 }}>
              <strong style={{ fontWeight: 700 }}>Subject:</strong> {subject}
            </p>
            {confirmSnapshot.replyTo && (
              <p style={{ margin: 0 }}>
                <strong style={{ fontWeight: 700 }}>Replies go to:</strong>{" "}
                {confirmSnapshot.replyTo}
              </p>
            )}
            <div>
              <p style={{ margin: "0 0 6px 0", fontWeight: 700 }}>
                Recipients ({confirmSnapshot.recipientCount} opted-in right
                now):
              </p>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: "18px",
                  color: "#808080",
                  fontSize: "13px",
                }}
              >
                {confirmSnapshot.sampleRecipients.slice(0, 5).map((u) => (
                  <li key={u.email}>
                    {u.name} ({u.email})
                  </li>
                ))}
                {confirmSnapshot.recipientCount > 5 && (
                  <li>and {confirmSnapshot.recipientCount - 5} more</li>
                )}
              </ul>
            </div>
            <p style={{ margin: 0, fontSize: "12px", color: "#808080" }}>
              Every email includes a one-click unsubscribe link and pauses
              automated check-ins for 7 days.
            </p>
          </div>
        )}
      </Modal>
    </section>
  );
}
