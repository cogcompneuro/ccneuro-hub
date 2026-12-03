"use client";

import { Suspense, useMemo, type ReactNode } from "react";
import Link from "@/app/components/SiteLink";
import { useSearchParams } from "next/navigation";
import AutoSubmitSelect from "@/app/components/AutoSubmitSelect";
import GlassTrack from "@/app/components/GlassTrack";
import HomeSearch from "@/app/components/HomeSearch";
import Pagination from "@/app/components/Pagination";
import PaperRow from "@/app/components/PaperRow";
import PersonRow from "@/app/components/PersonRow";
import QueryForm, { queryHref } from "@/app/components/QueryForm";
import TalkRow from "@/app/components/TalkRow";
import { paperItem, searchPapers, searchPeople, searchTalks, searchTerms, searchTopics, themeTopicsIn, topicColorIn, type SearchIndex, type TopicEntry } from "@/lib/search";
import { useSearchIndex } from "@/lib/use-index";

type Scope = "all" | "papers" | "people" | "topics" | "talks";
type Params = { q: string; type: string; year: string; theme: string; sort: string; page: string };
type Hint = { kind: string; text: string };

const scopes: { value: Scope; label: string }[] = [
  { value: "all", label: "All" }, { value: "papers", label: "Papers" }, { value: "people", label: "People" },
  { value: "topics", label: "Topics" }, { value: "talks", label: "Talks" },
];
const PAGE_SIZE = { papers: 20, people: 24 };
const PREVIEW = { topics: 10, people: 6, papers: 6, talks: 4 };

export function TopicPills({ items }: { items: TopicEntry[] }) {
  return <ul className="search-topics">{items.map((topic) => <li key={topic.slug}>
    <Link href={`/topics/${topic.slug}`}>{topic.label}<small>{topic.count.toLocaleString()}</small></Link>
  </li>)}</ul>;
}

function EmptyState() {
  return <div className="empty-state"><h2>No matches</h2><p>Try fewer or broader words, check the spelling, or <Link href="/topics">browse by topic</Link>.</p></div>;
}

/** Results for one query, computed from the index exactly as the server once did. */
function Results({ index, params, hints }: { index: SearchIndex; params: Params; hints: Hint[] }) {
  const q = params.q.trim();
  const scope: Scope = scopes.some((item) => item.value === params.type) ? params.type as Scope : "all";
  const years = [...new Set(index.papers.map((entry) => entry.year))].sort((a, b) => a - b);
  const year = years.map(String).includes(params.year) ? params.year : "";
  const themes = themeTopicsIn(index.topics);
  const theme = themes.find((topic) => topic.slug === params.theme);
  const sort = params.sort === "newest" ? "newest" : "relevance";
  const terms = searchTerms(q);

  const unfiltered = searchPapers(index, q, {}, sort);
  const paperResults = year || theme ? searchPapers(index, q, { year, themes: theme ? [theme.slug] : [] }, sort) : unfiltered;
  const people = searchPeople(index, q);
  const topicResults = searchTopics(index, q, unfiltered);
  const talkResults = searchTalks(index.talks || [], q);
  const counts: Record<Scope, number | null> = { all: null, papers: paperResults.length, people: people.length, topics: topicResults.length, talks: talkResults.length };
  const total = (counts.papers || 0) + (counts.people || 0) + (counts.topics || 0) + (counts.talks || 0);

  const href = (changes: Partial<Record<keyof Params, string | undefined>>) => queryHref("/search", {
    q, type: scope === "all" ? undefined : scope, year, theme: theme?.slug, sort: sort === "newest" ? "newest" : undefined, ...changes,
  });
  const page = (size: number, count: number) => {
    const pages = Math.max(1, Math.ceil(count / size));
    const current = Math.min(Math.max(1, Number.parseInt(params.page, 10) || 1), pages);
    return { current, pages, start: (current - 1) * size };
  };
  // Theme counts follow the query and meeting, not the theme filter itself.
  const themeCount = (slug: string) => searchPapers(index, q, { year, themes: [slug] }).length;
  const personRow = ({ person, reason }: (typeof people)[number]) => <PersonRow key={person.id} person={person} color={topicColorIn(index.topics, person.themes[0]?.[0] || "")} detail={reason}/>;

  const tabs = <GlassTrack as="nav" className="segmented page-tabs search-scopes" label="Result type">
    {scopes.map(({ value, label }) => <Link key={value} href={href({ type: value === "all" ? undefined : value, page: undefined })} aria-current={scope === value ? "page" : undefined}>
      {label}{counts[value] !== null && <small>{counts[value]!.toLocaleString()}</small>}
    </Link>)}
  </GlassTrack>;

  return <Page q={q} scope={scope === "all" ? undefined : scope} hints={hints} tabs={tabs} summary={total ? `${[["paper", counts.papers], ["person", counts.people], ["topic", counts.topics], ["talk", counts.talks]]
      .filter(([, count]) => count).map(([noun, count]) => `${count!.toLocaleString()} ${count === 1 ? noun : noun === "person" ? "people" : `${noun}s`}`).join(" · ")} for “${q}”` : `Nothing matches “${q}”.`}>

    {scope === "all" && (total ? <div className="search-all">
      {topicResults.length > 0 && <section className="search-section" aria-labelledby="topics-heading">
        <div className="section-head"><h2 id="topics-heading">Topics</h2>{topicResults.length > PREVIEW.topics && <Link href={href({ type: "topics" })}>All {topicResults.length} →</Link>}</div>
        <TopicPills items={topicResults.slice(0, PREVIEW.topics).map(({ topic }) => topic)}/>
      </section>}
      {people.length > 0 && <section className="search-section" aria-labelledby="people-heading">
        <div className="section-head"><h2 id="people-heading">People</h2>{people.length > PREVIEW.people && <Link href={href({ type: "people" })}>All {people.length.toLocaleString()} →</Link>}</div>
        <ul className="people-grid">{people.slice(0, PREVIEW.people).map(personRow)}</ul>
      </section>}
      {paperResults.length > 0 && <section className="search-section" aria-labelledby="papers-heading">
        <div className="section-head"><h2 id="papers-heading">Papers</h2>{paperResults.length > PREVIEW.papers && <Link href={href({ type: "papers" })}>All {paperResults.length.toLocaleString()} →</Link>}</div>
        <ul className="paper-rows">{paperResults.slice(0, PREVIEW.papers).map(({ entry }) => <PaperRow key={entry.id} paper={paperItem(index, entry, terms)} terms={terms} showYear/>)}</ul>
      </section>}
      {talkResults.length > 0 && <section className="search-section" aria-labelledby="talks-heading">
        <div className="section-head"><h2 id="talks-heading">Talks</h2>{talkResults.length > PREVIEW.talks && <Link href={href({ type: "talks" })}>All {talkResults.length} →</Link>}</div>
        <ul className="talk-rows">{talkResults.slice(0, PREVIEW.talks).map((item) => <TalkRow key={item.talk.id} item={item} terms={terms} showYear/>)}</ul>
      </section>}
    </div> : <EmptyState/>)}

    {scope === "papers" && (() => {
      const { current, pages, start } = page(PAGE_SIZE.papers, paperResults.length);
      return <>
        <QueryForm key={`${year}|${theme?.slug}`} className="page-search search-filter" path="/search">
          <input type="hidden" name="q" value={q}/><input type="hidden" name="type" value="papers"/>
          {sort === "newest" && <input type="hidden" name="sort" value="newest"/>}
          <AutoSubmitSelect name="year" label="Meeting" value={year} options={[
            { value: "", label: "All meetings" }, ...[...years].reverse().map((option) => ({ value: String(option), label: `CCN ${option}` })),
          ]}/>
          <AutoSubmitSelect name="theme" label="Theme" value={theme?.slug || ""} options={[
            { value: "", label: "All themes" }, ...themes.map((topic) => ({ value: topic.slug, label: `${topic.label} (${themeCount(topic.slug).toLocaleString()})` })),
          ]}/>
          <noscript><button type="submit">Filter</button></noscript>
          <GlassTrack as="nav" className="segmented segmented-small" label="Sort papers">
            <Link href={href({ sort: undefined, page: undefined })} aria-current={sort === "relevance" ? "true" : undefined}>Best match</Link>
            <Link href={href({ sort: "newest", page: undefined })} aria-current={sort === "newest" ? "true" : undefined}>Newest</Link>
          </GlassTrack>
        </QueryForm>
        {paperResults.length ? <>
          <p className="search-count">{(start + 1).toLocaleString()}–{Math.min(start + PAGE_SIZE.papers, paperResults.length).toLocaleString()} of {paperResults.length.toLocaleString()} papers
            {(year || theme) && <> · <Link href={href({ year: undefined, theme: undefined, page: undefined })}>Clear filters</Link></>}</p>
          <ul className="paper-rows">{paperResults.slice(start, start + PAGE_SIZE.papers).map(({ entry }) => <PaperRow key={entry.id} paper={paperItem(index, entry, terms)} terms={terms} showYear={!year}/>)}</ul>
          <Pagination current={current} total={pages} href={(target) => href({ page: String(target) })} label="Paper result pages"/>
        </> : <EmptyState/>}
      </>;
    })()}

    {scope === "people" && (() => {
      const { current, pages, start } = page(PAGE_SIZE.people, people.length);
      return people.length ? <>
        <p className="search-count">People whose names or papers match. Matching never infers roles such as PI.</p>
        <ul className="people-grid">{people.slice(start, start + PAGE_SIZE.people).map(personRow)}</ul>
        <Pagination current={current} total={pages} href={(target) => href({ page: String(target) })} label="People result pages"/>
      </> : <EmptyState/>;
    })()}

    {scope === "topics" && (topicResults.length ? <ul className="search-topic-list">{topicResults.map(({ topic, reason }) => <li key={topic.slug}>
      <Link href={`/topics/${topic.slug}`}>{topic.label}</Link>
      <small>{[topic.kind === "subtopic" && topic.parent ? `In ${topic.parent}` : "Theme", `${topic.count.toLocaleString()} papers`, /^(Theme|Topic in)/.test(reason) ? "" : reason].filter(Boolean).join(" · ")}</small>
    </li>)}</ul> : <EmptyState/>)}

    {scope === "talks" && (talkResults.length
      ? <ul className="talk-rows">{talkResults.map((item) => <TalkRow key={item.talk.id} item={item} terms={terms} showYear showSession/>)}</ul>
      : <EmptyState/>)}
  </Page>;
}

type Props = { hints: Hint[]; idle: ReactNode };

const IDLE = "Papers, people, topics and talks from every CCN meeting.";

/** The page head as on every list page (title, line, the search field, then result types), then the results. */
function Page({ q, scope, hints, summary, tabs, children }: { q: string; scope?: string; hints: Hint[]; summary: string; tabs?: ReactNode; children?: ReactNode }) {
  return <>
    <div className="page-head">
      <header className="page-intro"><h1>Search</h1><p>{summary}</p></header>
      <div className="search-box">
        <HomeSearch key={q} defaultQuery={q} scope={scope} hints={q ? [] : hints}/>
      </div>
      {tabs}
    </div>
    {children}
  </>;
}

function Live({ hints, idle }: Props) {
  const search = useSearchParams();
  const params: Params = { q: search.get("q") || "", type: search.get("type") || "", year: search.get("year") || "", theme: search.get("theme") || "", sort: search.get("sort") || "", page: search.get("page") || "" };
  const q = params.q.trim();
  const { index, failed } = useSearchIndex(["people", "talks", "abstracts"], Boolean(q));
  const key = JSON.stringify(params);
  const results = useMemo(() => (q && index ? <Results index={index} params={params} hints={hints}/> : null), [index, key, hints]); // params is derived from key
  const scope = scopes.some((item) => item.value === params.type) && params.type !== "all" ? params.type : undefined;
  if (!q) return <Page q="" hints={hints} summary={IDLE}>{idle}</Page>;
  return results || <Page q={q} scope={scope} hints={hints} summary={failed ? "Search could not load. Check your connection and reload." : `Searching for “${q}”…`}/>;
}

/**
 * The search page. Before a search it shows where to go instead (built ahead of time); a search
 * runs here, over the published index, with the ranking the whole site uses.
 */
export default function SearchBrowser(props: Props) {
  return <Suspense fallback={<Page q="" hints={props.hints} summary={IDLE}>{props.idle}</Page>}><Live {...props}/></Suspense>;
}
