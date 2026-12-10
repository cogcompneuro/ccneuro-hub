import fs from "node:fs";
import path from "node:path";

export type Author = { name: string; researcher_id?: string | null; affiliation?: string | null; provisional_researcher_id?: string | null };
export type Source = { name: string; record_id: string; url: string; retrieved_at: string; license_notes: string; field_annotations?: Record<string, unknown> };
export type TagRank = "primary" | "secondary" | "tertiary";
export type Tag = {
  label: string; level: "theme" | "subtopic"; rank: TagRank; source: string; score: number;
  parent?: string | null; evidence?: string[];
};
export type Paper = {
  id: string; title: string; year: number; track: string; abstract?: string | null;
  doi?: string | null; canonical_url?: string | null; pdf_url?: string | null;
  abstract_reuse_status: string; authors: Author[]; sources: Source[];
  keywords?: string[]; inferred_topics?: string[]; tags?: Tag[]; discipline_mix?: Record<string, number>;
  related_papers?: { id: string; score: number }[]; poster_number?: string | null;
  /** "proceedings" for CCN's 8-page proceedings papers (2025 on); full_text_url is their OpenReview full text. */
  paper_format?: "proceedings" | "extended_abstract" | null; full_text_url?: string | null;
  /** Chosen by CCN for a spotlight presentation (2026 on). */
  spotlight?: boolean;
  projection_x?: number | null; projection_y?: number | null;
};

export type Talk = {
  id: string; year: number; kind: "keynote" | "tutorial" | "event" | "contributed" | "panel" | "talk" | "other"; title: string | null;
  speakers: Author[];
  /** The format's name as CCN gave it that year: "Keynote & Fireside Chat", "K&T Tutorial", "Community Event". */
  format?: string | null; session?: string | null; page_url?: string | null;
  recording_url?: string | null; recording_host?: string | null; recording_source?: string | null; playlist_url?: string | null;
  /** "session" when the recording covers a whole contributed-talk session rather than this talk alone. */
  recording_scope?: "talk" | "session" | null;
  /** The paper a contributed talk presents. */
  paper_id?: string | null; paper_ref?: string | null;
  source_url: string; retrieved_at: string;
};

export type Gac = {
  id: string; year: number; title: string; team: Author[]; summary?: string | null; kickoff?: string | null;
  page_url?: string | null; proposal_url?: string | null; recording_url?: string | null; recording_host?: string | null;
  paper_url?: string | null; paper_status: "published" | "preprint" | "awaiting"; commentary_url?: string | null;
  tags?: Tag[]; source_url: string; retrieved_at: string;
};

type Weighted = { label: string; weight: number };
export type ResearcherCluster = {
  id: string; label: string; size: number; members_with_overlap: number;
  top_themes: Weighted[]; top_subtopics: Weighted[]; discipline_mix: Record<string, number>;
};
type ResearcherProfile = {
  key: string; name: string; paper_count: number; clusters: { id: string; membership: number }[];
  name_variants?: string[]; grouping_evidence?: string[]; affiliations?: { affiliation: string; years: number[] }[];
  interdisciplinarity: number; themes: Weighted[]; subtopics: Weighted[]; discipline_mix: Record<string, number>;
  x: number; y: number; similar: { key: string; similarity: number }[];
};
type ProfileFile = { method: string; clusters: ResearcherCluster[]; researchers: ResearcherProfile[] };

/** A researcher on the map; senior_papers counts papers they were last author on (it weights their position, never shown as a role). */
type MapPerson = {
  key: string; name: string; affiliation: string | null; x: number; y: number; primary_theme: string | null;
  themes: { label: string; weight: number }[]; senior_papers: number; total_papers: number; years: number[];
  neighbors: string[]; collaborators: { key: string; papers: number }[]; recent_papers: string[];
};
export type ResearcherMapFile = {
  criteria: { min_papers: number; rule?: string }; method?: string;
  regions: { theme: string; count: number; x: number; y: number }[]; people: MapPerson[];
};

/** Reads one of the JSON files the pipeline writes into src/data (see scripts/update-data.sh). */
function readData<T>(file: string): T {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "src/data", file), "utf8")) as T;
}

export const papers = readData<Paper[]>("papers.json");
const profiles = readData<ProfileFile>("researchers.json");
// Researcher map: everyone with at least two CCN papers (python -m pipeline.researcher_map).
export const researcherMap = readData<ResearcherMapFile>("researcher-map.json");
export type PaperMapFile = {
  method?: string; regions: { theme: string; count: number; x: number; y: number }[];
  papers: { id: string; x: number; y: number; primary_theme: string | null; neighbors: string[]; shared: { id: string; authors: number }[] }[];
};
// Paper map (python -m pipeline.paper_map); read on first use because it is large.
let paperMapCache: PaperMapFile | null | undefined;
export function loadPaperMap() {
  if (paperMapCache === undefined) paperMapCache = readData<PaperMapFile>("paper-map.json");
  return paperMapCache;
}
let paperMapIds: Set<string> | undefined;
export function onPaperMap(id: string) { return (paperMapIds ??= new Set(loadPaperMap()?.papers.map((item) => item.id))).has(id); }
// Talks come from official CCN meeting pages (python -m pipeline.talks).
// Each meeting's keynotes, then tutorials and K&Ts, then other events, then contributed talks; within each, the
// order the meeting's own pages list them in (as collected).
const TALK_ORDER: Talk["kind"][] = ["keynote", "tutorial", "event", "panel", "talk", "other", "contributed"];
export const talks: Talk[] = readData<Talk[]>("talks.json")
  .sort((a, b) => b.year - a.year || TALK_ORDER.indexOf(a.kind) - TALK_ORDER.indexOf(b.kind));
/** The contributed talk a paper was presented as, if any. */
const talkByPaper = new Map(talks.flatMap((talk) => talk.kind === "contributed" && talk.paper_id ? [[talk.paper_id, talk] as const] : []));
export const talkForPaper = (paperId: string) => talkByPaper.get(paperId);
// GACs come from the official CCN GAC site (python -m pipeline.gacs).
export const gacs: Gac[] = readData<Gac[]>("gacs.json")
  .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
const gacById = new Map(gacs.map((gac) => [gac.id, gac]));
export function findGac(id: string) { return gacById.get(id); }
/** A proposal link that can be shown inline: Google Drive files have an embeddable preview; other hosts open in a new tab. */
export function proposalPreview(url?: string | null) {
  const drive = url?.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  return drive ? `https://drive.google.com/file/d/${drive[1]}/preview` : null;
}
export const researcherClusters = profiles.clusters || [];
const profileByKey = new Map((profiles.researchers || []).map((profile) => [profile.key, profile]));
const clusterById = new Map(researcherClusters.map((cluster) => [cluster.id, cluster]));

function normalizeName(name: string) {
  return name.normalize("NFKC").toLocaleLowerCase().replace(/\s+/g, " ").trim();
}

function hashKey(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  return (hash >>> 0).toString(36);
}

// Letters that don't decompose to a base letter plus accent; anything else non-ASCII is dropped.
const LETTERS: Record<string, string> = { "ø": "o", "ł": "l", "ı": "i", "ß": "ss", "æ": "ae", "œ": "oe", "đ": "d", "ð": "d", "þ": "th" };

/** A researcher's page id: their name in plain ASCII (static file paths), made unique by a hash of their identity. */
function researcherSlug(name: string, key: string) {
  const slug = name.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/[øłıßæœđðþ]/g, (letter) => LETTERS[letter])
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${slug || "researcher"}-${hashKey(key)}`;
}

// Pipeline identity groups (name variants with supporting evidence) take precedence over exact names.
function creditKey(author: Author) {
  return author.provisional_researcher_id || normalizeName(author.name);
}

export type Researcher = {
  id: string; key: string; name: string; papers: Paper[];
  topicCounts: { topic: string; count: number }[]; primaryTopic: string;
  subtopicCounts: { topic: string; count: number }[];
  clusters: (ResearcherCluster & { membership: number })[]; primaryCluster: string | null;
  interdisciplinarity: number | null; disciplineMix: Record<string, number>;
  similar: { id: string; name: string; similarity: number }[];
  nameVariants: string[]; groupingEvidence: string[]; affiliations: { affiliation: string; years: number[] }[];
  mapX: number; mapY: number; embeddingX: number | null; embeddingY: number | null;
};

function countLabels(labels: string[]) {
  const counts = new Map<string, number>();
  labels.forEach((label) => counts.set(label, (counts.get(label) || 0) + 1));
  return [...counts.entries()].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));
}

const groupedCredits = papers.reduce((map, paper) => {
  paper.authors.forEach((author) => {
    const key = creditKey(author);
    if (!key) return;
    const entry = map.get(key) || { key, names: new Map<string, number>(), papers: [] as Paper[] };
    entry.names.set(author.name, (entry.names.get(author.name) || 0) + 1);
    if (!entry.papers.some((candidate) => candidate.id === paper.id)) entry.papers.push(paper);
    map.set(key, entry);
  });
  return map;
}, new Map<string, { key: string; names: Map<string, number>; papers: Paper[] }>());

const displayNames = new Map([...groupedCredits.values()].map(({ key, names }) => [key, profileByKey.get(key)?.name || [...names.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0]]));
const slugByKey = new Map([...displayNames.entries()].map(([key, name]) => [key, researcherSlug(name, key)]));

export const researchers: Researcher[] = [...groupedCredits.values()].map(({ key, names, papers: credited }) => {
  const name = displayNames.get(key)!;
  const topicCounts = countLabels(credited.flatMap((paper) => paper.inferred_topics || []));
  const subtopicCounts = countLabels(credited.flatMap((paper) => (paper.tags || []).filter((tag) => tag.level === "subtopic").map((tag) => tag.label)));
  const profile = profileByKey.get(key);
  const clusters = (profile?.clusters || []).flatMap(({ id, membership }) => {
    const cluster = clusterById.get(id);
    return cluster ? [{ ...cluster, membership }] : [];
  });
  const similar = (profile?.similar || []).flatMap(({ key: other, similarity }) => {
    const id = slugByKey.get(other);
    return id ? [{ id, name: displayNames.get(other)!, similarity }] : [];
  });
  const id = slugByKey.get(key)!;
  const positioned = credited.filter((paper) => Number.isFinite(paper.projection_x) && Number.isFinite(paper.projection_y));
  const fallbackAngle = ((Number.parseInt(hashKey(key).slice(-6), 36) || 0) % 360) * Math.PI / 180;
  const mapX = positioned.length ? positioned.reduce((sum, paper) => sum + (paper.projection_x || 0), 0) / positioned.length : Math.cos(fallbackAngle);
  const mapY = positioned.length ? positioned.reduce((sum, paper) => sum + (paper.projection_y || 0), 0) / positioned.length : Math.sin(fallbackAngle);
  return {
    id, key, name, papers: credited.sort((a, b) => b.year - a.year || a.title.localeCompare(b.title)),
    topicCounts, primaryTopic: topicCounts[0]?.topic || "Unclassified", subtopicCounts,
    clusters, primaryCluster: clusters[0]?.label || null, interdisciplinarity: profile?.interdisciplinarity ?? null,
    disciplineMix: profile?.discipline_mix || {}, similar,
    nameVariants: profile?.name_variants || [...names.keys()], groupingEvidence: profile?.grouping_evidence || [],
    affiliations: profile?.affiliations || [],
    mapX, mapY, embeddingX: profile?.x ?? null, embeddingY: profile?.y ?? null,
  };
}).sort((a, b) => a.name.localeCompare(b.name));

const researcherByKey = new Map(researchers.map((researcher) => [researcher.key, researcher]));
export function researcherForKey(key: string) { return researcherByKey.get(key); }
const mappedKeys = new Set(researcherMap?.people.map((person) => person.key) || []);
export function isOnResearcherMap(researcher: Researcher) { return mappedKeys.has(researcher.key); }
const researcherByName = new Map(researchers.flatMap((researcher) => researcher.nameVariants.map((name) => [normalizeName(name), researcher] as const)));

export function researcherForCredit(credit: Author | string) {
  return typeof credit === "string" ? researcherByName.get(normalizeName(credit)) : researcherByKey.get(creditKey(credit)) || researcherByName.get(normalizeName(credit.name));
}

/** Talks given by a researcher (speaker linked by pipeline identity, else by exact published name). */
export function talksFor(researcher: Researcher) {
  return talks.filter((talk) => talk.speakers.some((speaker) => (speaker.provisional_researcher_id
    ? speaker.provisional_researcher_id === researcher.key
    : researcherByName.get(normalizeName(speaker.name))?.id === researcher.id)));
}
/** GACs a researcher is part of, matched the same way as talk speakers. */
export function gacsFor(researcher: Researcher) {
  return gacs.filter((gac) => gac.team.some((member) => (member.provisional_researcher_id
    ? member.provisional_researcher_id === researcher.key
    : researcherByName.get(normalizeName(member.name))?.id === researcher.id)));
}

export function topicAreas(paper: Paper) {
  return [...new Set(paper.sources.map((source) => String(source.field_annotations?.topic_area || "")).filter(Boolean))];
}

export const years = [...new Set(papers.map((paper) => paper.year))].sort((a, b) => a - b);

/** Years with no CCN paper track, per the official meeting sites (2020.ccneuro.org, 2021.ccneuro.org). */
export const meetingsWithoutPapers: Record<number, string> = {
  2020: "Postponed because of COVID-19; only the online GAC series ran",
  2021: "Online meeting of GACs, keynotes, tutorials and Algonauts, with no paper track",
};

/** How the meeting itself has grown: papers, distinct authors, first-time authors and team size per year. */
export const meetingGrowth = years.map((year) => {
  const meeting = papers.filter((paper) => paper.year === year);
  const authors = researchers.filter((researcher) => researcher.papers.some((paper) => paper.year === year));
  const newcomers = authors.filter((researcher) => Math.min(...researcher.papers.map((paper) => paper.year)) === year);
  return {
    year, papers: meeting.length, authors: authors.length, newcomers: newcomers.length,
    teamSize: meeting.reduce((sum, paper) => sum + paper.authors.length, 0) / Math.max(1, meeting.length),
  };
});

/** Which landmark the home page draws for a meeting's city (CityIcon); "online" for meetings that were not held in person. */
export type MeetingIcon = "new-york" | "philadelphia" | "berlin" | "online" | "san-francisco" | "oxford" | "boston" | "amsterdam";

/**
 * Every past CCN meeting and its official site, newest first, from ccneuro.org/archive and each year's home page
 * (checked 2026-12-02). Add the year here once a meeting has ended.
 */
export const pastMeetings: { year: number; city: string; detail: string; icon: MeetingIcon; url: string }[] = [
  { year: 2026, city: "New York", detail: "New York University", icon: "new-york", url: "https://2026.ccneuro.org/" },
  { year: 2025, city: "Amsterdam", detail: "University of Amsterdam", icon: "amsterdam", url: "https://2025.ccneuro.org/" },
  { year: 2024, city: "Boston", detail: "MIT", icon: "boston", url: "https://2024.ccneuro.org/" },
  { year: 2023, city: "Oxford", detail: "Examination Schools", icon: "oxford", url: "https://2023.ccneuro.org/" },
  { year: 2022, city: "San Francisco", detail: "Hyatt Regency", icon: "san-francisco", url: "https://2022.ccneuro.org/" },
  { year: 2021, city: "Online", detail: "virtual meeting", icon: "online", url: "https://2021.ccneuro.org/" },
  { year: 2020, city: "Postponed / GACs", detail: "only the online GAC series ran", icon: "online", url: "https://2020.ccneuro.org/" },
  { year: 2019, city: "Berlin", detail: "TU Berlin", icon: "berlin", url: "https://2019.ccneuro.org/" },
  { year: 2018, city: "Philadelphia", detail: "Center City", icon: "philadelphia", url: "https://2018.ccneuro.org/" },
  { year: 2017, city: "New York", detail: "Columbia University", icon: "new-york", url: "https://2017.ccneuro.org/" },
];
/** ccneuro.org's own list of past meeting sites. */
export const pastMeetingsArchiveUrl = "https://www.ccneuro.org/archive/";

type Deadline = { date: string; label: string; kind: "paper" | "gac" };

/** The next meeting and its deadlines, as announced on ccneuro.org (checked 2026-11-06). Hidden once it has ended. */
export const nextMeeting = {
  name: "CCN 2027", place: "Edinburgh, UK", venue: "Edinburgh International Conference Centre",
  start: "2027-07-26", end: "2027-07-29", url: "https://www.ccneuro.org/",
  gacCallUrl: "https://sites.google.com/ccneuro.org/gac2020/call-for-proposals",
  deadlines: [
    { date: "2027-02-01", label: "8-page proceedings abstract", kind: "paper" },
    { date: "2027-02-04", label: "8-page proceedings full paper", kind: "paper" },
    { date: "2027-03-18", label: "GACs and community events", kind: "gac" },
    { date: "2027-04-01", label: "2-page extended abstract", kind: "paper" },
  ] satisfies Deadline[] as Deadline[],
};
// CCN deadlines are end of day Anywhere on Earth (UTC−12).
const passed = (iso: string) => new Date(`${iso}T23:59:59-12:00`) < new Date();
export const upcomingMeeting = passed(nextMeeting.end) ? null : nextMeeting;
export const openDeadlines = (kind: Deadline["kind"]) => upcomingMeeting ? upcomingMeeting.deadlines.filter((item) => item.kind === kind && !passed(item.date)) : [];
