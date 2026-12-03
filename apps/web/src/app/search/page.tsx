import Link from "@/app/components/SiteLink";
import { papers, researchers, talks } from "@/lib/data";
import { themeTopics, topics } from "@/lib/discovery";
import { searchHints, suggestedTopics } from "@/lib/home";
import { topicEntryFor } from "@/lib/search-index";
import SearchBrowser, { TopicPills } from "./SearchBrowser";

export default function Search() {
  // Before a search: where to go instead, and a few searches to try.
  const idle = <>
    <ul className="search-entries">{[
      { href: "/papers", label: "Papers", count: papers.length, note: "Every CCN paper since 2017" },
      { href: "/researchers", label: "People", count: researchers.length, note: "Profiles from authorship" },
      { href: "/topics", label: "Topics", count: topics.length, note: `${themeTopics.length} themes and their finer topics` },
      { href: "/talks", label: "Talks & Events", count: talks.length, note: "Keynotes, tutorials and events" },
    ].map((entry) => <li key={entry.href}><Link href={entry.href}>
      <strong>{entry.count.toLocaleString()}</strong><span>{entry.label}</span><small>{entry.note}</small>
    </Link></li>)}</ul>
    <section className="search-section" aria-labelledby="try-heading">
      <h2 className="search-label" id="try-heading">Popular topics</h2>
      <TopicPills items={suggestedTopics.flatMap((topic) => topicEntryFor(topic.label) ?? [])}/>
    </section>
  </>;
  return <div className="shell page-section search-page"><SearchBrowser hints={searchHints} idle={idle}/></div>;
}
