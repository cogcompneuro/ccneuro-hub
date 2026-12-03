import type { Metadata } from "next";
import { gacs, papers, researchers, talks, years } from "@/lib/data";
import { correctionsUrl } from "@/lib/site";

export const metadata: Metadata = { title: "About · CCN Hub" };

const SECTIONS = [
  { id: "overview", title: "What CCN Hub is" },
  { id: "coverage", title: "What’s covered" },
  { id: "sources", title: "Where the data comes from" },
  { id: "topics", title: "Topics and formats" },
  { id: "profiles", title: "Researcher profiles" },
  { id: "talks", title: "Talks and recordings" },
  { id: "gacs", title: "GACs" },
  { id: "map", title: "Research map" },
  { id: "library", title: "Search and your library" },
  { id: "rights", title: "Rights and corrections" },
  { id: "ai", title: "Use of AI" },
  { id: "makers", title: "Who made CCN Hub" },
] as const;

const TANISH = "https://tmendki.github.io";

/** How the archive is built and kept honest, and who made it: a contents list beside the text, under the same centred head as every page. */
export default function About() {
  const proceedings = papers.filter((paper) => paper.paper_format === "proceedings").length;
  const abstracts = papers.filter((paper) => paper.paper_format === "extended_abstract").length;
  const recorded = talks.filter((talk) => talk.recording_url || talk.playlist_url).length;
  // Every meeting with any record here: papers, talks or GACs (2020 and 2021 had no paper track).
  const meetings = new Set([...papers, ...talks, ...gacs].map((item) => item.year)).size;
  const facts = [
    [papers.length, "papers"], [researchers.length, "researchers"], [talks.length, "talks"], [gacs.length, "GACs"], [meetings, "meetings"],
  ] as const;
  const section = (id: (typeof SECTIONS)[number]["id"]) => ({ id, "aria-labelledby": `${id}-heading` });
  const heading = (id: (typeof SECTIONS)[number]["id"]) => <h2 id={`${id}-heading`}>{SECTIONS.find((item) => item.id === id)!.title}</h2>;

  return <div className="shell page-section about-page">
    <div className="page-head">
      <header className="page-intro">
        <h1>About</h1>
      </header>
    </div>

    <div className="about-layout">
      <nav className="about-nav" aria-label="On this page">{SECTIONS.map((item) => <a key={item.id} href={`#${item.id}`}>{item.title}</a>)}</nav>
      <div className="about-copy">
        <section {...section("overview")}>
          {heading("overview")}
          <p>CCN Hub is the discovery archive for the Cognitive Computational Neuroscience conference (CCN), endorsed by CCN. It brings every paper, talk, Generative Adversarial Collaboration (GAC) and researcher from CCN’s meetings into one place, so anyone can search the field, see who works on what, and follow how the meeting’s research has changed.</p>
          <p>Everything on the site comes from CCN’s own published pages, and every record links back to its source. What the site works out for itself (themes, topics, researcher groupings, similarity and the maps) is labelled as inferred.</p>
        </section>

        <section {...section("coverage")}>
          {heading("coverage")}
          <dl className="about-facts">{facts.map(([count, label]) => <div key={label}><dt>{label}</dt><dd>{count.toLocaleString()}</dd></div>)}</dl>
          <p>Papers cover every CCN meeting with a paper track, {years[0]}–{years.at(-1)}. CCN 2020 was postponed, with only an online series of GACs, and CCN 2021 ran online without a paper track, so those years have talks and GACs but no papers. Talks run from 2017 to {Math.max(...talks.map((talk) => talk.year))}, and GACs from 2020 on.</p>
        </section>

        <section {...section("sources")}>
          {heading("sources")}
          <p>Collectors read CCN’s official pages: each year’s paper archive, each meeting’s programme and recordings, and the official GAC site. They identify themselves, pace their requests, and keep a copy of every page they read, so a refresh only downloads what changed. Every paper keeps its source page, retrieval date, a checksum of what was read, the version of the reader that read it, and any licence the archive states.</p>
          <p>Papers listed twice are merged only on firm evidence: the same DOI, or the same title in the same year with overlapping authors. Anything less certain stays separate, and author order is always kept as published. Emails that appear in papers are never stored.</p>
          <p>Once a month the collectors run again and propose the changes as a reviewed update; nothing reaches the site until a person has checked it. The site itself is rebuilt every day, so passed deadlines disappear on time.</p>
        </section>

        <section {...section("topics")}>
          {heading("topics")}
          <p>Each paper has one primary theme, up to two secondary themes and a few fine-grained topics, from 16 themes in all. Where CCN published an official topic area (2025 and 2026), it sets the primary theme. Other years borrow themes from the most similar papers that have an official topic area, combined with transparent phrase rules over titles, abstracts and author keywords. Inferred tags are shown with a dashed outline, and hovering a tag shows its evidence. In held-out tests, the inferred primary theme matches the official topic area for about 59% of papers, so treat inferred tags as discovery aids rather than statements by the authors.</p>
          <p>From 2025, CCN labels each paper as an 8-page proceedings paper or a 2-page extended abstract ({proceedings.toLocaleString()} and {abstracts.toLocaleString()} so far). Proceedings papers are marked, listed first within their meeting and linked to their full text; the Papers page can filter by either. Earlier papers carry no such label, so they are not assigned one.</p>
        </section>

        <section {...section("profiles")}>
          {heading("profiles")}
          <p>Researcher pages group published author names to make work browsable across meetings. Names that differ only in case, accents or punctuation are grouped; other variants such as nicknames, initials or a missing middle name are merged only with supporting evidence, such as a shared coauthor or the same published affiliation. Each profile lists its published names and the evidence used. These groups are explicitly provisional and may still split or merge people incorrectly. Affiliations are shown as published on papers; CCN Hub does not infer PI status, lab membership, recruiting status or availability.</p>
        </section>

        <section {...section("talks")}>
          {heading("talks")}
          <p>Keynotes, tutorials and contributed talks are collected from each meeting’s official site. Every contributed talk is linked to the CCN paper it presents, by the paper number on the official session page (2022–2023) or by its title at the same meeting. Recording links are only those CCN published: per-talk YouTube videos for 2018, 2019, 2021 and the 2026 keynotes; per-session YouTube videos for 2022 and 2026; Panopto recordings for 2025; and the official YouTube playlist for 2023 and 2024. GAC workshops are listed on the GACs page, not among talks. Titles, speakers and links are shown; abstracts and videos are not copied.</p>
          <p>{recorded.toLocaleString()} of the {talks.length.toLocaleString()} talks have a recording or a playlist to watch.</p>
        </section>

        <section {...section("gacs")}>
          {heading("gacs")}
          <p>GACs bring together researchers who disagree on an open question: a team proposes one, debates it at a workshop with the community, and writes a position paper on what evidence would settle it. The GACs page lists all {gacs.length} from 2020 on, from the official CCN GAC site, with their full teams, proposals, workshop recordings and position papers or preprints where they exist. Their themes come from the same rules as papers, applied to each GAC’s question and summary, and team members are linked to researcher profiles only where their published name matches exactly.</p>
        </section>

        <section {...section("map")}>
          {heading("map")}
          <p>The map opens on papers. Each paper is described by its own text, themes, fine-grained topics and discipline mix, and placed with t-SNE so that papers on similar work sit close together. Distances between distant areas are less meaningful than what is nearby. Every dot is the same colour. Choosing a theme shades each paper by its own score for that theme, which is highest where the paper’s official CCN topic area names the theme.</p>
          <p>The researcher map, one toggle away, shows everyone with two or more CCN papers, in any author position; most authors have a single paper, which says little about where their work sits. Each person is described the same way, from the papers they wrote, with papers where they were last author counting twice as much, and laid out with the same t-SNE settings. Last authorship often signals a lab lead, but it is a publishing pattern, not a confirmed role, so the map never labels anyone a PI or supervisor. Dots are sized by how many CCN papers someone has. Choosing a theme shades each person by how aligned their work is with it: the average strength of that theme across all their CCN papers, relative to the most aligned person on the map.</p>
          <p>A year filter on both maps lights up one meeting: the papers presented there, or the researchers who had a paper there. On the paper map, picking an author (from search, or from a paper’s author list) lights up all of their papers at once. Filtered views keep their place in the address bar, so they can be shared. Names appear as you zoom in: none at the widest view, so no title is singled out by accident, then one per patch of the map, then every name that fits. Choosing a dot zooms the map in on it and numbers its eight nearest dots on the map, nearest first; the panel beside the map lists them by number with their full titles or names. A filled number means the two already share an author (or, on the researcher map, have written a paper together); a ring means they do not, so the work sits close but nobody has connected it yet. Paper pages and researcher profiles show the same eight as a small map under “Nearby on the map”. Papers and people not on the maps keep the earlier related papers and similar researchers, worked out from shared themes and text similarity.</p>
        </section>

        <section {...section("library")}>
          {heading("library")}
          <p>Search, filters and the maps run in your browser, over files published with the site. There are no accounts. Papers, talks and people you save are kept in this browser only: CCN Hub never receives them, and clearing your browser’s data clears them.</p>
        </section>

        <section {...section("rights")}>
          {heading("rights")}
          <p>Full papers, proceedings and recordings are linked on their original sites, never rehosted, and only recordings CCN itself published are linked. Titles, authors, affiliations and abstracts are shown as published in the official CCN archives. The content belongs to its authors and to CCN; the site’s code is open source under the MIT licence.</p>
          <p>Anyone can ask for a record to be corrected, or for a profile or abstract to be removed, through the <a href={correctionsUrl}>corrections link</a> at the foot of every page. A paper’s title and link to CCN’s page stay, as part of CCN’s public record.</p>
        </section>

        <section {...section("ai")}>
          {heading("ai")}
          <p>AI coding assistants helped write and revise the code behind CCN Hub. Every idea, design decision, data source and feature was chosen by the people who made the site, and everything the assistants produced was reviewed, tested and verified by them before it was published. Those people are responsible for the site and all of its content.</p>
          <p>No data on the site is written by AI. Papers, talks and GACs are copied from CCN’s pages by deterministic collectors, and themes, topics, researcher groupings, similarity and the maps come from the transparent rules and statistical methods described above, not from AI language models.</p>
        </section>

        <section {...section("makers")}>
          {heading("makers")}
          <p>CCN Hub is made by <a href={TANISH} target="_blank" rel="noreferrer">Tanish Mendki<span className="sr-only"> (personal website, new tab)</span></a> and Pinyuan Feng, in Nikolaus Kriegeskorte’s lab at Columbia University. The site is endorsed by CCN.</p>
          <p>Its archive collectors were informed by Kahini Mehta’s open-source CCNVisualizer.</p>
        </section>
      </div>
    </div>
  </div>;
}
