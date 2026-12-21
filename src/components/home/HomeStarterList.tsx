import styles from "./home-starters.module.css";

export interface HomeStarter {
  label: string;
  description: string;
  onClick: () => void;
}

// The invitations to start a riff, a club or a piece, for a writer who
// already has something of their own on Home. Quiet on purpose: their work
// leads the page and these wait after it. A writer with nothing yet gets the
// full-size HomeStarterCard in each section's place instead.
export default function HomeStarterList({
  starters,
}: {
  starters: HomeStarter[];
}) {
  return (
    <>
      <h2 className={styles.startHeading}>More to start</h2>
      <div className={styles.starters}>
        {starters.map((starter) => (
          <button key={starter.label} type="button" onClick={starter.onClick}>
            <span>
              <strong>{starter.label}</strong>
              {starter.description}
            </span>
            <span aria-hidden="true">+</span>
          </button>
        ))}
      </div>
    </>
  );
}
