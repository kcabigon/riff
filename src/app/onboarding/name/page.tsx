"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import OnboardingCard from "@/components/onboarding/OnboardingCard";
import TextInput from "@/components/TextInput";
import PrimaryButton from "@/components/PrimaryButton";
import Tagline from "@/components/Tagline";
// import OnboardingProgress from "@/components/onboarding/OnboardingProgress";

// Only pages on Riff itself. Let the browser resolve the address (it
// quietly drops tabs and newlines) and keep it only if it stays on Riff.
function safeNextPath(next: string | null): string | null {
  if (!next || !next.startsWith("/")) return null;
  const url = new URL(next, window.location.origin);
  if (url.origin !== window.location.origin) return null;
  return url.pathname + url.search + url.hash;
}

export default function OnboardingNamePage() {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Where to go once the name is saved. Invite flows pass ?next= to carry
  // on where they started (e.g. /pieces/[id]/accept); everyone else goes
  // home. A full navigation, since `next` can be a route handler.
  const goNext = () => {
    const next = safeNextPath(
      new URLSearchParams(window.location.search).get("next")
    );
    if (next) {
      window.location.assign(next);
    } else {
      router.push("/home");
    }
  };

  // This page can be open in two tabs (the magic link opens a new one). If
  // they fill it in over there and come back here, move on instead of
  // asking for their name again.
  useEffect(() => {
    const checkDone = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/users/me", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (data.user?.onboardingCompleted) goNext();
      } catch {
        // Offline — try again next time they come back.
      }
    };
    document.addEventListener("visibilitychange", checkDone);
    window.addEventListener("focus", checkDone);
    return () => {
      document.removeEventListener("visibilitychange", checkDone);
      window.removeEventListener("focus", checkDone);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    // Basic validation
    if (!firstName.trim() || !lastName.trim()) {
      setError("Please enter both first and last name");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/onboarding/name", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to save name");
      }

      goNext();
    } catch (err: any) {
      console.error("Error saving name:", err);
      setError(err.message || "Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  return (
    <OnboardingCard
      headerContent={<Tagline text="Let's start with the basics." />}
    >
      {/* <OnboardingProgress currentStep={1} totalSteps={4} /> */}

      <form
        onSubmit={handleSubmit}
        style={{
          width: "100%",
          display: "flex",
          flexDirection: "column",
          gap: "32px",
        }}
      >
        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <TextInput
            type="text"
            name="firstName"
            placeholder="First name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            disabled={loading}
            required
            autoFocus
          />

          <TextInput
            type="text"
            name="lastName"
            placeholder="Last name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            disabled={loading}
            required
          />
        </div>

        {error && (
          <p
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontSize: "14px",
              fontWeight: 300,
              color: "#DC2626",
              margin: 0,
              textAlign: "center",
            }}
          >
            {error}
          </p>
        )}

        <PrimaryButton type="submit" loading={loading} disabled={loading}>
          Continue
        </PrimaryButton>
      </form>
    </OnboardingCard>
  );
}
