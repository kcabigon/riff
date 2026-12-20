import Image from "next/image";
import type { CSSProperties } from "react";
import { notFound } from "next/navigation";
import LoginPage from "@/app/login/page";
import { getSession } from "@/lib/auth-utils";
import { hasAdminAccess } from "@/lib/admin-access";
import Avatar from "@/components/shared/Avatar";
import Player from "./Player";
import Cassette from "./Cassette";
import Feature from "./Feature";
import { opening, sideA, sideB, tracks, type Track } from "./tracks";
import Board from "./Board";
import Year from "./Year";
import history from "./history.json";
import s from "./rewind.module.css";

const share = {
  title: "Riff Rewind ’26",
  description: "A mixtape of the year we built Riff.",
  images: [
    {
      url: "/images/rewind-2026.jpg",
      width: 1200,
      height: 630,
      alt: "Four friends in a comic book mosh pit above the Riff Rewind ’26 title.",
    },
  ],
};

export const metadata = {
  title: "Rewind 2026",
  description: share.description,
  openGraph: {
    ...share,
    type: "website",
    siteName: "Riff",
    url: "/admin/2026-rewind",
  },
  twitter: { ...share, card: "summary_large_image" },
  robots: { index: false, follow: false },
};
function portrait(name: string) {
  const extension = name === "Kyle" ? "jpg" : name === "Chris" ? "jpeg" : "png";
  return `/images/about/founderAvatars/${name.toLowerCase()}-avatar.${extension}`;
}
function Face({ name, size = 48 }: { name: string; size?: 40 | 48 | 64 }) {
  return (
    <Avatar
      size={size}
      user={{
        id: name,
        name,
        username: null,
        avatarUrl: portrait(name),
      }}
    />
  );
}
function Faces() {
  return (
    <div className={s.faces}>
      {history.people.map((t) => (
        <Face key={t.name} name={t.name} size={40} />
      ))}
    </div>
  );
}
const fmt = (n: number) => n.toLocaleString("en-US");
function Pull({ number }: { number: number }) {
  return (
    <a
      href={`https://github.com/kcabigon/riff/pull/${number}`}
      target="_blank"
      rel="noreferrer"
    >
      PR #{number} ↗
    </a>
  );
}
export default async function Rewind() {
  const session = await getSession();
  if (!session?.user) return <LoginPage />;
  if (!hasAdminAccess(session.user.email)) notFound();
  const { totals: t, people, months, daily, peaks, records: r } = history;
  const through = new Date(history.asOf).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const derek = people.find((p) => p.name === "Derek")!;
  const jarric = people.find((p) => p.name === "Jarric")!;
  const chris = people.find((p) => p.name === "Chris")!;
  const dec = chris.months[11];
  const decemberFixes = history.prs.filter(
    (pr) =>
      pr.name === chris.name &&
      pr.created.startsWith("2026-12-") &&
      /^fix:/i.test(pr.title)
  ).length;
  const share = Math.round((100 * derek.fixes) / derek.commits);
  const awards = [
    ["Bug whisperer", derek.name, `${share}% of commits were fixes`],
    [
      "One-man sprint",
      jarric.name,
      `${jarric.bestDay.count} commits on ${jarric.bestDay.label}`,
    ],
    ["December takeover", chris.name, `${dec.prs} PRs in December`],
    [
      "Just a small tweak",
      r.edits.name,
      `${fmt(r.edits.count)} edits in PR #${r.edits.number}`,
    ],
    ["On repeat", jarric.name, "17 PRs in a row, twice"],
    ["Boyfriend material", jarric.name, `${jarric.weekends} weekend commits`],
  ];
  return (
    <Player>
      <section id="intro" className={s.intro}>
        <div className={s.cover}>
          <h1 data-title="">Rewind</h1>
          <div className={s.tape} data-tape="">
            <Cassette />
          </div>
          <span className={s.sticker}>’26</span>
        </div>
        <div className={s.meta}>
          <Faces />
          <a href="#year">
            Scroll to play <span>↓</span>
          </a>
        </div>
      </section>
      <section id="year" className={s.block}>
        <Year months={months} daily={daily} peaks={peaks}>
          <h2>
            {fmt(t.commits)} <br />
            commits.
          </h2>
          <p>
            That’s a lot of commitment for four guys who swear the gay shit is
            just a bit. We showed up on <b>{t.days} days</b>, opened{" "}
            <b>{t.prs} non-promotion PRs</b> and brought{" "}
            <b>{t.features} feature PRs</b> to main across {t.releases}{" "}
            releases.
          </p>
        </Year>
      </section>
      <section id="mix" className={s.block}>
        <div className={s.index}>
          <div className={s.directory}>
            <h2>Track list.</h2>
            <nav aria-label="Chapters">
              <a href="#jarric">Side A · Jarric ↓</a>
              <a href="#chris">Side B · Chris ↓</a>
              <a href="#credits">Awards ↓</a>
            </nav>
          </div>
          <div>
            {tracks.map(({ slug, title, prs }, i) => (
              <a key={slug} href={`#track-${slug}`}>
                <small>{String(i + 1).padStart(2, "0")}</small>
                {title}
                <span>{pulls.get(prs[0])!.name} ↓</span>
              </a>
            ))}
          </div>
        </div>
      </section>
      <section id="jarric" className={`${s.block} ${s.jarric}`}>
        <Spotlight person={jarric} side="A" title="Jarric did what?">
          He made <b>{fmt(jarric.commits)} commits</b> and got{" "}
          <b>
            {jarric.features} of our {t.features}
          </b>{" "}
          feature PRs onto main. In September alone, he opened{" "}
          {jarric.months[8].prs} PRs. That month he rebuilt the path from
          signing up to revealing a riff.
        </Spotlight>
      </section>
      <Gallery items={sideA} offset={0} />
      <section id="chris" className={`${s.block} ${s.chris}`}>
        <Spotlight person={chris} side="B" title="Chris went Max.">
          We finally got Chris to contribute. Turns out our software engineering
          intern was one Claude Max subscription away from being a 10x engineer.{" "}
          <b>{dec.commits} commits</b> in {Number(history.asOf.slice(-2))} days.
          He made {chris.commits - dec.commits} in the first eleven months.
        </Spotlight>
      </section>
      <section className={`${s.block} ${s.chris}`}>
        <div className={s.surge}>
          <strong>
            {dec.prs}/{months[11].prs}
          </strong>
          <p>
            of December’s PRs came from Chris. He made {chris.bestDay.count}{" "}
            commits on {chris.bestDay.label} alone, more than in any previous
            month. He shipped {dec.features} feature PRs in December, including
            our magazine.
          </p>
        </div>
      </section>
      <Gallery items={sideB} offset={sideA.length} />
      <section className={`${s.block} ${s.outro}`} id="encore">
        <Faces />
        <h2>We came together.</h2>
        <p>
          All four of us. On main. Three times. By far the gayest thing we’ve
          ever done.
        </p>
        <p>
          Me remembering the dates? May 16, August 26 and September 15? Even
          gayer.
        </p>
      </section>
      <Gallery items={opening} offset={sideA.length + sideB.length} />
      <section id="credits" className={s.block}>
        <h2 className={s.side}>The awards</h2>
        <div className={s.awards}>
          {awards.map(([title, name, result]) => (
            <div key={title}>
              <h3>{title}</h3>
              <div>
                <Face name={name} />
                <b>{name}</b>
              </div>
              <span>{result}</span>
            </div>
          ))}
        </div>
      </section>
      <section className={s.block}>
        <h2 className={s.side}>By the numbers.</h2>
        <Board
          people={people.map((p) => ({
            ...p,
            avatar: <Face name={p.name} size={40} />,
          }))}
        />
        <p className={s.detail}>
          We added {fmt(t.additions)} lines and deleted {fmt(t.deletions)}{" "}
          across PRs merged into develop. Our most revisited source file was{" "}
          {t.file.path.split("/").pop()}. We changed it {t.file.count} times.
          Surely it’s finished now.
        </p>
      </section>
      <section className={s.block}>
        <div className={s.records}>
          <h2>
            Just one <br />
            more edit.
          </h2>
          <div>
            {(
              [
                [r.edits, "lines added or deleted"],
                [r.commits, "commits in one PR"],
                [r.files, "files touched"],
                [r.wait, "days waiting for main"],
              ] as const
            ).map(([item, label]) => (
              <div key={label}>
                <strong>
                  {fmt(item.count)} <span>{label}</span>
                </strong>
                <p>
                  {item.name}　<Pull number={item.number} />　
                  {item.title.replace(/^\w+: /, "")}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className={`${s.block} ${s.outro}`}>
        <Faces />
        <h2>
          76 commits
          <br />
          to say heyyy.
        </h2>
        <p>
          Derek built replies. Jarric put the threads in the feed. Chris added
          email notifications and @mentions. Four PRs, 4,338 lines changed.
        </p>
        <div className={s.thread}>
          {[147, 202, 262, 339].map((n) => (
            <Pull key={n} number={n} />
          ))}
        </div>
      </section>
      <section id="self-merge" className={`${s.block} ${s.outro}`}>
        <Face name="Kyle" size={64} />
        <p>
          In <Pull number={221} />, I let the boys merge their own PRs.
        </p>
        <h2>Self-merge.</h2>
        <p>
          I had three grown men asking me for permission to finish. And I gave
          that up for what?
        </p>
        <p>Faster deploys?</p>
      </section>
      <section className={`${s.block} ${s.outro} ${s.aftercare}`}>
        <Face name="Chris" />
        <p>“yes but i feel like i’m merging prematurely”</p>
        <Face name="Kyle" />
        <h2>
          It’s OK to prematurely
          <br />
          <em>mergaculate.</em>
        </h2>
        <p>
          Most guys roll over and go to sleep. Chris opened {decemberFixes} PRs
          just for fixes in December. That’s aftercare.
        </p>
      </section>
      <section className={`${s.block} ${s.outro}`}>
        <Face name="Jarric" size={64} />
        <h2>Gayest trilogy.</h2>
        <p>
          Jarric renamed “Publish” to “Finish.” Then he made sure every club
          member got a “slot.” By the third PR, all we could read was “pull a
          member off.”
        </p>
        <p>Jesus Jarric. It’s a fucking writing club not an orgy.</p>
        <div className={s.thread}>
          {[251, 295, 327].map((n) => (
            <Pull key={n} number={n} />
          ))}
        </div>
      </section>
      <section className={`${s.block} ${s.outro}`}>
        <Face name="Chris" size={64} />
        <p>Best (and only) prank · October 22</p>
        <h2>Riff in PHP.</h2>
        <p>
          Chris sent his Grok bot to prank us with <Pull number={321} />. The
          entire app, migrated from TypeScript to PHP in one commit. Files
          changed? Zero.
        </p>
      </section>
      <section className={`${s.block} ${s.outro}`}>
        <h2>Left on dev?</h2>
        <p>
          {t.pending
            ? `${t.pending} of ${t.merged} merges are still waiting for main.`
            : `All ${t.merged} PRs we merged into develop made it to main.`}
        </p>
        <p>
          Chris’s annual review? He put “do not merge” in the title of{" "}
          <Pull number={367} />. For once, we read the instructions.
        </p>
      </section>
      <section className={`${s.block} ${s.outro}`}>
        <Face name="Kyle" size={64} />
        <p>And the gayest thing any of us built this year?</p>
        <h2>This page.</h2>
        <p>
          A private mixtape for four dudes and making sure you could all finish
          with one finger.
        </p>
      </section>
      <section className={s.block}>
        <div className={s.outro}>
          <Faces />
          <p>
            I thought building Riff would get me to write more. My favorite part
            was having an excuse to talk to you three every day.
          </p>
          <h2 className={s.signoff}>Merry Christmas, boys.</h2>
          <p>Proud of what you’ve built.</p>
          <a href="#intro">◀◀　Rewind</a>
        </div>
        <details className={s.notes}>
          <summary>Liner notes　/　January 1 – {through}, 2026</summary>
          <p>
            GitHub snapshot through {through} in UTC. Weeks start Monday. Each
            bar represents a day, scaled by square root so quiet days stay
            visible. Tied peaks show the first date.
          </p>
          <p>
            We counted original non-merge commits across branches and PR heads
            by author date, grouping rebases by author, time and subject. We
            skipped squash copies and grouped known aliases. {t.unassigned} bot
            commits appear in team stats only. Fixes start with “fix:”.
          </p>
          <p>
            PR counts exclude {t.promotions} promotion PRs to staging and main.
            Records cover merges into develop. A feature is a “feat:” PR first
            seen in a release to main. Release dates come from main PRs,
            starting in May. Reaching main can include a team-only test. The
            gallery uses sample content from the current UI and the annual
            review prototype.
          </p>
        </details>
      </section>
    </Player>
  );
}

const pulls = new Map(history.prs.map((p) => [p.number, p]));
function Gallery({ items, offset }: { items: Track[]; offset: number }) {
  return (
    <div
      className={`${s.deck} ${items === sideA ? s.jarric : items === sideB ? s.chris : ""}`}
    >
      {items.map(({ slug, title, text, prs }, i) => {
        const [first, ...related] = prs.map((n) => pulls.get(n)!);
        const date = new Date(first.merged ?? first.created).toLocaleDateString(
          "en-US",
          { day: "numeric", month: "long", timeZone: "UTC" }
        );
        return (
          <article className={s.track} key={slug} id={`track-${slug}`}>
            {i === 0 && items !== opening && <Wheel offset={offset} />}
            <div
              data-card=""
              className={s.card}
              style={{ zIndex: items.length - i }}
            >
              <div className={s.copy}>
                <div className={s.author} data-author="">
                  <Face name={first.name} size={64} />
                  {first.name}
                  <Pull number={first.number} />
                </div>
                <h3>{title}</h3>
                <p>
                  {text
                    .split("~")
                    .map((part, index) =>
                      index % 2 ? <s key={part}>{part}</s> : part
                    )}
                </p>
                <div className={s.liner}>
                  <strong>
                    {first.merged ? "Merged" : "Prototype opened"} {date}
                  </strong>
                  <br />
                  {first.commits} {first.commits === 1 ? "commit" : "commits"} ·{" "}
                  {first.files} files · {fmt(first.edits)} lines changed
                </div>
                {related.length > 0 && (
                  <div className={s.related}>
                    Also on this track{" "}
                    {related.map((p) => (
                      <a
                        key={p.number}
                        href={`https://github.com/kcabigon/riff/pull/${p.number}`}
                        target="_blank"
                        rel="noreferrer"
                        title={p.title}
                        aria-label={`PR ${p.number}, ${p.title}`}
                      >
                        #{p.number}
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <Feature slug={slug} title={title} />
              <span className={s.trackNo}>
                Track {String(offset + i + 1).padStart(2, "0")} /{" "}
                {tracks.length}
              </span>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Spotlight({
  person,
  side,
  title,
  children,
}: {
  person: (typeof history.people)[number];
  side: string;
  title: string;
  children: React.ReactNode;
}) {
  const max = Math.max(...person.months.map((m) => m.commits));
  return (
    <div className={s.spotlight}>
      <div className={s.vinyl}>
        <div data-disc="" className={s.disc}>
          <svg aria-hidden viewBox="0 0 400 400">
            <defs>
              <path
                id={`ring${side}`}
                d="M200 200m-82 0a82 82 0 1 1 164 0a82 82 0 1 1 -164 0"
              />
            </defs>
            <text>
              <textPath href={`#ring${side}`} textLength="512">
                RIFF　★　SIDE {side}　★　2026　★　{person.name.toUpperCase()}
                　★　33 ⅓ RPM　★　
              </textPath>
            </text>
          </svg>
        </div>
        <Image
          src={portrait(person.name)}
          alt={person.name}
          width={460}
          height={460}
          unoptimized
        />
      </div>
      <div>
        <span className={s.hand}>Side {side}</span>
        <h2>{title}</h2>
        <p>{children}</p>
        <div
          className={s.histogram}
          aria-label={`${person.name}’s monthly commits`}
        >
          {person.months.map((m) => (
            <span key={m.month} title={`${m.month} · ${m.commits} commits`}>
              <b>{m.commits}</b>
              <i
                style={{ height: `calc((100% - 3em) * ${m.commits / max})` }}
              />
              {m.month[0]}
            </span>
          ))}
        </div>
        <small>Commits per month　/　{person.days} active days</small>
      </div>
    </div>
  );
}

function Wheel({ offset }: { offset: number }) {
  // The last two rows of wheel.webp hold the two mobile landing frames.
  const row = (index: number) =>
    `center ${(100 * index) / (tracks.length + 1)}%`;
  return (
    <div
      className={s.preview}
      data-preview=""
      aria-hidden
      style={
        { "--landing": row(tracks.length + (offset ? 1 : 0)) } as CSSProperties
      }
    >
      <div className={s.tilt} data-tilt="">
        <div className={s.ring} data-ring="">
          {tracks.map(({ slug, prs, title }, i) => {
            const name = pulls.get(prs[0])!.name;
            return (
              <div
                key={slug}
                className={s.tile}
                data-landing={i === offset ? "" : undefined}
                style={{
                  transform: `rotateY(${((i - offset) * 360) / tracks.length}deg) scale3d(.5, .5, .5) translateZ(var(--radius))`,
                }}
              >
                <div className={s.reverse} />
                {/* Solid perimeter between the two rounded faces. */}
                {[-4, -2, 0, 2, 4].map((z) => (
                  <i key={z} style={{ transform: `translateZ(${z}px)` }} />
                ))}
                <div className={s.face} data-face="">
                  <div>
                    <Image src={portrait(name)} width={48} height={48} alt="" />
                    {name}
                    <b>{String(i + 1).padStart(2, "0")}</b>
                  </div>
                  <strong>{title}</strong>
                  <span
                    style={{
                      backgroundImage:
                        "url(/admin/2026-rewind/media/wheel.webp)",
                      backgroundPosition: row(i),
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
