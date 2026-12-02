"use client";

import { Suspense, useMemo } from "react";
import Link from "@/app/components/SiteLink";
import { useSearchParams } from "next/navigation";
import Pagination from "@/app/components/Pagination";
import PersonRow from "@/app/components/PersonRow";
import QueryForm, { queryHref } from "@/app/components/QueryForm";
import SearchInput from "@/app/components/SearchInput";
import { directoryView, topicColorIn, type DirectoryView, type TopicEntry } from "@/lib/search";
import { useSearchIndex } from "@/lib/use-index";

type View = DirectoryView;

function Body({ view, topics, status }: { view: View; topics: TopicEntry[]; status: "ready" | "loading" | "failed" }) {
  const { q } = view;
  return <>
    <div className="page-head">
      <header className="page-intro">
        <h1>People</h1>
        <p>{status === "loading" ? "Finding people…" : status === "failed" ? "People could not be loaded. Check your connection and reload."
          : `${view.matched.toLocaleString()} ${q ? "matching researchers" : "researchers from CCN papers"}.`}</p>
      </header>
      <QueryForm className="search-field page-search" role="search" path="/researchers">
        <SearchInput id="directory-filter" value={q} label="Filter people by name, institution or theme" placeholder="Name, institution or theme"/>
        <noscript><button type="submit">Filter</button></noscript>
      </QueryForm>
    </div>
    {/* One row per person: who, where, and what they mostly work on. */}
    {status === "ready" && <ul className="people-grid" aria-label="Researcher directory">{view.people.map((person) =>
      <PersonRow key={person.id} person={person} color={topicColorIn(topics, person.themes[0]?.[0] || "")} detail={`${person.papers.length} ${person.papers.length === 1 ? "paper" : "papers"}`}/>)}</ul>}
    {status === "ready" && !view.people.length && <div className="empty-state"><h2>No people found</h2><p>Try another spelling, or <Link href={queryHref("/search", { type: "people", q })}>search by research interests</Link>.</p></div>}
    {status === "ready" && <Pagination current={view.current} total={view.pages} href={(target) => queryHref("/researchers", { q, page: String(target) })} label="Directory pages"/>}
  </>;
}

function Live({ initial, topics }: { initial: View; topics: TopicEntry[] }) {
  const params = useSearchParams();
  const q = params.get("q") || "", page = params.get("page") || "";
  const active = Boolean(q || page);
  const { index, failed } = useSearchIndex(["people"], active);
  const view = useMemo(() => (active && index?.people ? directoryView(index.people, q, page) : null), [active, index, q, page]);
  if (!active) return <Body view={initial} topics={topics} status="ready"/>;
  return <Body view={view || { ...initial, q, people: [] }} topics={topics} status={view ? "ready" : failed ? "failed" : "loading"}/>;
}

/** The People directory. The build renders its first page; other pages and filters are computed here from the index. */
export default function PeopleBrowser({ initial, topics }: { initial: View; topics: TopicEntry[] }) {
  return <Suspense fallback={<Body view={initial} topics={topics} status="ready"/>}><Live initial={initial} topics={topics}/></Suspense>;
}
