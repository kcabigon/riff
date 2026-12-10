import CTAButton from "@/components/CTAButton";
import styles from "./home-starters.module.css";

interface HomeStarterCardProps {
  title: string;
  description: string;
  action: string;
  onClick: () => void;
  loading?: boolean;
  // The card's section colour. Only the "colour" look option uses it.
  accent?: string;
}

export default function HomeStarterCard({
  title,
  description,
  action,
  onClick,
  loading,
  accent,
}: HomeStarterCardProps) {
  return (
    <div
      className={styles.card}
      style={accent ? { ["--accent" as string]: accent } : undefined}
    >
      <div className={styles.copy}>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      <CTAButton
        onClick={onClick}
        loading={loading}
        style={{ padding: "8px 16px", minHeight: 44 }}
      >
        {action}
      </CTAButton>
    </div>
  );
}
