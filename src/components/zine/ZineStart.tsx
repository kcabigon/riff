import Link from "next/link";
import SmallScreen from "./SmallScreen";
import "./zine.css";

interface Sources {
  mine: number;
  riffs: {
    id: string;
    title: string;
    clubName: string | null;
    pieces: number;
  }[];
  clubs: { id: string; name: string; members: number }[];
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

function Card({
  href,
  title,
  detail,
}: {
  href: string;
  title: string;
  detail: string;
}) {
  return (
    <Link href={href} className="zn-card">
      <span className="zn-card-text">
        <strong>{title}</strong>
        <span>{detail}</span>
      </span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}

/** The first screen: what the zine is made from. */
export default function ZineStart({ sources }: { sources: Sources }) {
  const { mine, riffs, clubs } = sources;
  return (
    <>
      <SmallScreen />
      <div className="zn-app">
        <header className="zn-bar">
          <h1>Make a zine</h1>
          <Link href="/home">Close</Link>
        </header>
        <div className="zn-pick">
          <div className="zn-pick-inner">
            {mine > 0 && (
              <section>
                <h2 className="zn-heading">Your writing</h2>
                <div className="zn-cards">
                  <Card
                    href="/zine/mine"
                    title="Everything you’ve written"
                    detail={count(mine, "piece")}
                  />
                </div>
              </section>
            )}
            {clubs.length > 0 && (
              <section>
                <h2 className="zn-heading">Clubs you host</h2>
                <div className="zn-cards">
                  {clubs.map((club) => (
                    <Card
                      key={club.id}
                      href={`/zine/club/${club.id}`}
                      title={club.name}
                      detail={`One piece from each of ${count(club.members, "member")}, or your pick`}
                    />
                  ))}
                </div>
              </section>
            )}
            {riffs.length > 0 && (
              <section>
                <h2 className="zn-heading">Riffs you’ve been in</h2>
                <div className="zn-cards">
                  {riffs.map((riff) => (
                    <Card
                      key={riff.id}
                      href={`/zine/riff/${riff.id}`}
                      title={riff.title}
                      detail={[riff.clubName, count(riff.pieces, "piece")]
                        .filter(Boolean)
                        .join(" · ")}
                    />
                  ))}
                </div>
              </section>
            )}
            {!mine && !clubs.length && !riffs.length && (
              <p>
                There’s nothing to print yet. Write a piece, or join a riff and
                come back after the reveal.
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
