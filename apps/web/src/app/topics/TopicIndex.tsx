"use client";

import { useState } from "react";
import Link from "@/app/components/SiteLink";

export type IndexTheme = {
  slug: string; label: string; description: string; count: number;
  subtopics: { slug: string; label: string; count: number }[];
  /** Share of each meeting's papers, oldest first. */
  trend: { year: number; share: number }[];
};

const SHOWN_SUBTOPICS = 3;
const fold = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** The theme's share of papers over the meetings, as a soft area across the foot of its card. */
function Trend({ values }: { values: IndexTheme["trend"] }) {
  if (values.length < 2) return null;
  const max = Math.max(...values.map((value) => value.share), .01);
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${(36 - (value.share / max) * 30).toFixed(1)}`);
  return <svg className="topic-tile-trend" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
    <polygon points={`0,40 ${points.join(" ")} 100,40`}/>
    <polyline points={points.join(" ")} vectorEffect="non-scaling-stroke"/>
  </svg>;
}

/**
 * Every theme as a card of the same shape: size, what it covers, its largest finer topics and how its
 * share has moved. Typing keeps the themes whose name, description or finer topics match, and brings
 * the matching finer topics to the front of their card.
 */
export default function TopicIndex({ themes, children }: { themes: IndexTheme[]; children: React.ReactNode }) {
  const [query, setQuery] = useState("");
  const terms = fold(query).split(/\s+/).filter(Boolean);
  const matches = (text: string) => terms.length > 0 && terms.every((term) => fold(text).includes(term));
  const shown = themes.filter((theme) => !terms.length || matches(`${theme.label} ${theme.description}`) || theme.subtopics.some((item) => matches(item.label)));
  const years = themes[0]?.trend.length ? [themes[0].trend[0].year, themes[0].trend.at(-1)!.year] : null;

  return <>
    <div className="page-head">
      {children}
      {/* The same field as People and Papers; topics are few, so it filters this page directly. */}
      <div className="search-field page-search" role="search">
        <span className="search-input">
          <label className="sr-only" htmlFor="topics-filter">Find a topic</label>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>
          <input id="topics-filter" type="search" value={query} placeholder="Find a topic" autoComplete="off" onChange={(event) => setQuery(event.target.value)}/>
        </span>
      </div>
      {terms.length > 0 && <p className="page-head-note" aria-live="polite">{shown.length} of {themes.length} themes match “{query.trim()}”</p>}
    </div>
    {shown.length > 0 ? <ul className="topic-tiles">{shown.map((theme) => {
      const picked = [...theme.subtopics].sort((a, b) => Number(matches(b.label)) - Number(matches(a.label))).slice(0, SHOWN_SUBTOPICS);
      const more = theme.subtopics.length - picked.length;
      return <li key={theme.slug} className="topic-tile">
        <div className="topic-tile-top">
          <h2><Link className="card-link" href={`/topics/${theme.slug}`}>{theme.label}</Link></h2>
          <p className="topic-tile-count"><strong>{theme.count.toLocaleString()}</strong>papers</p>
        </div>
        <p className="topic-tile-description">{theme.description}</p>
        {picked.length > 0 && <ul className="topic-tile-subtopics" aria-label={`Topics in ${theme.label}`}>
          {picked.map((item) => <li key={item.slug}><Link href={`/topics/${item.slug}`} className={matches(item.label) ? "is-match" : undefined}>{item.label}</Link></li>)}
          {more > 0 && <li className="topic-tile-more">+{more} more</li>}
        </ul>}
        <div className="topic-tile-foot">
          <Trend values={theme.trend}/>
          {years && <p><span>{years[0]}</span><span>{years[1]}</span></p>}
        </div>
      </li>;
    })}</ul> : <div className="empty-state"><h2>No topics match</h2><p>Try a broader word, or <button type="button" className="text-button" onClick={() => setQuery("")}>show every theme</button>.</p></div>}
  </>;
}
