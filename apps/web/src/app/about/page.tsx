import type { Metadata } from "next";
import { gacs, papers, researchers, talks } from "@/lib/data";
import { correctionsUrl } from "@/lib/site";

export const metadata: Metadata = { title: "About · CCN Hub" };

const SECTIONS = [
  { id: "coverage", title: "Coverage" },
  { id: "sources", title: "Source" },
  { id: "topics", title: "Topics and Formats" },
  { id: "profiles", title: "Profiles" },
  { id: "talks", title: "Talks and Recordings" },
  { id: "gacs", title: "General Adversarial Collaborations (GACs)" },
  { id: "map", title: "Research map" },
  { id: "library", title: "Search and Library" },
  { id: "rights", title: "Rights and corrections" },
  { id: "ai", title: "Use of AI" },
  { id: "makers", title: "Creators of CCN Hub" },
] as const;

const TANISH = "https://tmendki.github.io";

/** What CCN Hub is, how it is built and who made it: a contents list beside the text, under the same centred head as every page. */
export default function About() {
  // Every meeting held: a year with papers or talks. 2020 was postponed and only its GACs ran, so it is not counted.
  const meetings = new Set([...papers, ...talks].map((item) => item.year)).size;
  const facts = [
    [papers.length, "papers"], [researchers.length, "researchers"], [talks.length, "talks"], [gacs.length, "GACs"], [meetings, "meetings"],
  ] as const;
  const section = (id: (typeof SECTIONS)[number]["id"]) => ({ id, "aria-labelledby": `${id}-heading` });
  const heading = (id: (typeof SECTIONS)[number]["id"]) => <h2 id={`${id}-heading`}>{SECTIONS.find((item) => item.id === id)!.title}</h2>;

  return <div className="shell page-section about-page">
    <div className="page-head">
      <header className="page-intro">
        <h1>About CCN Hub</h1>
      </header>
    </div>

    <div className="about-layout">
      <nav className="about-nav" aria-label="On this page">{SECTIONS.map((item) => <a key={item.id} href={`#${item.id}`}>{item.title}</a>)}</nav>
      <div className="about-copy">
        <section aria-label="Introduction">
          <p>CCN Hub is a discovery archive for the Cognitive Computational Neuroscience conference (CCN), endorsed by CCN. It brings every paper, talk, Generative Adversarial Collaboration (GAC) and researcher from CCN meetings into one place, so anyone can search the field, see who works on what, and follow how the meeting has changed over time.</p>
        </section>

        <section {...section("coverage")}>
          {heading("coverage")}
          <dl className="about-facts">{facts.map(([count, label]) => <div key={label}><dt>{label}</dt><dd>{count.toLocaleString()}</dd></div>)}</dl>
          <p className="about-note">*CCN 2020 was postponed due to the COVID-19 pandemic, and only its GACs ran online. CCN 2021 was hosted online, with talks and GACs but no papers.</p>
        </section>

        <section {...section("sources")}>
          {heading("sources")}
          <p>Collector scripts read CCN’s official pages and identify archives, programme and recordings. Papers listed twice are merged based on: same title, same year, or overlapping authors. Everything is preserved as published on the official CCN archives. Once every month, the script runs again and all changes are automatically updated.</p>
        </section>

        <section {...section("topics")}>
          {heading("topics")}
          <p>Each paper is assigned one primary theme, up to two secondary themes, and up to four fine-grained topics, from 16 total themes. Every theme and topic has a list of key phrases (e.g. “replay” or “working memory”), which are matched against a paper’s title, keywords and abstract. Matches in the title and keywords count three times as much as matches in the abstract, and a single mention in the abstract is not enough on its own.</p>
          <p>In 2025 and 2026, CCN published official topic areas, which set the primary theme for papers from these years, unless the text clearly favours another theme within the same area. Other years borrow themes from the 15 most similar papers that have an official topic area, combined with the phrase matches. Since deep networks are usually a tool rather than the subject of CCN work, “AI, LLM, & neural networks” only leads when it clearly dominates. Papers that match nothing are left as Unclassified.</p>
          <p>From 2025, CCN introduced an 8-page proceedings track, intended to represent the best work from each year’s conference. Proceedings papers are marked as such, listed first within their meeting and linked to the full text.</p>
        </section>

        <section {...section("profiles")}>
          {heading("profiles")}
          <p>Researcher pages group published author names to make work browsable across meetings. Names that differ only in case, accents or punctuation are grouped; other variants such as nicknames and initials are merged only with supporting evidence such as a shared co-author or the same published affiliation. Each profile lists its published names and the evidence used. Affiliations are shown as published on papers. CCN Hub does not infer PI status, lab membership, recruiting status or availability.</p>
        </section>

        <section {...section("talks")}>
          {heading("talks")}
          <p>Keynotes, tutorials, and contributed talks are collected from each meeting’s official site. Every contributed talk is linked to the CCN paper it presents, by the paper number on the official page, or by its title at the same meeting. Recording links re-direct to the CCN YouTube channel as published by CCN, when available.</p>
        </section>

        <section {...section("gacs")}>
          {heading("gacs")}
          <p>GACs bring together researchers who disagree on an open question. Teams propose an idea in a formal proposal, debate it at a “kickoff” workshop hosted at the conference, and then works on a position paper on what evidence would settle it. All GAC pages on CCN Hub show the initial proposal, a recording of the workshop, and a link to the position paper (if ready).</p>
        </section>

        <section {...section("map")}>
          {heading("map")}
          <p>The map is a t-SNE projection placed such that similar papers and researchers sit nearby. Distances between distant areas are less meaningful that what is nearby. Choosing a theme shades each dot by its “score” for that theme (i.e. how aligned it is to that theme). The researcher map shows people with two or more CCN papers. Researcher dots on the map are sized by how many CCN papers someone has.</p>
        </section>

        <section {...section("library")}>
          {heading("library")}
          <p>Search, filters, and the maps run in-browser. Papers, talks, and people that you save are kept in browser only, CCN Hub never receives them, and clearing your browser data clears them.</p>
        </section>

        <section {...section("rights")}>
          {heading("rights")}
          <p>Papers and recordings are linked to the original sites, never rehosted. Titles, authors, affiliations, and abstracts are shown as published in the official CCN archives. The content belongs to the authors and to CCN; the site’s code is open source under the MIT license. Anyone can ask for a record to be corrected, or for a profile or abstract to be removed, through the <a href={correctionsUrl}>corrections link</a> at the foot of every page. A paper’s title and link to CCN’s page stay, as part of CCN’s public record.</p>
        </section>

        <section {...section("ai")}>
          {heading("ai")}
          <p>AI coding assistants helped write and revise the code behind CCN Hub. Every idea, design decision, data source and feature was chosen by the makers of CCN Hub, and everything was reviewed, tested, and verified by them before it was published. The creators of CCN Hub are responsible for the site and all of its content.</p>
          <p>No data on the site is generated by AI. All content is sourced from deterministic collector scripts, and groupings/similarity come from transparent rules and statistical methods described above, not from AI language models.</p>
        </section>

        <section {...section("makers")}>
          {heading("makers")}
          <p>CCN Hub is made by <a href={TANISH} target="_blank" rel="noreferrer">Tanish Mendki<span className="sr-only"> (personal website, new tab)</span></a> and Pinyuan Feng, from the Visual Inference Lab at Columbia University (PI: Nikolaus Kriegeskorte). Its archive collectors were informed by Kahini Mehta’s open-source CCNVisualizer from CCN2026.</p>
        </section>
      </div>
    </div>
  </div>;
}
