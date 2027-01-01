"use client";

import { useState } from "react";
import Link from "next/link";
import AuthCard from "@/components/auth/AuthCard";
import CTAButton from "@/components/CTAButton";
import type { UnsubscribeScope } from "@/lib/email-unsubscribe";
import styles from "./unsubscribe.module.css";

interface UnsubscribeClientProps {
  valid: boolean;
  token: string;
  scope: UnsubscribeScope;
  initialSubscribed: boolean;
  initialOtherSubscribed: boolean;
}

const SCOPE_COPY: Record<
  UnsubscribeScope,
  { label: string; noun: string; description: string }
> = {
  reminders: {
    label: "Reminders",
    noun: "reminder emails",
    description:
      "Writing nudges before deadlines, reading reminders after reveals, and periodic check-ins.",
  },
  notifications: {
    label: "App notifications",
    noun: "app notification emails",
    description:
      "New riffs, reveals, comments, club updates, and pieces friends share with you.",
  },
};

export default function UnsubscribeClient({
  valid,
  token,
  scope,
  initialSubscribed,
  initialOtherSubscribed,
}: UnsubscribeClientProps) {
  const [subscribed, setSubscribed] = useState(initialSubscribed);
  const [otherSubscribed, setOtherSubscribed] = useState(
    initialOtherSubscribed
  );
  // Only true if *this visit* turned off the other category too, so "Turn back
  // on" never silently re-enables a category the user turned off earlier.
  const [turnedOffOtherThisVisit, setTurnedOffOtherThisVisit] = useState(false);
  const [restoredAllThisVisit, setRestoredAllThisVisit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [didAct, setDidAct] = useState(false);

  const copy = SCOPE_COPY[scope];
  const allOff = !subscribed && !otherSubscribed;

  async function updatePreference(
    action: "unsubscribe" | "resubscribe",
    all = false
  ) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/email/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, action, all }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(data.error || "Something went wrong");
      }
      if (action === "unsubscribe") {
        setSubscribed(false);
        if (all) {
          if (otherSubscribed) setTurnedOffOtherThisVisit(true);
          setOtherSubscribed(false);
        }
        setRestoredAllThisVisit(false);
      } else {
        setSubscribed(true);
        if (all) {
          setOtherSubscribed(true);
          setRestoredAllThisVisit(true);
        } else {
          setRestoredAllThisVisit(false);
        }
        setTurnedOffOtherThisVisit(false);
      }
      setDidAct(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update preferences"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard>
      <div
        style={{
          width: "100%",
          backgroundColor: "#FFFFFF",
          border: "2px solid #000000",
          boxShadow: "8px 8px 0px 0px #000000",
          padding: "32px",
          boxSizing: "border-box",
        }}
      >
        {!valid ? (
          <>
            <h1
              style={{
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "32px",
                fontWeight: 400,
                lineHeight: 1.2,
                color: "#000000",
                margin: "0 0 12px 0",
              }}
            >
              That link isn&apos;t valid.
            </h1>
            <p
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "16px",
                fontWeight: 300,
                lineHeight: 1.6,
                color: "#808080",
                margin: "0 0 24px 0",
              }}
            >
              You can manage your email preferences any time from your account
              settings.
            </p>
            <Link
              href="/account"
              className={styles.settingsLink}
              style={{
                display: "inline-block",
                fontSize: "16px",
                color: "#000000",
              }}
            >
              Go to account settings
            </Link>
          </>
        ) : subscribed ? (
          <>
            <h1
              style={{
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "32px",
                fontWeight: 400,
                lineHeight: 1.2,
                color: "#000000",
                margin: "0 0 12px 0",
              }}
            >
              {didAct
                ? restoredAllThisVisit
                  ? "Your emails are back on."
                  : `${copy.label} are back on.`
                : `Turn off ${copy.label.toLowerCase()}?`}
            </h1>
            <p
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "16px",
                fontWeight: 300,
                lineHeight: 1.6,
                color: "#808080",
                margin: "0 0 24px 0",
              }}
            >
              {copy.description}
            </p>

            {error && (
              <p
                role="alert"
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#DC2626",
                  margin: "0 0 16px 0",
                }}
              >
                {error}
              </p>
            )}

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "16px",
                alignItems: "stretch",
              }}
            >
              <CTAButton
                type="button"
                disabled={submitting}
                onClick={() => updatePreference("unsubscribe", false)}
                style={{ width: "100%" }}
              >
                {submitting
                  ? "Updating..."
                  : `Unsubscribe from ${copy.label.toLowerCase()}`}
              </CTAButton>

              {otherSubscribed && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => updatePreference("unsubscribe", true)}
                  className={styles.textAction}
                >
                  Turn off all Riff emails instead
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <h1
              style={{
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "32px",
                fontWeight: 400,
                lineHeight: 1.2,
                color: "#000000",
                margin: "0 0 12px 0",
              }}
            >
              You&apos;re unsubscribed.
            </h1>
            <p
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "16px",
                fontWeight: 300,
                lineHeight: 1.6,
                color: "#808080",
                margin: "0 0 24px 0",
              }}
            >
              {allOff
                ? "All optional emails from Riff are off. You'll still get sign-in links when you ask for them."
                : `We've turned off ${copy.noun}. You can change this any time.`}
            </p>

            {error && (
              <p
                role="alert"
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#DC2626",
                  margin: "0 0 16px 0",
                }}
              >
                {error}
              </p>
            )}

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "16px",
                alignItems: "stretch",
              }}
            >
              <CTAButton
                type="button"
                disabled={submitting}
                onClick={() =>
                  updatePreference("resubscribe", turnedOffOtherThisVisit)
                }
                style={{ width: "100%" }}
              >
                {submitting
                  ? "Updating..."
                  : turnedOffOtherThisVisit
                    ? "Turn emails back on"
                    : `Turn ${copy.label.toLowerCase()} back on`}
              </CTAButton>

              {!allOff && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => updatePreference("unsubscribe", true)}
                  className={styles.textAction}
                >
                  Turn off all Riff emails
                </button>
              )}

              <Link href="/account" className={styles.settingsLink}>
                Manage all email settings
              </Link>
            </div>
          </>
        )}
      </div>
    </AuthCard>
  );
}
