"use client";

import { motion } from "framer-motion";
import Avatar from "@/components/shared/Avatar";
import { FOUNDER_COLORS } from "@/components/about/founderColors";
import type { Friend } from "./content";
import styles from "./explore.module.css";

/** A friend's comment that pops onto a scene */
export default function FriendNote({
  friend,
  text,
  shown,
  delay = 0,
}: {
  friend: Friend;
  text: string;
  shown: boolean;
  delay?: number;
}) {
  return (
    <motion.div
      className={styles.note}
      aria-hidden={!shown}
      style={{
        boxShadow: `4px 4px 0 0 ${FOUNDER_COLORS[friend.name] ?? "#000000"}`,
      }}
      initial={false}
      animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
      transition={{ delay: shown ? delay : 0, duration: 0.25 }}
    >
      <Avatar user={{ ...friend, username: null }} size={32} />
      <div>
        <strong>{friend.name}</strong>
        <p>{text}</p>
      </div>
    </motion.div>
  );
}
