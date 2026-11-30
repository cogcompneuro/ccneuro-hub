import Chip from "./Chip";
import { topicColor, topicHref } from "@/lib/discovery";

type TagChipProps = {
  label: string;
  /** Topics link to their topic page; keywords link to a search for the keyword. */
  kind?: "topic" | "keyword";
  /** Inferred tags use a dashed outline; official CCN topic areas are solid. */
  inferred?: boolean;
  size?: "sm" | "md" | "lg";
  count?: number;
  title?: string;
};

export default function TagChip({ label, kind = "topic", inferred = false, size = "md", count, title }: TagChipProps) {
  const keyword = kind === "keyword";
  return <Chip label={label} href={keyword ? `/search?q=${encodeURIComponent(label)}` : topicHref(label)} color={keyword ? undefined : topicColor(label)}
    size={size} keyword={keyword} inferred={inferred} title={title}>
    {count !== undefined && <small className="chip-count">{count.toLocaleString()}</small>}
  </Chip>;
}
