"use client";

import { useEffect, useState } from "react";
import Link from "@/app/components/SiteLink";
import { groupBy, interleave, shuffled } from "@/lib/shuffle";

export type CarouselPaper = { id: string; title: string; authors: string; theme: { slug: string; label: string; color: string } };

/** Seconds each paper takes to scroll its own height: slow enough to read a title in passing. */
const SECONDS_PER_PAPER = 7;

/** `shown` papers from the pool, a theme at a time; shuffled, a different selection and order each visit. */
const pick = (pool: CarouselPaper[], shown: number, mix: <T>(items: T[]) => T[]) =>
  interleave(mix(groupBy(pool, (paper) => paper.theme.slug).map(mix)), shown);

/**
 * Papers drifting slowly upward in a loop. Pointing at the list (or tabbing into it) holds it still
 * so a title can be clicked, and the pause button stops it outright. With reduced motion it is a
 * plain scrolling list.
 */
export default function PaperCarousel({ papers: pool, kicker, shown }: { papers: CarouselPaper[]; kicker: string; shown: number }) {
  const [paused, setPaused] = useState(false);
  // The build's order first (so the page renders the same on server and client), then this visit's shuffle.
  const [papers, setPapers] = useState(() => pick(pool, shown, (items) => items));
  useEffect(() => setPapers(pick(pool, shown, shuffled)), [pool, shown]);
  const list = (copy: boolean) => <ol className="paper-carousel-list" aria-hidden={copy || undefined} inert={copy || undefined}>
    {papers.map((paper) => <li key={paper.id}>
      <p className="paper-carousel-theme">
        <i className="chip-dot" style={{ "--chip-color": paper.theme.color } as React.CSSProperties} aria-hidden="true"/>
        <Link href={`/topics/${paper.theme.slug}`}>{paper.theme.label}</Link>
      </p>
      <h4><Link href={`/papers/${paper.id}`}>{paper.title}</Link></h4>
      <p className="paper-carousel-authors">{paper.authors}</p>
    </li>)}
  </ol>;

  return <div className={`paper-carousel${paused ? " is-paused" : ""}`}>
    <div className="paper-carousel-head">
      <h3 className="home-kicker">{kicker}</h3>
      <button type="button" className="paper-carousel-toggle" aria-pressed={paused} onClick={() => setPaused(!paused)}>
        {paused
          ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>
          : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8zM13 5h3v14h-3z"/></svg>}
        {paused ? "Play" : "Pause"}
      </button>
    </div>
    <div className="paper-carousel-window">
      {/* Two identical lists; moving up by exactly one list's height loops without a seam. */}
      <div className="paper-carousel-track" style={{ animationDuration: `${papers.length * SECONDS_PER_PAPER}s` }}>
        {list(false)}
        {list(true)}
      </div>
    </div>
  </div>;
}
