import { papers, researchers, years, type Paper } from "@/lib/data";
import { THEMES, UNCLASSIFIED_COLOR, themeByLabel, topicSlug } from "@/lib/taxonomy";

/* ---------- Topics: themes and their fine-grained subtopics ---------- */

export type Topic = {
  slug: string; label: string; kind: "theme" | "subtopic"; parent: string | null;
  color: string; description: string; papers: Paper[];
};

export function themesOf(paper: Paper) {
  return paper.tags?.length ? paper.tags.filter((tag) => tag.level === "theme").map((tag) => tag.label) : paper.inferred_topics || [];
}

function subtopicsOf(paper: Paper) {
  return (paper.tags || []).filter((tag) => tag.level === "subtopic");
}

const byNewest = (a: Paper, b: Paper) => b.year - a.year || a.title.localeCompare(b.title);

export const topics: Topic[] = (() => {
  const result = new Map<string, Topic>();
  for (const info of THEMES) result.set(info.label, { ...info, kind: "theme", parent: null, papers: [] });
  for (const paper of papers) {
    for (const label of themesOf(paper)) result.get(label)?.papers.push(paper);
    for (const tag of subtopicsOf(paper)) {
      const parent = tag.parent || null;
      if (!result.has(tag.label)) {
        result.set(tag.label, { slug: topicSlug(tag.label), label: tag.label, kind: "subtopic", parent,
          color: (parent && themeByLabel.get(parent)?.color) || UNCLASSIFIED_COLOR,
          description: parent ? `A fine-grained topic within ${parent}.` : "A fine-grained topic.", papers: [] });
      }
      result.get(tag.label)!.papers.push(paper);
    }
  }
  return [...result.values()].filter((topic) => topic.papers.length).map((topic) => ({ ...topic, papers: topic.papers.sort(byNewest) }));
})();

export const themeTopics = topics.filter((topic) => topic.kind === "theme").sort((a, b) => b.papers.length - a.papers.length);
const topicByLabel = new Map(topics.map((topic) => [topic.label, topic]));
const topicBySlug = new Map(topics.map((topic) => [topic.slug, topic]));

export function findTopic(slug: string) { return topicBySlug.get(slug); }
export function topicForLabel(label: string) { return topicByLabel.get(label); }
export function topicHref(label: string) { const topic = topicByLabel.get(label); return topic ? `/topics/${topic.slug}` : null; }
export function topicColor(label: string) { return topicByLabel.get(label)?.color || themeByLabel.get(label)?.color || UNCLASSIFIED_COLOR; }

export function subtopicsFor(theme: Topic) {
  return topics.filter((topic) => topic.parent === theme.label).sort((a, b) => b.papers.length - a.papers.length);
}

export function topicYearShares(topic: Topic) {
  return years.map((year) => {
    const total = papers.filter((paper) => paper.year === year).length;
    const count = topic.papers.filter((paper) => paper.year === year).length;
    return { year, count, share: total ? count / total : 0 };
  });
}

export function topicResearchers(topic: Topic, limit = 8) {
  const ids = new Set(topic.papers.map((paper) => paper.id));
  return researchers
    .map((researcher) => ({ researcher, count: researcher.papers.filter((paper) => ids.has(paper.id)).length }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || b.researcher.papers.length - a.researcher.papers.length || a.researcher.name.localeCompare(b.researcher.name))
    .slice(0, limit);
}

/** Themes and subtopics that most often appear on the same papers. */
export function relatedTopics(topic: Topic, limit = 6) {
  const counts = new Map<string, number>();
  for (const paper of topic.papers) {
    for (const label of [...themesOf(paper), ...subtopicsOf(paper).map((tag) => tag.label)]) {
      if (label !== topic.label && label !== topic.parent) counts.set(label, (counts.get(label) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ topic: topicByLabel.get(label), count }))
    // A theme's own subtopics are listed separately on its page.
    .filter((item): item is { topic: Topic; count: number } => Boolean(item.topic) && item.topic!.parent !== topic.label)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/* ---------- Related papers ---------- */

const paperById = new Map(papers.map((paper) => [paper.id, paper]));
export function findPaper(id: string) { return paperById.get(id); }

export function relatedPapers(paper: Paper, limit = 5): Paper[] {
  const computed = (paper.related_papers || []).map((item) => paperById.get(item.id)).filter((item): item is Paper => Boolean(item));
  if (computed.length) return computed.slice(0, limit);
  // Fallback for datasets without pipeline neighbours: shared themes and subtopics.
  const mine = new Set([...themesOf(paper), ...subtopicsOf(paper).map((tag) => tag.label)]);
  if (!mine.size) return [];
  return papers
    .filter((other) => other.id !== paper.id)
    .map((other) => ({ other, overlap: [...themesOf(other), ...subtopicsOf(other).map((tag) => tag.label)].filter((label) => mine.has(label)).length }))
    .filter((item) => item.overlap > 1)
    .sort((a, b) => b.overlap - a.overlap || byNewest(a.other, b.other))
    .slice(0, limit)
    .map((item) => item.other);
}
