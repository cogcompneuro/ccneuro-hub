/** The two research maps as the page draws them, built from the pipeline's map files and published as JSON (app/data/map-*). */
import type { MapNodeData, MapTheme } from "@/app/map/ResearchMap";
import { loadPaperMap, researcherForCredit, researcherForKey, researcherMap, type Paper } from "@/lib/data";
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

/** How many nearby dots each dot lists: the tags around a selection and "Nearby on the map" in its panel. */
const NEARBY = 8;

/**
 * Each dot's nearest dots on the map itself (2D distance in the t-SNE layout), nearest first, as indices. These are
 * what you see beside it, whether or not the two share authors, so they are where new connections turn up.
 */
export function nearestOnMap(points: { x: number; y: number }[], count = NEARBY): number[][] {
  return points.map((point, self) => {
    const best: { index: number; distance: number }[] = [];
    points.forEach((other, index) => {
      if (index === self) return;
      const distance = (other.x - point.x) ** 2 + (other.y - point.y) ** 2;
      if (best.length === count && distance >= best[count - 1].distance) return;
      let at = best.length;
      while (at > 0 && best[at - 1].distance > distance) at--;
      best.splice(at, 0, { index, distance });
      if (best.length > count) best.pop();
    });
    return best.map(({ index }) => index);
  });
}

const INTRO = (noun: string) => `Explore the space of CCN ${noun} and the connections between them.`;

function buildPeopleNodes(): { nodes: MapNodeData[]; intro: string } | null {
  if (!researcherMap?.people.length) return null;
  const listed = researcherMap.people.flatMap((person) => { const researcher = researcherForKey(person.key); return researcher ? [{ person, id: researcher.id }] : []; });
  const indexByKey = new Map(listed.map(({ person }, index) => [person.key, index]));
  const nodes = listed.map(({ person, id }): MapNodeData => ({
    id,
    align: pairs(personScores(researcherForKey(person.key)!.papers)),
    name: person.name,
    detail: person.affiliation,
    x: person.x,
    y: -person.y,
    theme: person.primary_theme || "Unclassified",
    // Dots are sized by how many CCN papers someone has.
    weight: person.total_papers,
    years: [...new Set(researcherForKey(person.key)!.papers.map((paper) => paper.year))].sort((a, b) => a - b),
    neighbors: [],
    links: person.collaborators.flatMap(({ key, papers }) => indexByKey.has(key) ? [{ node: indexByKey.get(key)!, count: papers }] : []),
    papers: person.recent_papers.flatMap((paperId) => { const paper = findPaper(paperId); return paper ? [{ id: paperId, title: paper.title, year: paper.year }] : []; }),
  }));
  nearestOnMap(nodes).forEach((nearest, index) => { nodes[index].neighbors = nearest; });
  return { nodes, intro: INTRO("researchers") };
}

function buildPaperNodes(): { nodes: MapNodeData[]; intro: string } | null {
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
    neighbors: [],
    links: item.shared.flatMap(({ id, authors }) => indexById.has(id) ? [{ node: indexById.get(id)!, count: authors }] : []),
    authors: paper.authors.map((author) => ({ name: author.name, id: researcherForCredit(author)?.id || null })),
  }));
  nearestOnMap(nodes).forEach((nearest, index) => { nodes[index].neighbors = nearest; });
  return { nodes, intro: INTRO("papers") };
}

/** Built once per build worker: every paper and profile page asks for its neighbourhood. */
function once<T>(build: () => T): () => T {
  let value: { built: T } | undefined;
  return () => (value ??= { built: build() }).built;
}
export const peopleNodes = once(buildPeopleNodes);
export const paperNodes = once(buildPaperNodes);
const indexOf = (nodes: () => { nodes: MapNodeData[] } | null) => once(() => new Map((nodes()?.nodes || []).map((node, index) => [node.id, index])));
const paperIndex = indexOf(paperNodes), personIndex = indexOf(peopleNodes);

/** A dot's surroundings for a mini-map: its nearest dots (nearest first) and the other dots in the same window. */
export type Neighbourhood = {
  center: { x: number; y: number };
  nearby: { node: MapNodeData; linked: boolean }[];
  /** Every other dot inside the window the nearby dots span, so the mini-map shows how crowded the area is. */
  around: { x: number; y: number }[];
};

function neighbourhood(nodes: MapNodeData[] | undefined, index: number | undefined): Neighbourhood | null {
  const node = index === undefined ? undefined : nodes?.[index];
  if (!nodes || !node || !node.neighbors.length) return null;
  const linked = new Set(node.links.map(({ node: other }) => other));
  const nearby = node.neighbors.map((other) => ({ node: nodes[other], linked: linked.has(other) }));
  const reach = 1.25 * Math.max(...nearby.map(({ node: other }) => Math.max(Math.abs(other.x - node.x), Math.abs(other.y - node.y))));
  const shown = new Set([index, ...node.neighbors]);
  const around = nodes.flatMap((other, at) => !shown.has(at) && Math.abs(other.x - node.x) <= reach && Math.abs(other.y - node.y) <= reach ? [{ x: other.x, y: other.y }] : []);
  return { center: { x: node.x, y: node.y }, nearby, around };
}

/** The papers nearest a paper on the paper map, or null when it is not on the map. */
export const paperNeighbourhood = (id: string) => neighbourhood(paperNodes()?.nodes, paperIndex().get(id));
/** The researchers nearest someone on the researcher map, or null when they are not on it. */
export const personNeighbourhood = (id: string) => neighbourhood(peopleNodes()?.nodes, personIndex().get(id));
