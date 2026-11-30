import Link from "@/app/components/SiteLink";
import { notFound } from "next/navigation";
import GlassPanel from "@/app/components/GlassPanel";
import ResearcherChip from "@/app/components/ResearcherChip";
import Sparkline from "@/app/components/Sparkline";
import { findTopic, relatedTopics, subtopicsFor, topicForLabel, topicResearchers, topicYearShares, topics } from "@/lib/discovery";
import { paperRow } from "@/lib/search-index";
import TopicPapers from "./TopicPapers";

const PAGE_SIZE = 20;

export const dynamicParams = false;
export function generateStaticParams() { return topics.map((topic) => ({ slug: topic.slug })); }

export default async function TopicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const topic = findTopic(slug);
  if (!topic) notFound();
  const parent = topic.parent ? topicForLabel(topic.parent) : undefined;
  // A theme lists its finer topics; a finer topic lists its siblings, so the row always offers somewhere to go next.
  const nearby = topic.kind === "theme" ? subtopicsFor(topic) : parent ? subtopicsFor(parent).filter((item) => item.slug !== topic.slug) : [];
  const related = relatedTopics(topic, 6);
  const shares = topicYearShares(topic);
  const people = topicResearchers(topic, 6);
  const researcherCount = new Set(topic.papers.flatMap((paper) => paper.authors.map((author) => author.provisional_researcher_id || author.name))).size;
  const active = shares.filter((item) => item.count);
  const peak = shares.reduce((best, item) => (item.share > best.share ? item : best), shares[0]);


  return <div className="shell page-section topic-page">
    <nav className="breadcrumbs" aria-label="Breadcrumb"><ol>
      <li><Link href="/topics">Topics</Link></li>
      {parent && <li><Link href={`/topics/${parent.slug}`}>{parent.label}</Link></li>}
      <li aria-current="page">{topic.label}</li>
    </ol></nav>

    <header className="topic-head">
      <div className="page-intro">
        <h1>{topic.label}</h1>
        <p className="topic-stats">{topic.papers.length.toLocaleString()} papers · {researcherCount.toLocaleString()} researchers · {active.length} {active.length === 1 ? "meeting" : "meetings"}</p>
      </div>
      <figure className="topic-trend">
        <Sparkline values={shares} color="currentColor" label={`${topic.label}: share of papers per meeting`} width={320} height={80}/>
        <figcaption>Share of each meeting’s papers{peak?.share ? ` · peak ${peak.year}` : ""} · <Link href="/trends">Trends</Link></figcaption>
      </figure>
    </header>

    {nearby.length > 0 && <nav className="topic-nearby" aria-label={topic.kind === "theme" ? `Topics within ${topic.label}` : `More in ${parent?.label}`}>
      <span>{topic.kind === "theme" ? "Topics within" : `More in ${parent?.label}`}</span>
      <ul>{nearby.map((item) => <li key={item.slug}><Link href={`/topics/${item.slug}`}>{item.label}<small>{item.papers.length}</small></Link></li>)}</ul>
    </nav>}

    <div className="topic-layout">
      <section aria-labelledby="topic-papers-heading">
        <TopicPapers slug={topic.slug} label={topic.label} meetings={[...shares].reverse().filter((item) => item.count).map(({ year, count }) => ({ year, count }))}
          initial={{ year: "", rows: topic.papers.slice(0, PAGE_SIZE).map((paper) => paperRow(paper)), count: topic.papers.length, current: 1, pages: Math.max(1, Math.ceil(topic.papers.length / PAGE_SIZE)) }}/>
      </section>
      <aside className="topic-aside">
        {people.length > 0 && <GlassPanel title="Most active researchers" level={2}>
          <div className="person-list">{people.map(({ researcher, count }) => <ResearcherChip key={researcher.id} id={researcher.id} name={researcher.name} meta={`${count} ${count === 1 ? "paper" : "papers"} here`}/>)}</div>
        </GlassPanel>}
        {related.length > 0 && <GlassPanel title="Often appears with" level={2}>
          <ul className="topic-related">{related.map(({ topic: item }) => <li key={item.slug}><Link href={`/topics/${item.slug}`}>{item.label}</Link></li>)}</ul>
        </GlassPanel>}
      </aside>
    </div>
  </div>;
}
