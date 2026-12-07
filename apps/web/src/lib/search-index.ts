/**
 * Builds the search indexes from the full dataset. The build uses them to render each list's
 * default view, and publishes them as JSON (app/data/*) for the browser to search.
 */
import { papers, researcherForCredit, researchers, talkForPaper, talks, type Paper, type Talk } from "@/lib/data";
import { findPaper, themesOf, topics } from "@/lib/discovery";
import { paperItem, talkAnchor, type PaperEntry, type PersonEntry, type SearchIndex, type TalkItem, type TopicEntry } from "@/lib/search";

export function paperEntry(paper: Paper): PaperEntry {
  const tags = paper.tags || [];
  const official = tags.filter((tag) => tag.level === "theme" && tag.source === "ccn_topic_area").map((tag) => tag.label);
  const source = paper.pdf_url || paper.canonical_url;
  const talk = talkForPaper(paper.id);
  return {
    id: paper.id, title: paper.title, year: paper.year, poster: paper.poster_number || null,
    ...(paper.paper_format === "proceedings" ? { proceedings: true } : {}),
    ...(paper.paper_format === "extended_abstract" ? { extendedAbstract: true } : {}),
    ...(paper.full_text_url ? { fullText: paper.full_text_url } : {}),
    ...(paper.spotlight ? { spotlight: true } : {}),
    ...(talk ? { talk: talkAnchor(talk) } : {}),
    ...(source ? { source } : {}),
    authors: paper.authors.map((author) => [author.name, researcherForCredit(author)?.id ?? null]),
    themes: themesOf(paper), ...(official.length ? { official } : {}),
    subtopics: tags.filter((tag) => tag.level === "subtopic").map((tag) => tag.label),
    keywords: paper.keywords || [],
  };
}

export function talkItem(talk: Talk): TalkItem {
  const paper = talk.paper_id ? findPaper(talk.paper_id) : undefined;
  return {
    talk,
    speakers: talk.speakers.map((speaker) => ({ name: speaker.name, id: researcherForCredit(speaker)?.id ?? null })),
    paper: paper ? { id: paper.id, proceedings: paper.paper_format === "proceedings" } : null,
  };
}

export const paperEntries: PaperEntry[] = papers.map(paperEntry);
export const topicEntries: TopicEntry[] = topics.map(({ papers: list, ...topic }) => ({ ...topic, count: list.length }));
export const personEntries: PersonEntry[] = researchers.map((researcher) => ({
  id: researcher.id, name: researcher.name, variants: researcher.nameVariants,
  affiliations: researcher.affiliations.map(({ affiliation }) => affiliation),
  papers: researcher.papers.map((paper) => paper.id),
  themes: researcher.topicCounts.map(({ topic, count }) => [topic, count]),
  subtopics: researcher.subtopicCounts.map(({ topic }) => topic),
}));
export const talkItems: TalkItem[] = talks.map(talkItem);
export const abstracts: Record<string, string> = Object.fromEntries(papers.flatMap((paper) => paper.abstract ? [[paper.id, paper.abstract]] : []));

/** The full index, for rendering default views at build time. */
export const buildIndex: SearchIndex = { papers: paperEntries, topics: topicEntries, people: personEntries, talks: talkItems, abstracts };

export function topicEntryFor(label: string) { return topicEntries.find((topic) => topic.label === label); }

const entryById = new Map(paperEntries.map((entry) => [entry.id, entry]));
/** A paper as its list row shows it, for pages rendered at build time. */
export const paperRow = (paper: Paper, terms: string[] = []) => paperItem(buildIndex, entryById.get(paper.id) || paperEntry(paper), terms);
