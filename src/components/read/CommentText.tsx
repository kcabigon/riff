import type { ReactNode } from "react";
import type { Mention } from "@/lib/comment-mentions";

export default function CommentText({
  text,
  mentions = [],
}: {
  text: string;
  mentions?: Mention[];
}) {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const m of mentions) {
    parts.push(
      text.slice(end, m.start),
      <strong key={m.start} style={{ fontWeight: 700 }}>
        {m.label}
      </strong>
    );
    end = m.start + m.label.length;
  }
  return (
    <>
      {parts}
      {text.slice(end)}
    </>
  );
}
