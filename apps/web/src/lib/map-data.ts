/** The two research maps as the page draws them, built from the pipeline's map files and published as JSON (app/data/map-*). */
import type { MapNodeData, MapTheme } from "@/app/map/ResearchMap";
import { loadPaperMap, researcherForCredit, researcherForKey, seniorMap, type Paper } from "@/lib/data";
import { findPaper, themeTopics } from "@/lib/discovery";

/** Themes in a fixed order; each dot carries its alignment with them as [theme index, score] pairs. */
export const THEMES: MapTheme[] = themeTopics.map((topic) => ({ theme: topic.label, slug: topic.slug }));
const themeIndex = new Map(THEMES.map((item, index) => [item.theme, index]));

/** How strongly a paper is about each theme: its tag scores (official topic areas score highest). */
function paperScores(paper: Paper) {
  const scores = new Map<number, number>();
  for (const tag of paper.tags || []) {
    const index = tag.level === "theme" ? themeIndex.get(tag.label) : undefined;
    if (index !== undefined) scores.set(index, Math.max(scores.get(index) || 0, tag.score ?? 0));
  }
  return scores;
}
const pairs = (scores: Map<number, number>): [number, number][] =>
  [...scores].filter(([, score]) => score >= .01).map(([index, score]) => [index, Math.round(score * 100) / 100]);

/** A researcher's alignment with a theme is the average of that theme's score over all their CCN papers. */
function personScores(papers: Paper[]) {
  const totals = new Map<number, number>();
  for (const paper of papers) paperScores(paper).forEach((score, index) => totals.set(index, (totals.get(index) || 0) + score));
  totals.forEach((total, index) => totals.set(index, total / Math.max(1, papers.length)));
  return totals;
}


export function peopleNodes(): { nodes: MapNodeData[]; intro: string } | null {
  if (!seniorMap?.people.length) return null;
  const listed = seniorMap.people.flatMap((person) => { const researcher = researcherForKey(person.key); return researcher ? [{ person, id: researcher.id }] : []; });
  const indexByKey = new Map(listed.map(({ person }, index) => [person.key, index]));
  const nodes = listed.map(({ person, id }): MapNodeData => ({
    id,
    align: pairs(personScores(researcherForKey(person.key)!.papers)),
    name: person.name,
    detail: person.affiliation,
    x: person.x,
    y: -person.y,
    theme: person.primary_theme || "Unclassified",
    weight: person.senior_papers,
    totalPapers: person.total_papers,
    years: [...new Set(researcherForKey(person.key)!.papers.map((paper) => paper.year))].sort((a, b) => a - b),
    neighbors: person.neighbors.flatMap((key) => indexByKey.get(key) ?? []),
    links: person.collaborators.flatMap(({ key, papers }) => indexByKey.has(key) ? [{ node: indexByKey.get(key)!, count: papers }] : []),
    papers: person.recent_senior_papers.flatMap((paperId) => { const paper = findPaper(paperId); return paper ? [{ id: paperId, title: paper.title, year: paper.year }] : []; }),
  }));
  return { nodes,
    intro: `People doing similar work sit close together. Shown: researchers who were last author on ${seniorMap.criteria.min_senior_papers} or more CCN papers, sized by how many.` };
}

export function paperNodes(): { nodes: MapNodeData[]; intro: string } | null {
  const paperMap = loadPaperMap();
  if (!paperMap?.papers.length) return null;
  const listed = paperMap.papers.flatMap((item) => { const paper = findPaper(item.id); return paper ? [{ item, paper }] : []; });
  const indexById = new Map(listed.map(({ item }, index) => [item.id, index]));
  const nodes = listed.map(({ item, paper }): MapNodeData => ({
    id: paper.id,
    align: pairs(paperScores(paper)),
    name: paper.title,
    x: item.x,
    y: -item.y,
    theme: item.primary_theme || "Unclassified",
    weight: 0,
    years: [paper.year],
    neighbors: item.neighbors.flatMap((id) => indexById.get(id) ?? []),
    links: item.shared.flatMap(({ id, authors }) => indexById.has(id) ? [{ node: indexById.get(id)!, count: authors }] : []),
    authors: paper.authors.map((author) => ({ name: author.name, id: researcherForCredit(author)?.id || null })),
  }));
  return { nodes,
    intro: "Papers on similar work sit close together. Pick one to see the papers it shares authors with and the most similar papers." };
}
