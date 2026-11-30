"use client";

import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import AutoSubmitSelect from "@/app/components/AutoSubmitSelect";
import Pagination from "@/app/components/Pagination";
import PaperRow from "@/app/components/PaperRow";
import QueryForm, { queryHref } from "@/app/components/QueryForm";
import { paperItem, searchPapers, type PaperItem } from "@/lib/search";
import { useSearchIndex } from "@/lib/use-index";

const TOPIC_PAGE_SIZE = 20;
type View = { year: string; rows: PaperItem[]; count: number; current: number; pages: number };
type Props = { slug: string; label: string; meetings: { year: number; count: number }[]; initial: View };

function Body({ view, slug, label, meetings, status }: Omit<Props, "initial"> & { view: View; status: "ready" | "loading" | "failed" }) {
  const { year } = view;
  return <>
    <QueryForm key={year} className="topic-papers-head" path={`/topics/${slug}`}>
      <h2 id="topic-papers-heading">Papers <small>{status === "ready" ? `${view.count.toLocaleString()}${year ? ` at CCN ${year}` : ""}` : status === "loading" ? "…" : "could not be loaded"}</small></h2>
      <AutoSubmitSelect name="year" label="Meeting" value={year} options={[
        { value: "", label: "All meetings" },
        ...meetings.map((item) => ({ value: String(item.year), label: `CCN ${item.year} (${item.count})` })),
      ]}/>
      <noscript><button type="submit">Show</button></noscript>
    </QueryForm>
    {status === "ready" && <ul className="paper-rows">{view.rows.map((paper) => <PaperRow key={paper.id} paper={paper} showYear={!year}/>)}</ul>}
    {status === "ready" && <Pagination current={view.current} total={view.pages} href={(target) => queryHref(`/topics/${slug}`, { year: year || undefined, page: String(target) })} label={`${label} paper pages`}/>}
  </>;
}

function Live(props: Props) {
  const params = useSearchParams();
  const yearParam = params.get("year") || "", page = params.get("page") || "";
  const year = props.meetings.some((item) => String(item.year) === yearParam) ? yearParam : "";
  const active = Boolean(year || page);
  const { index, failed } = useSearchIndex([], active);
  const view = useMemo(() => {
    if (!active || !index) return null;
    const listed = searchPapers(index, "", { topic: props.label, year }, "newest").map(({ entry }) => entry);
    const pages = Math.max(1, Math.ceil(listed.length / TOPIC_PAGE_SIZE));
    const current = Math.min(Math.max(1, Number.parseInt(page, 10) || 1), pages);
    return { year, rows: listed.slice((current - 1) * TOPIC_PAGE_SIZE, current * TOPIC_PAGE_SIZE).map((entry) => paperItem(index, entry)), count: listed.length, current, pages };
  }, [active, index, props.label, year, page]);
  if (!active) return <Body {...props} view={props.initial} status="ready"/>;
  return <Body {...props} view={view || { ...props.initial, year, rows: [] }} status={view ? "ready" : failed ? "failed" : "loading"}/>;
}

/** A topic's papers, newest first. The build renders the first page; other pages and meetings are computed here. */
export default function TopicPapers(props: Props) {
  return <Suspense fallback={<Body {...props} view={props.initial} status="ready"/>}><Live {...props}/></Suspense>;
}
