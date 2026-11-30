"use client";

import Link from "@/app/components/SiteLink";
import { useLibrary } from "@/lib/library";

/** For returning readers: a quiet pointer back to what they saved. Renders nothing for first-time visitors. */
export default function LibraryNote() {
  const items = useLibrary();
  if (!items.length) return null;
  const count = (kind: string, one: string, many: string) => {
    const n = items.filter((item) => item.kind === kind).length;
    return n ? `${n} ${n === 1 ? one : many}` : null;
  };
  const summary = [count("paper", "paper", "papers"), count("researcher", "researcher", "researchers"), count("talk", "talk", "talks")].filter(Boolean).join(", ");
  return <p className="home-library-note"><span>Saved in your library: {summary}.</span> <Link href="/saved">Open library</Link></p>;
}
