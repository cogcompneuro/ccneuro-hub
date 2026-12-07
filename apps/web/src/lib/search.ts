/**
 * Search and listing logic shared by the build and the browser. The site is static, so the build
 * renders each list's default view with these functions and the browser runs the same functions
 * over the published index files (see lib/search-index.ts) for any other query, filter or page.
 * Nothing here may import lib/data.ts, which reads files from disk.
 */
import type { Talk } from "./data";
import { UNCLASSIFIED_COLOR, themeByLabel } from "./taxonomy";

/** A paper as the indexes carry it: what its row shows and what search reads, minus the abstract. */
export type PaperEntry = {
  id: string; title: string; year: number; poster: string | null;
  /** CCN's own label, from 2025 on: an 8-page proceedings paper or a 2-page extended abstract. */
  proceedings?: boolean; extendedAbstract?: boolean; fullText?: string; source?: string;
  /** A spotlight presentation (2026 on), and where its contributed talk sits on the talks page. */
  spotlight?: boolean; talk?: string;
  /** [published name, researcher page id or null], in author order. */
  authors: [string, string | null][];
  /** Theme labels in tag order (primary first); `official` are those set by a CCN topic area. */
  themes: string[]; official?: string[]; subtopics: string[]; keywords: string[];
};
export type TopicEntry = { slug: string; label: string; kind: "theme" | "subtopic"; parent: string | null; color: string; description: string; count: number };
export type PersonEntry = {
  id: string; name: string; variants: string[]; affiliations: string[];
  /** Ids of their papers, newest first. */
  papers: string[];
  /** Themes and finer topics across their papers, most frequent first. */
  themes: [string, number][]; subtopics: string[];
};
export type TalkSpeaker = { name: string; id: string | null };
export type TalkItem = { talk: Talk; speakers: TalkSpeaker[]; paper: { id: string; proceedings: boolean } | null };

/** Everything search can read. Abstracts are a separate, larger file, loaded only to search text. */
export type SearchIndex = { papers: PaperEntry[]; topics: TopicEntry[]; people?: PersonEntry[]; talks?: TalkItem[]; abstracts?: Record<string, string> };

/* ---------- Topic lookups ---------- */

const topicMaps = new WeakMap<TopicEntry[], { byLabel: Map<string, TopicEntry>; bySlug: Map<string, TopicEntry> }>();
function topicMap(topics: TopicEntry[]) {
  let maps = topicMaps.get(topics);
  if (!maps) topicMaps.set(topics, maps = { byLabel: new Map(topics.map((topic) => [topic.label, topic])), bySlug: new Map(topics.map((topic) => [topic.slug, topic])) });
  return maps;
}
export const topicByLabel = (topics: TopicEntry[], label: string) => topicMap(topics).byLabel.get(label);
export const topicBySlug = (topics: TopicEntry[], slug: string) => topicMap(topics).bySlug.get(slug);
export const topicColorIn = (topics: TopicEntry[], label: string) => topicByLabel(topics, label)?.color || themeByLabel.get(label)?.color || UNCLASSIFIED_COLOR;
export const topicHrefIn = (topics: TopicEntry[], label: string) => { const topic = topicByLabel(topics, label); return topic ? `/topics/${topic.slug}` : null; };
export const themeTopicsIn = (topics: TopicEntry[]) => topics.filter((topic) => topic.kind === "theme").sort((a, b) => b.count - a.count);

/* ---------- Text ---------- */

const STOPWORDS = new Set(["a", "an", "and", "for", "in", "of", "on", "the", "to", "with", "by", "from", "at", "or", "is", "are"]);

export function fold(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

export function searchTerms(query: string) {
  return [...new Set(fold(query).split(/[^\p{L}\p{N}]+/u).filter((term) => term.length > 1 && !STOPWORDS.has(term)))];
}

export function abstractSnippet(abstract: string, terms: string[], length = 260) {
  const folded = fold(abstract);
  const hit = terms.map((term) => folded.indexOf(term)).filter((index) => index >= 0).sort((a, b) => a - b)[0] ?? 0;
  const start = Math.max(0, hit - 60);
  const text = abstract.slice(start, start + length).trim();
  return `${start > 0 ? "…" : ""}${text}${start + length < abstract.length ? "…" : ""}`;
}

/* ---------- Papers ---------- */

export const byNewest = (a: PaperEntry, b: PaperEntry) => b.year - a.year || a.title.localeCompare(b.title);
// Poster numbers mix plain numbers (1010) and board codes (A10), so compare them naturally.
const posterOrder = new Intl.Collator("en", { numeric: true });
export const byPoster = (a: PaperEntry, b: PaperEntry) => (a.poster ? b.poster ? posterOrder.compare(a.poster, b.poster) : -1 : b.poster ? 1 : a.title.localeCompare(b.title));
/** Proceedings papers (2025 on) lead their meeting; papers from different meetings keep their order. */
export const proceedingsFirst = (a: PaperEntry, b: PaperEntry) => (a.year === b.year ? Number(Boolean(b.proceedings)) - Number(Boolean(a.proceedings)) : 0);

type IndexedPaper = { entry: PaperEntry; title: string; abstract: string; keywords: string; tags: string; authors: string };
const paperIndexes = new WeakMap<PaperEntry[], { abstracts?: Record<string, string>; rows: IndexedPaper[] }>();
function paperIndex(index: SearchIndex) {
  const cached = paperIndexes.get(index.papers);
  if (cached && cached.abstracts === index.abstracts) return cached.rows;
  const rows = index.papers.map((entry) => ({
    entry,
    title: fold(entry.title),
    abstract: fold(index.abstracts?.[entry.id] || ""),
    keywords: fold(entry.keywords.join(" ")),
    tags: fold([...entry.themes, ...entry.subtopics].join(" ")),
    authors: fold(entry.authors.map(([name]) => name).join(" ")),
  }));
  paperIndexes.set(index.papers, { abstracts: index.abstracts, rows });
  return rows;
}

/** `format` is "proceedings" or "abstract" (an extended abstract), as CCN labels them from 2025 on. */
export type PaperFilters = { year?: string; themes?: string[]; topic?: string; format?: string };
export const PAPER_FORMATS = [
  { value: "proceedings", label: "Proceedings" },
  { value: "abstract", label: "Extended abstracts" },
] as const;
export type ScoredPaper = { entry: PaperEntry; score: number };

/** Every term must match somewhere; titles, tags and authors outrank abstracts. Themes are slugs; `topic` is one topic's label. */
export function searchPapers(index: SearchIndex, query: string, filters: PaperFilters = {}, sort: "relevance" | "newest" = "relevance"): ScoredPaper[] {
  const terms = searchTerms(query);
  const phrase = fold(query.trim());
  const labels = (filters.themes || []).map((slug) => topicBySlug(index.topics, slug)?.label).filter(Boolean) as string[];
  if (filters.topic) labels.push(filters.topic);
  const results: ScoredPaper[] = [];
  for (const row of paperIndex(index)) {
    const { entry } = row;
    if (filters.year && String(entry.year) !== filters.year) continue;
    if (labels.length && !labels.some((label) => entry.themes.includes(label) || entry.subtopics.includes(label))) continue;
    if (filters.format === "proceedings" && !entry.proceedings) continue;
    if (filters.format === "abstract" && !entry.extendedAbstract) continue;
    let score = 0;
    let matchedAll = true;
    for (const term of terms) {
      const termScore = (row.title.includes(term) ? 5 : 0) + (row.tags.includes(term) ? 4 : 0) + (row.authors.includes(term) ? 4 : 0)
        + (row.keywords.includes(term) ? 3 : 0) + (row.abstract.includes(term) ? 1 : 0);
      if (!termScore) { matchedAll = false; break; }
      score += termScore;
    }
    if (!matchedAll) continue;
    if (terms.length > 1 && phrase) score += (row.title.includes(phrase) ? 10 : 0) + (row.abstract.includes(phrase) ? 3 : 0);
    results.push({ entry, score });
  }
  return results.sort((a, b) => sort === "newest" || !terms.length ? byNewest(a.entry, b.entry) : b.score - a.score || byNewest(a.entry, b.entry));
}

/** What one paper row shows. */
export type PaperItem = {
  id: string; title: string; year: number; poster: string | null; proceedings: boolean; fullText: string | null;
  spotlight: boolean; talk: string | null;
  authors: TalkSpeaker[]; authorCount: number; themes: { label: string; color: string; href: string | null; inferred: boolean }[];
  snippet: string | null; source: string | null;
};
const AUTHOR_LIMIT = 6;

export function paperItem(index: SearchIndex, entry: PaperEntry, terms: string[] = []): PaperItem {
  const abstract = index.abstracts?.[entry.id];
  return {
    id: entry.id, title: entry.title, year: entry.year, poster: entry.poster, proceedings: Boolean(entry.proceedings), fullText: entry.fullText || null,
    spotlight: Boolean(entry.spotlight), talk: entry.talk || null,
    authors: entry.authors.slice(0, AUTHOR_LIMIT).map(([name, id]) => ({ name, id })), authorCount: entry.authors.length,
    themes: entry.themes.filter((label) => label !== "Unclassified").slice(0, 3).map((label) => ({
      label, color: topicColorIn(index.topics, label), href: topicHrefIn(index.topics, label), inferred: !entry.official?.includes(label),
    })),
    snippet: abstract && terms.length ? abstractSnippet(abstract, terms) : null,
    source: entry.source || null,
  };
}

/* ---------- The Papers page ---------- */

export const PAPERS_PAGE_SIZE = 20;
export type PapersQuery = { q: string; year: string; theme: string; format: string; sort: string; page: string };
export type PapersView = {
  q: string; year: string; theme: string; format: string; sortParam: string; sort: "newest" | "poster"; hasPosters: boolean;
  rows: PaperItem[]; terms: string[]; total: number; matched: number; current: number; pages: number;
  years: { year: number; count: number }[]; allCount: number; themes: { slug: string; label: string; count: number }[];
  formats: { value: string; label: string; count: number }[];
};

/** Everything the Papers page shows for one URL: the page of rows, the counts on each control and pagination. */
export function papersView(index: SearchIndex, query: Partial<PapersQuery>): PapersView {
  const q = (query.q || "").trim();
  const years = [...new Set(index.papers.map((entry) => entry.year))].sort((a, b) => b - a);
  const year = years.map(String).includes(query.year || "") ? query.year! : "";
  const themes = themeTopicsIn(index.topics);
  const theme = themes.find((topic) => topic.slug === query.theme);
  const format = PAPER_FORMATS.some((item) => item.value === query.format) ? query.format! : "";
  const hasPosters = Boolean(year) && index.papers.some((entry) => String(entry.year) === year && entry.poster);
  // Within one meeting, poster order matches the printed programme; across meetings, newest first.
  const sort = hasPosters && query.sort !== "newest" ? "poster" : "newest";

  const results = searchPapers(index, q, { year, themes: theme ? [theme.slug] : [], format }, q && sort === "newest" ? "relevance" : "newest").map(({ entry }) => entry);
  if (sort === "poster") results.sort(byPoster);
  // A search keeps its best-match order.
  if (!q || sort === "poster") results.sort(proceedingsFirst);

  // Counts on each control reflect the other active filters.
  const yearCounts = new Map<number, number>();
  for (const { entry } of searchPapers(index, q, { themes: theme ? [theme.slug] : [], format })) yearCounts.set(entry.year, (yearCounts.get(entry.year) || 0) + 1);
  const pages = Math.max(1, Math.ceil(results.length / PAPERS_PAGE_SIZE));
  const current = Math.min(Math.max(1, Number.parseInt(query.page || "", 10) || 1), pages);
  const terms = searchTerms(q);
  return {
    q, year, theme: theme?.slug || "", format, sortParam: query.sort === "newest" ? "newest" : "", sort, hasPosters,
    rows: results.slice((current - 1) * PAPERS_PAGE_SIZE, current * PAPERS_PAGE_SIZE).map((entry) => paperItem(index, entry, terms)),
    terms, total: index.papers.length, matched: results.length, current, pages,
    years: years.map((option) => ({ year: option, count: yearCounts.get(option) || 0 })),
    allCount: [...yearCounts.values()].reduce((sum, count) => sum + count, 0),
    themes: themes.map((topic) => ({ slug: topic.slug, label: topic.label, count: searchPapers(index, q, { year, themes: [topic.slug], format }).length })),
    formats: PAPER_FORMATS.map((item) => ({ ...item, count: searchPapers(index, q, { year, themes: theme ? [theme.slug] : [], format: item.value }).length })),
  };
}

/* ---------- People ---------- */

export const PEOPLE_PAGE_SIZE = 24;

/** The People directory: name, institution or theme, most indexed papers first. */
export function searchDirectory(people: PersonEntry[], query = "") {
  const value = query.toLocaleLowerCase().trim();
  return people.filter((person) => !value || person.variants.some((name) => name.toLocaleLowerCase().includes(value))
    || person.affiliations.some((affiliation) => affiliation.toLocaleLowerCase().includes(value))
    || person.themes.some(([topic]) => topic.toLocaleLowerCase().includes(value)))
    .sort((a, b) => b.papers.length - a.papers.length || a.name.localeCompare(b.name));
}

export type DirectoryView = { q: string; people: PersonEntry[]; matched: number; current: number; pages: number };

/** One page of the directory for a name, institution or theme filter. */
export function directoryView(people: PersonEntry[], q: string, page: string): DirectoryView {
  const results = searchDirectory(people, q);
  const pages = Math.max(1, Math.ceil(results.length / PEOPLE_PAGE_SIZE));
  const current = Math.min(Math.max(1, Number.parseInt(page, 10) || 1), pages);
  return { q, people: results.slice((current - 1) * PEOPLE_PAGE_SIZE, current * PEOPLE_PAGE_SIZE), matched: results.length, current, pages };
}

const interestStopWords = new Set(["a", "an", "and", "for", "in", "of", "on", "the", "to", "with"]);
const interestTerms = (value: string) => value.toLocaleLowerCase().normalize("NFKC").split(/[^\p{L}\p{N}]+/u).filter((term) => term.length > 1 && !interestStopWords.has(term));

type PaperText = { lower: string; title: string; abstract: string; folded: string; keywords: string[] };
const paperTexts = new WeakMap<PaperEntry[], { abstracts?: Record<string, string>; byId: Map<string, PaperText> }>();
function paperText(index: SearchIndex) {
  const cached = paperTexts.get(index.papers);
  if (cached && cached.abstracts === index.abstracts) return cached.byId;
  const byId = new Map(index.papers.map((entry) => {
    const abstract = index.abstracts?.[entry.id] || "";
    const tags = [...entry.themes, ...entry.subtopics];
    return [entry.id, {
      lower: [entry.title, abstract, ...entry.keywords, ...tags].join(" ").toLocaleLowerCase(),
      title: entry.title.toLocaleLowerCase(), abstract: abstract.toLocaleLowerCase(), keywords: entry.keywords,
      folded: fold(`${entry.title} ${abstract} ${entry.keywords.join(" ")} ${tags.join(" ")}`),
    }];
  }));
  paperTexts.set(index.papers, { abstracts: index.abstracts, byId });
  return byId;
}

/** People ranked by how well their papers, themes and keywords match research interests. */
function rankByInterest(index: SearchIndex, interests: string) {
  const terms = [...new Set(interestTerms(interests))];
  if (!terms.length) return [];
  const texts = paperText(index);
  return (index.people || []).map((person) => {
    const papers = person.papers.flatMap((id) => texts.get(id) ?? []).map((text, i) => ({ id: person.papers[i], text }));
    const topicText = [...person.themes.map(([topic]) => topic), ...person.subtopics].join(" ").toLocaleLowerCase();
    const keywordText = papers.flatMap(({ text }) => text.keywords).join(" ").toLocaleLowerCase();
    const matching = papers.filter(({ text }) => terms.some((term) => text.lower.includes(term)));
    const topicScore = terms.reduce((score, term) => score + (topicText.includes(term) ? 10 : 0), 0);
    const keywordScore = terms.reduce((score, term) => score + (keywordText.includes(term) ? 5 : 0), 0);
    const paperScore = matching.reduce((score, { text }) => score + terms.reduce((subtotal, term) => subtotal + (text.title.includes(term) ? 3 : 0) + (text.abstract.includes(term) ? .5 : 0), 0), 0);
    return { person, score: topicScore + keywordScore + paperScore, matching };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score || b.matching.length - a.matching.length || a.person.name.localeCompare(b.person.name));
}

export type PersonResult = { person: PersonEntry; reason: string };

/** Name matches first, then people whose papers match every term. */
export function searchPeople(index: SearchIndex, query: string): PersonResult[] {
  const terms = searchTerms(query);
  if (!terms.length) return [];
  const byName = (index.people || [])
    .filter((person) => person.variants.some((name) => terms.every((term) => fold(name).includes(term))))
    .sort((a, b) => b.papers.length - a.papers.length || a.name.localeCompare(b.name))
    .map((person) => ({ person, reason: "Name match" }));
  const named = new Set(byName.map((item) => item.person.id));
  // Same AND semantics as paper search: at least one of their papers matches every term.
  const byInterest = rankByInterest(index, query)
    .filter(({ person }) => !named.has(person.id))
    .map(({ person, matching }) => ({ person, count: matching.filter(({ text }) => terms.every((term) => text.folded.includes(term))).length }))
    .filter(({ count }) => count)
    .map(({ person, count }) => ({ person, reason: `${count} matching ${count === 1 ? "paper" : "papers"}` }));
  return [...byName, ...byInterest];
}

/* ---------- Topics and talks ---------- */

export type TopicResult = { topic: TopicEntry; reason: string };

export function searchTopics(index: SearchIndex, query: string, paperResults: ScoredPaper[]): TopicResult[] {
  const terms = searchTerms(query);
  if (!terms.length) return [];
  const direct = index.topics
    .filter((topic) => terms.every((term) => fold(`${topic.label} ${topic.kind === "theme" ? topic.description : ""}`).includes(term)))
    .sort((a, b) => Number(b.kind === "theme") - Number(a.kind === "theme") || b.count - a.count)
    .map((topic) => ({ topic, reason: topic.kind === "theme" ? "Theme" : `Topic in ${topic.parent}` }));
  // Topics that dominate the matching papers surface even without a name match.
  const counts = new Map<string, number>();
  for (const { entry } of paperResults.slice(0, 200)) {
    for (const label of [...entry.themes, ...entry.subtopics]) counts.set(label, (counts.get(label) || 0) + 1);
  }
  const seen = new Set(direct.map((item) => item.topic.label));
  const viaPapers = [...counts.entries()]
    .filter(([label, count]) => !seen.has(label) && topicByLabel(index.topics, label) && count >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([label, count]) => ({ topic: topicByLabel(index.topics, label)!, reason: `${count} matching papers` }));
  return [...direct, ...viaPapers];
}

export function searchTalks(talks: TalkItem[], query: string): TalkItem[] {
  const terms = searchTerms(query);
  if (!terms.length) return talks;
  return talks
    .map((item) => {
      const title = fold(`${item.talk.title || ""} ${item.talk.session || ""}`);
      const speakers = fold(item.talk.speakers.map((speaker) => speaker.name).join(" "));
      let score = 0;
      for (const term of terms) {
        const termScore = (title.includes(term) ? 3 : 0) + (speakers.includes(term) ? 4 : 0);
        if (!termScore) return null;
        score += termScore;
      }
      return { item, score };
    })
    .filter((result): result is { item: TalkItem; score: number } => Boolean(result))
    .sort((a, b) => b.score - a.score || b.item.talk.year - a.item.talk.year)
    .map((result) => result.item);
}

/** Where a talk sits on its meeting's talks page (TalksMeeting gives each card this id). */
export const talkAnchor = (talk: Pick<Talk, "id" | "year">) => `/talks/${talk.year}#talk-${talk.id}`;

/** Search-as-you-type: a few topics, people, talks and papers, ranked like the full search page. */
export function suggestions(index: SearchIndex, query: string) {
  const terms = searchTerms(query);
  if (!terms.length) return { topics: [], people: [], talks: [], papers: [] };
  const topics = index.topics
    .filter((topic) => terms.every((term) => fold(topic.label).includes(term)))
    .sort((a, b) => Number(b.kind === "theme") - Number(a.kind === "theme") || b.count - a.count)
    .slice(0, 3)
    .map((topic) => ({ href: `/topics/${topic.slug}`, label: topic.label, color: topic.color, detail: `${topic.count} papers` }));
  // Names only here; matching people by research interest is the full search page's job.
  const people = (index.people || [])
    .filter((person) => person.variants.some((name) => terms.every((term) => fold(name).includes(term))))
    .sort((a, b) => b.papers.length - a.papers.length || a.name.localeCompare(b.name))
    .slice(0, 3)
    .map((person) => ({ href: `/researchers/${person.id}`, label: person.name, detail: person.affiliations[0] || `${person.papers.length} CCN papers` }));
  // Keynotes, tutorials and events; a contributed talk is found through its paper.
  const talks = searchTalks((index.talks || []).filter(({ talk }) => talk.kind !== "contributed" && talk.title), query).slice(0, 3)
    .map(({ talk }) => ({ href: talkAnchor(talk), label: talk.title!, detail: [talk.format, `CCN ${talk.year}`].filter(Boolean).join(" · ") }));
  const papers = searchPapers(index, query).slice(0, 4)
    .map(({ entry }) => ({ href: `/papers/${entry.id}`, label: entry.title, detail: `CCN ${entry.year}` }));
  return { topics, people, talks, papers };
}
