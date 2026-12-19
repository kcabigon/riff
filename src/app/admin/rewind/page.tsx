import { redirect, notFound } from "next/navigation";
import { getSession } from "@/lib/auth-utils";
import { hasAdminAccess } from "@/lib/admin-access";
import Avatar from "@/components/shared/Avatar";
import Player from "./Player";
import Cassette from "./Cassette";
import Feature from "./Feature";
import Board from "./Board";
import Year from "./Year";
import history from "./history.json";
import s from "./rewind.module.css";

export const metadata = {
  title: "Rewind 2026",
  robots: { index: false, follow: false },
};
const tracks = [
  {
    name: "Derek",
    pr: 147,
    title: "Talk back.",
    text: "A comment finally got its own replies. Now we can go off on a tangent without taking the entire essay with us.",
  },
  {
    name: "Kyle",
    pr: 176,
    title: "Lights out.",
    text: "For tHe StRaNgE cAsE, the reader became part of the story. Turn down the lights and watch the page move.",
  },
  {
    name: "Jarric",
    pr: 289,
    title: "Room to riff.",
    text: "Starting a riff took over the whole screen. Suddenly the blank page had a little more swagger.",
  },
  {
    name: "Chris",
    pr: 360,
    title: "In print.",
    text: "A finished riff got a cover, a table of contents and pages you could turn. We accidentally became publishers.",
  },
];
function Face({ name, size = 48 }: { name: string; size?: 40 | 48 | 64 }) {
  const extension = name === "Kyle" ? "jpg" : name === "Chris" ? "jpeg" : "png";
  return (
    <Avatar
      size={size}
      user={{
        id: name,
        name,
        username: null,
        avatarUrl: `/images/about/founderAvatars/${name.toLowerCase()}-avatar.${extension}`,
      }}
    />
  );
}
function Faces() {
  return (
    <div className={s.faces}>
      {tracks.map((t) => (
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
  if (!session?.user) redirect("/login?rewind=1");
  if (!hasAdminAccess(session.user.email)) notFound();
  const { totals: t, people, months, daily, peaks, records: r } = history;
  const through = new Date(history.asOf).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  const derek = people.find((p) => p.name === "Derek")!;
  const kyle = people.find((p) => p.name === "Kyle")!;
  const jarric = people.find((p) => p.name === "Jarric")!;
  const share = Math.round((100 * derek.fixes) / derek.commits);
  const lines: Record<string, string> = {
    Derek: `For every 100 commits Derek made, ${share} were fixes. The rest were apparently fine.`,
    Kyle: `Kyle opened ${kyle.promotions} of our ${t.promotions} PRs to staging or main. The release button had one fingerprint.`,
    Jarric: `On ${jarric.bestDay.label}, Jarric wrote ${jarric.bestDay.count} commits in a day. We have questions about the coffee.`,
    Chris:
      "Quite a lot of typing for a reading feature. The cover even lists the four of us.",
  };
  const awards = [
    ["Bug whisperer", derek.name, `${share}% of commits were fixes`],
    ["Air traffic control", kyle.name, `${kyle.promotions} promotion PRs`],
    [
      "Just a small tweak",
      r.edits.name,
      `${fmt(r.edits.count)} edits in PR #${r.edits.number}`,
    ],
    ["Weekend plans", jarric.name, `${jarric.weekends} weekend commits`],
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
          <div>
            <Faces />
            <span>Four friends. One repo.</span>
          </div>
          <a href="#year">
            Scroll to play <span>↓</span>
          </a>
        </div>
      </section>
      <section id="year" className={s.block}>
        <div className={s.summary}>
          <h2>
            {fmt(t.commits)}
            <br />
            commits.
          </h2>
          <p>
            We showed up on <b>{t.days} days</b>, opened{" "}
            <b>{t.prs} pull requests</b> and shipped{" "}
            <b>{t.features} features</b> across {t.releases} releases.
          </p>
        </div>
        <Year months={months} daily={daily} peaks={peaks} />
      </section>
      <section id="mix" className={s.block}>
        <h2 className={s.side}>
          <em>A</em> The hits
        </h2>
        {tracks.map(({ name, title, text, pr }, i) => {
          const p = people.find((person) => person.name === name)!;
          return (
            <article className={s.track} key={name}>
              <div className={s.copy}>
                <div className={s.author}>
                  <Face name={name} size={64} />
                  {name} <Pull number={pr} />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
                <div className={s.liner}>
                  {fmt(p.commits)} commits　/　{p.prs} PRs
                  <br />
                  {p.features} features shipped　/　{p.fixes} fixes
                </div>
                <p className={s.detail}>{lines[name]}</p>
              </div>
              <Feature name={name} title={title} />
              <span className={s.trackNo}>0{i + 1}</span>
            </article>
          );
        })}
      </section>
      <section id="credits" className={s.block}>
        <h2 className={s.side}>
          <em>B</em> The awards
        </h2>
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
        <div className={s.outro}>
          <h2>Left on dev?</h2>
          <p>
            {t.pending
              ? `${t.pending} of ${t.merged} merges are still waiting for main.`
              : `Nobody. All ${t.merged} merges to develop made it to main. We checked.`}
          </p>
        </div>
        <div className={s.outro}>
          <Faces />
          <p>
            In March, our first PR fixed image uploads. By December, we could
            flip through a magazine of our friends’ writing.
          </p>
          <h2 className={s.signoff}>We made that.</h2>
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
            PR counts include every PR opened, including promotions. Records
            cover merges into develop. A feature is a “feat:” PR first seen in a
            release to main. Release dates come from main PRs, starting in May.
            The gallery uses current builds with sample content.
          </p>
        </details>
      </section>
    </Player>
  );
}
