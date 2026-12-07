import test from "node:test";
import assert from "node:assert/strict";
import { directoryView, papersView, searchPapers, searchPeople, searchTalks, searchTerms, searchTopics, suggestions, type PaperEntry, type SearchIndex, type TalkItem } from "./search";

const paper = (id: string, title: string, year: number, extra: Partial<PaperEntry> = {}): PaperEntry =>
  ({ id, title, year, poster: null, authors: [], themes: [], subtopics: [], keywords: [], ...extra });

const index: SearchIndex = {
  papers: [
    paper("p1", "Grid cells in navigation", 2025, { authors: [["Ada Lovelace", "ada"]], themes: ["Spatial cognition & navigation"], poster: "B2" }),
    paper("p2", "A model of visual cortex", 2025, { authors: [["Grace Hopper", "grace"]], themes: ["Vision"], poster: "A1", proceedings: true, official: ["Vision"] }),
    paper("p3", "Visual working memory", 2024, { authors: [["Ada Lovelace", "ada"]], themes: ["Vision"], subtopics: ["Working memory"], keywords: ["memory"] }),
    paper("p4", "Reward and dopamine", 2025, { authors: [["Alan Turing", null]], themes: ["Reinforcement learning"], poster: "C3" }),
  ],
  abstracts: { p4: "Dopamine neurons signal reward prediction errors in grid worlds." },
  topics: [
    { slug: "vision", label: "Vision", kind: "theme", parent: null, color: "#000", description: "How visual systems represent objects.", count: 2 },
    { slug: "working-memory", label: "Working memory", kind: "subtopic", parent: "Vision", color: "#000", description: "", count: 1 },
    { slug: "spatial", label: "Spatial cognition & navigation", kind: "theme", parent: null, color: "#000", description: "", count: 1 },
  ],
  people: [
    { id: "ada", name: "Ada Lovelace", variants: ["Ada Lovelace", "A. Lovelace"], affiliations: ["Analytical Engines"], papers: ["p1", "p3"], themes: [["Vision", 1], ["Spatial cognition & navigation", 1]], subtopics: ["Working memory"] },
    { id: "grace", name: "Grace Hopper", variants: ["Grace Hopper"], affiliations: ["Navy"], papers: ["p2"], themes: [["Vision", 1]], subtopics: [] },
  ],
};

test("search terms fold accents and drop stopwords", () => {
  assert.deepEqual(searchTerms("The Café of memory"), ["cafe", "memory"]);
});

test("every term must match; titles outrank abstracts", () => {
  assert.deepEqual(searchPapers(index, "grid").map(({ entry }) => entry.id), ["p1", "p4"]);
  assert.deepEqual(searchPapers(index, "grid dopamine").map(({ entry }) => entry.id), ["p4"]);
  assert.deepEqual(searchPapers(index, "visual", { year: "2024" }).map(({ entry }) => entry.id), ["p3"]);
  assert.deepEqual(searchPapers(index, "", { themes: ["vision"] }).map(({ entry }) => entry.id), ["p2", "p3"]);
});

test("a meeting's papers list proceedings first, then in poster order", () => {
  const view = papersView(index, { year: "2025" });
  assert.equal(view.sort, "poster");
  assert.deepEqual(view.rows.map((row) => row.id), ["p2", "p1", "p4"]);
  assert.equal(view.rows[0].proceedings, true);
  assert.equal(view.allCount, 4);
});

test("papers filter by CCN's format labels", () => {
  const view = papersView({ ...index, papers: [...index.papers, paper("p5", "A short abstract", 2025, { extendedAbstract: true })] }, { format: "abstract" });
  assert.deepEqual(view.rows.map((row) => row.id), ["p5"]);
  assert.deepEqual(view.formats.map((item) => [item.value, item.count]), [["proceedings", 1], ["abstract", 1]]);
  assert.deepEqual(searchPapers(index, "", { format: "proceedings" }).map(({ entry }) => entry.id), ["p2"]);
});

test("people: name matches first, then by matching papers", () => {
  assert.deepEqual(searchPeople(index, "lovelace").map(({ person, reason }) => [person.id, reason]), [["ada", "Name match"]]);
  assert.deepEqual(searchPeople(index, "visual cortex").map(({ person }) => person.id), ["grace"]);
  assert.equal(directoryView(index.people!, "navy", "1").people[0].id, "grace");
});

test("topics match by name, or by dominating the matching papers", () => {
  assert.deepEqual(searchTopics(index, "memory", []).map(({ topic }) => topic.slug), ["working-memory"]);
});

test("talks rank speakers above titles", () => {
  const talk = (id: string, title: string, speaker: string): TalkItem => ({ talk: { id, year: 2025, kind: "keynote", title, speakers: [{ name: speaker }], source_url: "", retrieved_at: "" }, speakers: [{ name: speaker, id: null }], paper: null });
  const talks = [talk("t1", "On Hopper's compilers", "Ada Lovelace"), talk("t2", "Compilers", "Grace Hopper")];
  assert.deepEqual(searchTalks(talks, "hopper").map(({ talk: item }) => item.id), ["t2", "t1"]);
});

test("suggestions group topics, people and papers", () => {
  const result = suggestions(index, "vis");
  assert.deepEqual(result.topics.map((item) => item.href), ["/topics/vision"]);
  assert.deepEqual(result.papers.map((item) => item.href), ["/papers/p2", "/papers/p3"]);
});

test("suggestions find talks by title while typing, but not contributed talks", () => {
  const talk = (id: string, kind: TalkItem["talk"]["kind"], title: string): TalkItem => ({ talk: { id, year: 2026, kind, format: kind === "keynote" ? "Keynote" : null, title, speakers: [], source_url: "", retrieved_at: "" }, speakers: [], paper: null });
  const result = suggestions({ ...index, talks: [talk("k1", "keynote", "Can a (stochastic) parrot understand you?"), talk("c1", "contributed", "Parrots and brains")] }, "parro");
  assert.deepEqual(result.talks.map((item) => [item.href, item.detail]), [["/talks/2026#talk-k1", "Keynote · CCN 2026"]]);
});
