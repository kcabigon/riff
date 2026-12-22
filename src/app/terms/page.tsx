import Link from "next/link";
import Image from "next/image";

export const metadata = {
  title: "Terms & Privacy",
  description: "Terms of use and privacy policy for Riff.",
};

const heading: React.CSSProperties = {
  fontFamily: "var(--font-dm-serif-text)",
  fontSize: "24px",
  fontWeight: 400,
  color: "#000000",
  margin: "48px 0 16px 0",
  lineHeight: 1.2,
};

const body: React.CSSProperties = {
  fontFamily: "var(--font-playfair), serif",
  fontSize: "16px",
  lineHeight: 1.7,
  color: "#000000",
  margin: "0 0 16px 0",
};

export default function TermsPage() {
  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}>
      {/* Header */}
      <div
        style={{
          borderBottom: "1px solid #E6E6E6",
          padding: "16px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Link href="/" style={{ display: "flex" }}>
          <Image
            src="/images/riff_logo_black_shadow.svg"
            alt="Riff"
            width={44}
            height={28}
          />
        </Link>
      </div>

      {/* Content */}
      <div
        style={{
          maxWidth: "680px",
          margin: "0 auto",
          padding: "48px 24px 96px",
        }}
      >
        <h1
          style={{
            fontFamily: "var(--font-dm-serif-text)",
            fontSize: "clamp(32px, 5vw, 40px)",
            fontWeight: 400,
            color: "#000000",
            margin: "0 0 8px 0",
            lineHeight: 1.2,
          }}
        >
          Terms & Privacy
        </h1>

        <p
          style={{
            ...body,
            color: "#808080",
            fontSize: "14px",
            fontFamily: "var(--font-dm-sans)",
            margin: "0 0 48px 0",
          }}
        >
          Updated December 21, 2026
        </p>

        <p style={body}>
          Riff is a small side project built by friends, for friends. We
          don&apos;t run ads and we don&apos;t sell your data. These terms
          reflect that — they&apos;re written in plain language because we think
          that&apos;s how it should be.
        </p>

        {/* Privacy */}
        <h2 style={heading}>What we collect</h2>
        <p style={body}>
          When you sign up, we collect your <strong>email address</strong> (for
          login), your <strong>name</strong> (so your friends know who you are),
          and optionally a <strong>bio and avatar</strong>. Everything you write
          on Riff — essays, comments, cover images — is stored so the app works.
        </p>

        <h2 style={heading}>Who handles your data</h2>
        <p style={body}>
          Vercel hosts Riff. Supabase stores our database and images. Anyone
          with a direct image link can open that image, even if the piece itself
          is private.
        </p>
        <p style={body}>
          We use Resend to send sign-in links, notifications and occasional
          product updates. Notifications can include names, titles and excerpts.
          You can manage email preferences in Settings.
        </p>

        <h2 style={heading}>Activity and cookies</h2>
        <p style={body}>
          We use cookies to sign you in and keep you signed in. We also record
          activity to run Riff and understand how people use it. Riff admins can
          see your account details and when you last signed in, wrote, read,
          commented or visited a club. The dashboard shows writing totals
          without draft titles or text.
        </p>
        <p style={body}>
          When we study how people get started, Riff may set cookies for up to
          24 hours to remember a random visit ID, how you found us and any
          referral code. Your sign-in link can carry that ID so we can connect a
          visit to your account, even across devices.
        </p>
        <p style={body}>
          During a study, admins can see when you reach steps like starting
          sign-in, writing your first words, publishing a piece or creating a
          club. This helps us see where people get stuck. These records can last
          longer than the cookies. They exclude the text of your writing and
          comments.
        </p>

        <h2 style={heading}>Deleting your data</h2>
        <p style={body}>
          You can delete your account in <strong>Settings</strong>. If you host
          a club with other members, transfer hosting or delete the club first.
          Deleting your account removes your profile, writing and comments from
          Riff. You can’t undo it.
        </p>
        <p style={body}>
          We try to remove unused images after deletion and retry if storage
          fails. Some files may remain if cleanup fails or another post still
          uses them. Backups, records of visits before sign-in, emails already
          sent and copies other people saved may also remain.
        </p>

        {/* Terms */}
        <h2 style={{ ...heading, marginTop: "64px" }}>Your content</h2>
        <p style={body}>
          You own everything you write on Riff. We don&apos;t claim any rights
          to your essays, comments, or images. We only store and display your
          content to make the app work for you and your club.
        </p>

        <h2 style={heading}>Be cool</h2>
        <p style={body}>
          Don&apos;t use Riff to post anything harmful, illegal, or harassing.
          We can remove accounts that violate this, but honestly — this is a
          writing platform for friends. Just be cool.
        </p>

        <h2 style={heading}>The fine print</h2>
        <p style={body}>
          Riff is provided as-is. It&apos;s a passion project between friends
          who want to bring back the art of writing. We&apos;re going to keep it
          running for as long as we can, but we can&apos;t guarantee uptime or
          that we&apos;ll keep the service going forever. Back up anything you
          can&apos;t afford to lose (we offer .docx export in Settings for
          exactly this reason).
        </p>

        <p style={body}>
          Happy writing! We hope this brings you and your friends as much joy as
          it&apos;s brought us.
        </p>

        <p
          style={{
            ...body,
            color: "#808080",
            marginTop: "64px",
            fontSize: "14px",
          }}
        >
          Questions? Reach out to{" "}
          <a href="mailto:kyle.cabigon@gmail.com" style={{ color: "#808080" }}>
            kyle.cabigon@gmail.com
          </a>
          .
        </p>
      </div>
    </div>
  );
}
