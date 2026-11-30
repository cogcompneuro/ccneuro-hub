import { papers } from "@/lib/data";
import { subtopicsFor, themesOf, themeTopics, topicYearShares } from "@/lib/discovery";
import TopicIndex, { type IndexTheme } from "./TopicIndex";

// Recent papers carry more theme tags each (about 2.15 in 2025–26 against 1.85 before), which would
// lift every theme's share at once. Dividing by each meeting's tags per paper makes the trend a share
// of that meeting's theme tags, so a theme only "grows" at the expense of others.
const tagsPerPaper = (() => {
  const totals = new Map<number, { tags: number; papers: number }>();
  for (const paper of papers) {
    const entry = totals.get(paper.year) || { tags: 0, papers: 0 };
    entry.tags += themesOf(paper).length; entry.papers += 1;
    totals.set(paper.year, entry);
  }
  return new Map([...totals].map(([year, { tags, papers: count }]) => [year, tags / Math.max(1, count) || 1]));
})();

export default function Topics() {
  const themes: IndexTheme[] = themeTopics.map((topic) => ({
    slug: topic.slug, label: topic.label, description: topic.description, count: topic.papers.length,
    subtopics: subtopicsFor(topic).map((item) => ({ slug: item.slug, label: item.label, count: item.papers.length })),
    trend: topicYearShares(topic).map(({ year, share }) => ({ year, share: share / (tagsPerPaper.get(year) || 1) })),
  }));
  return <div className="shell page-section topics-page">
    <TopicIndex themes={themes}>
      <header className="page-intro">
        <h1>Topics</h1>
      </header>
    </TopicIndex>
  </div>;
}
