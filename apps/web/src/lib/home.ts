import { papers, researchers, talks, years, researcherForCredit, type Paper } from "@/lib/data";
import { themeTopics, themesOf, topics, topicYearShares, type Topic } from "@/lib/discovery";
import { shortTheme } from "@/lib/taxonomy";
export { shortTheme };

/* Everything the home page shows is derived here from the archive, at build time. */

const latestYear = years.at(-1)!;
export const homeYear = latestYear;

/* ---------- Theme network ----------
   Nodes are the themes, sized by papers. Each starts at the centroid of its papers on the paper map
   (so related themes begin near each other), then nodes are nudged apart until none overlap.
   Edges join themes that share papers, weighted by co-occurrence normalised for size, keeping each
   theme's two strongest links. */

export type NetworkNode = { slug: string; label: string; short: string; color: string; papers: number; x: number; y: number; r: number; labelled: boolean; labelAt: LabelSpot };
export type LabelSpot = "below" | "above" | "right" | "left";
export type NetworkEdge = { a: string; b: string; shared: number; strength: number };


export const NETWORK_SIZE = { width: 560, height: 500 };

export const themeNetwork = (() => {
  const { width, height } = NETWORK_SIZE;
  const pad = 64;
  const max = Math.max(...themeTopics.map((topic) => topic.papers.length));
  const centroid = (topic: Topic) => {
    const placed = topic.papers.filter((paper) => Number.isFinite(paper.projection_x) && Number.isFinite(paper.projection_y));
    return placed.length
      ? [placed.reduce((sum, paper) => sum + paper.projection_x!, 0) / placed.length, placed.reduce((sum, paper) => sum + paper.projection_y!, 0) / placed.length]
      : [0, 0];
  };
  // Rotate onto the centroids' principal axes, so the spread runs across the frame rather than along a diagonal.
  const placed = themeTopics.map((topic) => ({ topic, at: centroid(topic) }));
  const meanX = placed.reduce((sum, { at }) => sum + at[0], 0) / placed.length;
  const meanY = placed.reduce((sum, { at }) => sum + at[1], 0) / placed.length;
  let [sxx, syy, sxy] = [0, 0, 0];
  for (const { at } of placed) { const [dx, dy] = [at[0] - meanX, at[1] - meanY]; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const raw = placed.map(({ topic, at }) => {
    const [dx, dy] = [at[0] - meanX, at[1] - meanY];
    return { topic, at: [dx * Math.cos(angle) + dy * Math.sin(angle), -dx * Math.sin(angle) + dy * Math.cos(angle)] };
  });
  // A few far-apart themes would squeeze the rest into the middle, so each axis blends rank (even spread)
  // with the true position (real distances). Order along both axes is kept from the data.
  const spread = (axis: 0 | 1) => {
    const values = raw.map(({ at }) => at[axis]);
    const [low, high] = [Math.min(...values), Math.max(...values)];
    const order = [...values].sort((a, b) => a - b);
    return values.map((value) => 0.65 * (order.indexOf(value) / (values.length - 1)) + 0.35 * ((value - low) / ((high - low) || 1)));
  };
  const [spreadX, spreadY] = [spread(0), spread(1)];

  // The largest themes always carry a label; the rest show theirs on hover or focus.
  const labelled = new Set(themeTopics.slice(0, 8).map((topic) => topic.label));
  const nodes: NetworkNode[] = raw.map(({ topic }, index) => ({
    slug: topic.slug, label: topic.label, short: shortTheme(topic.label), color: topic.color, papers: topic.papers.length,
    x: pad + spreadX[index] * (width - pad * 2), y: pad + (1 - spreadY[index]) * (height - pad * 2),
    r: 10 + 26 * Math.sqrt(topic.papers.length / max), labelled: labelled.has(topic.label), labelAt: "below" as LabelSpot,
  }));
  const targets = nodes.map((node) => [node.x, node.y]);
  // Deterministic relaxation: push overlapping nodes apart (leaving room for a label), pull gently home.
  for (let step = 0; step < 400; step += 1) {
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const [a, b] = [nodes[i], nodes[j]];
        const dx = b.x - a.x || 0.01, dy = b.y - a.y || 0.01;
        const distance = Math.hypot(dx, dy);
        const gap = a.r + b.r + 26;
        if (distance < gap) {
          const push = (gap - distance) / 2 / distance;
          a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
        }
      }
    }
    nodes.forEach((node, index) => {
      node.x += (targets[index][0] - node.x) * 0.02;
      node.y += (targets[index][1] - node.y) * 0.02;
      node.x = Math.min(width - node.r - 8, Math.max(node.r + 8, node.x));
      node.y = Math.min(height - node.r - 22, Math.max(node.r + 8, node.y));
    });
  }

  const counts = new Map(themeTopics.map((topic) => [topic.label, topic.papers.length]));
  const shared = new Map<string, number>();
  for (const paper of papers) {
    const labels = [...new Set(themesOf(paper))].filter((label) => counts.has(label)).sort();
    for (let i = 0; i < labels.length; i += 1) for (let j = i + 1; j < labels.length; j += 1) {
      const key = `${labels[i]}\u0000${labels[j]}`;
      shared.set(key, (shared.get(key) || 0) + 1);
    }
  }
  const all = [...shared.entries()].map(([key, count]) => {
    const [a, b] = key.split("\u0000");
    return { a, b, shared: count, strength: count / Math.sqrt(counts.get(a)! * counts.get(b)!) };
  });
  const keep = new Set<string>();
  for (const topic of themeTopics) {
    all.filter((edge) => edge.a === topic.label || edge.b === topic.label)
      .sort((x, y) => y.strength - x.strength).slice(0, 2)
      .forEach((edge) => keep.add(`${edge.a}\u0000${edge.b}`));
  }
  const bySlug = new Map(themeTopics.map((topic) => [topic.label, topic.slug]));
  const edges: NetworkEdge[] = all.filter((edge) => keep.has(`${edge.a}\u0000${edge.b}`))
    .map((edge) => ({ ...edge, a: bySlug.get(edge.a)!, b: bySlug.get(edge.b)! }));
  // Labels sit under their disc unless that spot is taken by another label or disc, or leaves the frame;
  // then they try above, right and left in turn.
  type Box = [number, number, number, number];
  const labelBox = (node: NetworkNode, at: LabelSpot): Box => {
    const w = node.short.length * 8.4 + 8; // sized for the larger phone labels, so placement holds at both sizes
    if (at === "right") return [node.x + node.r + 4, node.y - 8, node.x + node.r + 4 + w, node.y + 8];
    if (at === "left") return [node.x - node.r - 4 - w, node.y - 8, node.x - node.r - 4, node.y + 8];
    const y = at === "above" ? node.y - node.r - 18 : node.y + node.r + 2;
    return [node.x - w / 2, y, node.x + w / 2, y + 16];
  };
  const inFrame = (box: Box) => box[0] >= 0 && box[1] >= 0 && box[2] <= width && box[3] <= height;
  const hits = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const discBox = (node: NetworkNode): Box => [node.x - node.r, node.y - node.r, node.x + node.r, node.y + node.r];
  const taken: Box[] = [];
  for (const node of [...nodes].sort((a, b) => b.papers - a.papers)) {
    const others = nodes.filter((other) => other !== node).map(discBox);
    const clear = (box: Box) => inFrame(box) && ![...taken, ...others].some((other) => hits(box, other));
    const spots: LabelSpot[] = ["below", "above", "right", "left"];
    // No clear spot: take the in-frame spot that collides with the fewest labels and discs.
    const collisions = (at: LabelSpot) => { const box = labelBox(node, at); return (inFrame(box) ? 0 : 100) + [...taken, ...others].filter((other) => hits(box, other)).length; };
    node.labelAt = spots.find((at) => clear(labelBox(node, at))) || [...spots].sort((a, b) => collisions(a) - collisions(b))[0];
    if (node.labelled) taken.push(labelBox(node, node.labelAt));
  }
  const round = (value: number) => Math.round(value * 10) / 10;
  return { nodes: nodes.map((node) => ({ ...node, x: round(node.x), y: round(node.y), r: round(node.r) })), edges };
})();

/* ---------- Rising topics: subtopics whose share of papers grew most in the last two meetings ---------- */

export const risingTopics = (() => {
  const recent = new Set(years.slice(-2));
  const recentTotal = papers.filter((paper) => recent.has(paper.year)).length;
  const earlierTotal = papers.length - recentTotal;
  return topics.filter((topic) => topic.kind === "subtopic" && topic.papers.length >= 20)
    .map((topic) => {
      const recentCount = topic.papers.filter((paper) => recent.has(paper.year)).length;
      const lift = (recentCount / recentTotal) - ((topic.papers.length - recentCount) / earlierTotal);
      return { topic, recentCount, lift, trend: topicYearShares(topic) };
    })
    .filter((item) => item.lift > 0)
    .sort((a, b) => b.lift - a.lift)
    .slice(0, 5);
})();
export const risingSpan = `${years.at(-2)}–${String(latestYear).slice(2)}`;

/* ---------- Featured papers: the most representative papers of the leading themes at the latest meeting ---------- */

// Every paper filed under a CCN topic area scores the same, so ties go to the paper with more
// evidence for the theme, then to a stable scramble of ids (not the alphabet, which favours "A …").
function themeFit(paper: Paper, label: string) {
  const tag = paper.tags?.find((item) => item.level === "theme" && item.label === label);
  return (tag?.score ?? 0) * 100 + (tag?.evidence?.length ?? 0);
}
const scramble = (id: string) => [...id].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);

const FEATURED_THEMES = 6, FEATURED_EACH = 2;

/** Taken in turn from each theme, so neighbouring papers in the carousel differ in subject. */
export const featuredPapers = (() => {
  const latest = papers.filter((paper) => paper.year === latestYear && paper.abstract);
  const ranked = themeTopics
    .map((topic) => ({ topic, papers: latest.filter((paper) => themesOf(paper)[0] === topic.label)
      .sort((a, b) => themeFit(b, topic.label) - themeFit(a, topic.label) || scramble(a.id) - scramble(b.id)) }))
    .sort((a, b) => b.papers.length - a.papers.length).slice(0, FEATURED_THEMES);
  return Array.from({ length: FEATURED_EACH }, (_, round) => ranked.flatMap(({ topic, papers: list }) => list[round] ? [{ paper: list[round], theme: topic }] : [])).flat();
})();

/* ---------- People: for each leading theme, whoever has the most papers in it over the last three meetings ---------- */

export const featuredPeople = (() => {
  const recent = new Set(years.slice(-3));
  const used = new Set<string>();
  return themeTopics.slice(0, 6).flatMap((topic) => {
    const ids = new Set(topic.papers.filter((paper) => recent.has(paper.year)).map((paper) => paper.id));
    const best = researchers
      .filter((researcher) => !used.has(researcher.id))
      .map((researcher) => ({ researcher, count: researcher.papers.filter((paper) => ids.has(paper.id)).length }))
      .sort((a, b) => b.count - a.count || b.researcher.papers.length - a.researcher.papers.length || a.researcher.name.localeCompare(b.researcher.name))[0];
    if (!best?.count) return [];
    used.add(best.researcher.id);
    return [{ researcher: best.researcher, theme: topic, count: best.count }];
  });
})();
export const peopleSpan = `${years.at(-3)}–${String(latestYear).slice(2)}`;

/* ---------- Talks: the most recent recorded keynotes ---------- */

export const recentTalks = talks
  .filter((talk) => talk.recording_url && talk.title && (talk.kind === "keynote" || talk.kind === "tutorial"))
  .sort((a, b) => b.year - a.year || Number(b.kind === "keynote") - Number(a.kind === "keynote"))
  .slice(0, 3)
  .map((talk) => ({ talk, speakers: talk.speakers.map((speaker) => ({ name: speaker.name, id: researcherForCredit(speaker)?.id ?? null })) }));

/* ---------- Suggested searches: the largest subtopics at the latest meeting ---------- */

export const suggestedTopics = topics
  .filter((topic) => topic.kind === "subtopic")
  .map((topic) => ({ topic, count: topic.papers.filter((paper) => paper.year === latestYear).length }))
  .sort((a, b) => b.count - a.count)
  .slice(0, 3)
  .map(({ topic }) => topic);

/* ---------- Search hints: what the home search bar types out while it waits ---------- */

const HINTS_EACH = 6, HINT_TITLE_MAX = 56;

/** A topic, a person and a paper in turn, so the hints show every kind of thing the search finds. */
export const searchHints = (() => {
  const topicHints = topics.filter((topic) => topic.kind === "subtopic")
    .map((topic) => ({ topic, count: topic.papers.filter((paper) => paper.year === latestYear).length }))
    .sort((a, b) => b.count - a.count).slice(0, HINTS_EACH).map(({ topic }) => ({ kind: "Topic", text: topic.label }));
  const personHints = featuredPeople.slice(0, HINTS_EACH).map(({ researcher }) => ({ kind: "Researcher", text: researcher.name }));
  const paperHints = papers.filter((paper) => paper.year === latestYear && paper.abstract && paper.title.length <= HINT_TITLE_MAX)
    .sort((a, b) => scramble(a.id) - scramble(b.id)).slice(0, HINTS_EACH).map((paper) => ({ kind: "Paper", text: paper.title }));
  return topicHints.flatMap((hint, index) => [hint, personHints[index], paperHints[index]].filter(Boolean));
})();
