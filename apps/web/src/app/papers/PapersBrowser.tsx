"use client";

import { Suspense, useMemo, type ReactNode } from "react";
import Link from "@/app/components/SiteLink";
import { useSearchParams } from "next/navigation";
import AutoSubmitSelect from "@/app/components/AutoSubmitSelect";
import GlassTrack from "@/app/components/GlassTrack";
import Pagination from "@/app/components/Pagination";
import PaperRow from "@/app/components/PaperRow";
import QueryForm, { queryHref } from "@/app/components/QueryForm";
import { papersView, type PapersQuery, type PapersView } from "@/lib/search";
import { useSearchIndex } from "@/lib/use-index";

type Status = "ready" | "loading" | "failed";

function Body({ view, status, aside }: { view: PapersView; status: Status; aside: ReactNode }) {
  const { q, year, theme, current, pages } = view;
  const href = (changes: Partial<Record<keyof PapersQuery, string | undefined>>) =>
    queryHref("/papers", { q, year, theme, sort: view.sortParam || undefined, ...changes });
  const filtered = Boolean(q || year || theme);
  return <>
    <div className="papers-head">
      <header className="page-intro">
        <h1>Papers</h1>
        <p>{status !== "ready" ? (status === "loading" ? "Finding papers…" : "Papers could not be loaded. Check your connection and reload.")
          : filtered ? `${view.matched.toLocaleString()} of ${view.total.toLocaleString()} papers${pages > 1 ? ` · page ${current} of ${pages}` : ""}`
          : `${view.total.toLocaleString()} papers from ${view.years.length} CCN meetings.`}</p>
      </header>
      {aside}
    </div>

    {/* Two full-width rows of equal span: which meeting, then what to look for. */}
    <GlassTrack as="nav" className="segmented papers-years" label="Meeting">
      <Link href={href({ year: undefined, sort: undefined, page: undefined })} aria-current={!year ? "page" : undefined}>All<small>{view.allCount.toLocaleString()}</small></Link>
      {view.years.map((option) => <Link key={option.year} href={href({ year: String(option.year), sort: undefined, page: undefined })} aria-current={year === String(option.year) ? "page" : undefined}>
        {option.year}<small>{option.count.toLocaleString()}</small>
      </Link>)}
    </GlassTrack>
    <QueryForm key={`${q}|${year}|${theme}`} className="search-field papers-filter" role="search" path="/papers">
      <label className="sr-only" htmlFor="papers-filter">Filter papers by title, author or keyword</label>
      <input id="papers-filter" type="search" name="q" defaultValue={q} placeholder="Title, author or keyword" autoComplete="off"/>
      <AutoSubmitSelect name="theme" label="Theme" value={theme} options={[
        { value: "", label: "All themes" },
        ...view.themes.map((topic) => ({ value: topic.slug, label: `${topic.label} (${topic.count.toLocaleString()})` })),
      ]}/>
      {year && <input type="hidden" name="year" value={year}/>}
      {view.hasPosters && <GlassTrack as="nav" className="segmented segmented-small" label="Sort papers">
        <Link href={href({ sort: undefined, page: undefined })} aria-current={view.sort === "poster" ? "true" : undefined}>Poster order</Link>
        <Link href={href({ sort: "newest", page: undefined })} aria-current={view.sort === "newest" ? "true" : undefined}>{q ? "Best match" : "A–Z"}</Link>
      </GlassTrack>}
      <button type="submit">Filter</button>
    </QueryForm>

    {status === "ready" && view.rows.length > 0 && <ul className="paper-rows papers-list">{view.rows.map((paper) => <PaperRow key={paper.id} paper={paper} terms={view.terms} showYear={!year}/>)}</ul>}
    {status === "ready" && !view.matched && <div className="empty-state"><h2>No papers match</h2><p>Try another meeting or theme, or <Link href="/papers">clear all filters</Link>.</p></div>}
    {status === "ready" && <Pagination current={current} total={pages} href={(target) => href({ page: String(target) })} label="Paper pages"/>}
  </>;
}

function Live({ initial, aside }: { initial: PapersView; aside: ReactNode }) {
  const params = useSearchParams();
  const query: PapersQuery = { q: params.get("q") || "", year: params.get("year") || "", theme: params.get("theme") || "", sort: params.get("sort") || "", page: params.get("page") || "" };
  const key = JSON.stringify(query);
  const active = Object.values(query).some(Boolean);
  // Abstracts are only needed to search text.
  const { index, failed } = useSearchIndex(query.q.trim() ? ["abstracts"] : [], active);
  const view = useMemo(() => (active && index ? papersView(index, query) : null), [index, key]); // query is derived from key
  if (!active) return <Body view={initial} status="ready" aside={aside}/>;
  // While the index loads, the controls already show the requested filters.
  const pending = view || { ...initial, q: query.q, year: query.year, theme: query.theme, sortParam: query.sort, rows: [], pages: 1 };
  return <Body view={pending} status={view ? "ready" : failed ? "failed" : "loading"} aside={aside}/>;
}

/** The Papers list. The build renders its unfiltered first page; other views are computed here from the index. */
export default function PapersBrowser({ initial, aside }: { initial: PapersView; aside: ReactNode }) {
  return <Suspense fallback={<Body view={initial} status="ready" aside={aside}/>}><Live initial={initial} aside={aside}/></Suspense>;
}
