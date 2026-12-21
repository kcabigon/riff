import styles from "./home-starters.module.css";

export interface HomeStarter {
  label: string;
  description: string;
  onClick: () => void;
  // True while the action is under way (creating a draft takes a moment)
  loading?: boolean;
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
      {/* A paragraph like the other section labels on Home, not a heading */}
      <p className={styles.startHeading}>More to start</p>
      <div className={styles.starters}>
        {starters.map((starter) => (
          <button
            key={starter.label}
            type="button"
            onClick={starter.onClick}
            disabled={starter.loading}
            aria-busy={starter.loading || undefined}
          >
            <span>
              <strong>{starter.label}</strong> {starter.description}
            </span>
            <span aria-hidden="true">+</span>
          </button>
        ))}
      </div>
    </>
  );
}
