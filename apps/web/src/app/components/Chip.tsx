import type { CSSProperties, ReactNode } from "react";
import Link from "@/app/components/SiteLink";

/** The presentational chip behind TagChip; takes a resolved color and link so client pages can use it. */
export default function Chip({ label, href, color, size = "md", keyword = false, inferred = false, title, children }: {
  label: string; href?: string | null; color?: string; size?: "sm" | "md" | "lg"; keyword?: boolean; inferred?: boolean; title?: string; children?: ReactNode;
}) {
  const className = `chip chip-${size}${keyword ? " chip-keyword" : ""}${inferred ? " chip-inferred" : ""}`;
  const style = color ? { "--chip-color": color } as CSSProperties : undefined;
  const content = <>
    {!keyword && <i className="chip-dot" aria-hidden="true"/>}
    <span className="chip-label">{label}</span>
    {children}
  </>;
  return href
    ? <Link className={className} style={style} href={href} title={title}>{content}</Link>
    : <span className={className} style={style} title={title}>{content}</span>;
}
