import { papers, researchers, talks, years, researcherForCredit, type Paper } from "@/lib/data";
import { themeTopics, themesOf, topicColor, topics, topicYearShares } from "@/lib/discovery";
import { interleave } from "@/lib/shuffle";
import { shortTheme } from "@/lib/taxonomy";
export { shortTheme };

/* Everything the home page shows is derived here from the archive, at build time. */

const latestYear = years.at(-1)!;
export const homeYear = latestYear;

/* ---------- The field as a Venn: papers by the disciplines they draw on ----------
   Each paper's discipline mix scores cognitive science, neuroscience and AI. A discipline counts toward the
   paper's region when it is at least FIELD_SHARE of the mix; papers with no scored mix are left out. */

export const FIELDS = [
  { key: "c", discipline: "Cognitive science", name: "Minds" },
  { key: "n", discipline: "Neuroscience", name: "Brains" },
  { key: "a", discipline: "Artificial intelligence", name: "Machines" },
] as const;
const FIELD_SHARE = 0.2;

/** Paper counts by region, keyed by the fields drawn on in FIELDS order ("c", "cn", "cna", …). */
export const fieldVenn = (() => {
  const regions: Record<string, number> = {};
  let placed = 0;
  for (const paper of papers) {
    const mix = paper.discipline_mix ?? {};
    const key = FIELDS.filter((field) => (mix[field.discipline] ?? 0) >= FIELD_SHARE).map((field) => field.key).join("");
    if (!key) continue;
    regions[key] = (regions[key] ?? 0) + 1;
    placed++;
  }
  return { regions, placed };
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

// A pool of each theme's best-fitting papers; each visit shows a shuffled FEATURED_SHOWN of them (PaperCarousel).
const FEATURED_THEMES = 6, FEATURED_EACH = 8;
export const FEATURED_SHOWN = 12;

/** Taken in turn from each theme, so neighbouring papers in the carousel differ in subject. */
export const featuredPapers = (() => {
  const latest = papers.filter((paper) => paper.year === latestYear && paper.abstract);
  const ranked = themeTopics
    .map((topic) => ({ topic, papers: latest.filter((paper) => themesOf(paper)[0] === topic.label)
      .sort((a, b) => themeFit(b, topic.label) - themeFit(a, topic.label) || scramble(a.id) - scramble(b.id)) }))
    .sort((a, b) => b.papers.length - a.papers.length).slice(0, FEATURED_THEMES);
  return Array.from({ length: FEATURED_EACH }, (_, round) => ranked.flatMap(({ topic, papers: list }) => list[round] ? [{ paper: list[round], theme: topic }] : [])).flat();
})();

/* ---------- People: one researcher from each of six tiers of paper count ----------
   Most researchers have a single paper, so equal-sized groups would fill half the row with them. The tiers instead
   follow the shape of the archive (PEOPLE_TIERS, fewest papers each tier admits), leaning the row toward the most
   published. Each tier contributes a pool of up to PEOPLE_POOL people, built into the page; HomePeople shows one
   from each pool, picked afresh on every visit. */

export type FeaturedPerson = { id: string; name: string; affiliation: string; theme: string; color: string; count: number };
const PEOPLE_TIERS = [10, 6, 4, 3, 2, 1];
const PEOPLE_POOL = 60;

export const peoplePools: FeaturedPerson[][] = (() => {
  const people = researchers.map((researcher) => {
    const theme = researcher.topicCounts[0]?.topic ?? "";
    return { id: researcher.id, name: researcher.name, affiliation: researcher.affiliations[0]?.affiliation ?? "",
      theme: theme ? shortTheme(theme) : "", color: topicColor(theme), count: researcher.papers.length };
  });
  return PEOPLE_TIERS.map((least, index) => people
    .filter((person) => person.count >= least && (index === 0 || person.count < PEOPLE_TIERS[index - 1]))
    // A stable scramble of ids picks each pool, so the sample does not lean on alphabetical order.
    .sort((a, b) => scramble(a.id) - scramble(b.id))
    .slice(0, PEOPLE_POOL))
    .filter((pool) => pool.length);
})();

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

// A pool of each kind, shuffled on every visit by the search box, so returning visitors see new examples.
const HINTS_EACH = 24, HINT_PAPERS = 30, HINT_TITLE_MAX = 56;

/** A topic, a person and a paper in turn, so the hints show every kind of thing the search finds. */
export const searchHints = (() => {
  const topicHints = topics.filter((topic) => topic.kind === "subtopic")
    .map((topic) => ({ topic, count: topic.papers.filter((paper) => paper.year === latestYear).length }))
    .sort((a, b) => b.count - a.count).slice(0, HINTS_EACH).map(({ topic }) => ({ kind: "Topic", text: topic.label }));
  // The most active researchers of the last three meetings.
  const recent = new Set(years.slice(-3));
  const personHints = researchers
    .map((researcher) => ({ researcher, count: researcher.papers.filter((paper) => recent.has(paper.year)).length }))
    .sort((a, b) => b.count - a.count || a.researcher.name.localeCompare(b.researcher.name))
    .slice(0, HINTS_EACH).map(({ researcher }) => ({ kind: "Researcher", text: researcher.name }));
  const paperHints = papers.filter((paper) => paper.year === latestYear && paper.abstract && paper.title.length <= HINT_TITLE_MAX)
    .sort((a, b) => scramble(a.id) - scramble(b.id)).slice(0, HINT_PAPERS).map((paper) => ({ kind: "Paper", text: paper.title }));
  return interleave([topicHints, personHints, paperHints]);
})();
