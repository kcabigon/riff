import CTAButton from "@/components/CTAButton";
import styles from "./home-starters.module.css";

interface HomeStarterCardProps {
  title: string;
  description: string;
  action: string;
  onClick: () => void;
  metadata?: string;
  loading?: boolean;
}

export default function HomeStarterCard({
  title,
  description,
  action,
  onClick,
  metadata,
  loading,
}: HomeStarterCardProps) {
  return (
    <div className={styles.card}>
      <div className={styles.copy}>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
        {metadata && <small>{metadata}</small>}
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
