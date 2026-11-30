# CCN Hub

**CCN Hub is the discovery archive for Cognitive Computational Neuroscience (CCN), endorsed by CCN.** It brings every paper, talk, Generative Adversarial Collaboration (GAC) and researcher from the CCN meetings since 2017 into one place, so anyone can search the field, see who works on what, and follow how the meeting's research has changed.

Everything on the site comes from CCN's own published pages: the yearly paper archives, the meeting programmes and recordings, and the official GAC site. Each record links back to its source.

## What's on the site

The menu follows the five SPARC pillars: Scholar networks, Paper sharing, Academic exchange, Resource learning and Career development.

| Page | What it offers |
|---|---|
| **Home** | Search across everything, a network of the research themes, a slowly scrolling selection of papers from across the themes, and the next meeting. |
| **People** | A profile for each of 5,912 researchers, grouped from published author names: their papers, themes, talks, GACs, coauthors and similar researchers. |
| **Research map** | Researchers (or papers) placed so that similar work sits close together. Every dot is the same colour; choosing a theme shades each dot by how closely it aligns with that theme. |
| **Papers** | All 2,916 papers, by meeting, theme or text, with citations in APA, BibTeX and RIS. From 2025, CCN's 8-page proceedings papers are labelled, listed first and linked to their full text. |
| **Topics** | 16 research themes and their finer topics, each with its papers, most active researchers and trend over time. |
| **Field trends** | How CCN and its themes have grown and shifted since 2017. |
| **Talks** | Each meeting's keynotes, tutorials and contributed talks, with the recordings CCN published. Contributed talks link to the paper they present. |
| **GACs** | All 23 GACs from 2020 on, with an explanation of what a GAC is, full teams, proposals, recordings and position papers. |
| **Resources** | Courses, books and graduate-school application guides, gathered from BCOM. |
| **Careers** | Find researchers by research interest, and labs' own pages about joining. |
| **Saved** | A personal reading list of papers, talks and people, kept in the reader's browser. |

Search finds papers, people, topics and talks from one box, with suggestions as you type.

## Where the data comes from

| Content | Source | Years |
|---|---|---|
| Papers, authors, affiliations, abstracts | Official CCN paper archives (`20XX.ccneuro.org`) | 2017–2019, 2022–2026 |
| Talks and recordings | Official meeting sites; recordings only where CCN published them | 2017–2019, 2021–2026 |
| GACs | Official CCN GAC site (`gac.ccneuro.org`) | 2020–2026 |
| Resources and lab joining pages | BCOM's public resource list | — |

CCN 2020 was postponed and CCN 2021 ran online without a paper track, so those years have talks and GACs but no papers.

Some things on the site are derived from that data, not published by CCN. They are labelled as such:

- **Themes and topics.** CCN's official topic areas (2025–2026) set a paper's main theme. Other years are tagged by transparent rules and by similarity to officially labelled papers. Inferred tags have a dashed outline.
- **Researcher profiles.** Name variants are grouped only with supporting evidence, such as a shared coauthor or the same affiliation. Profiles never describe anyone as a PI, supervisor or recruiter from authorship alone.
- **Similarity.** Related papers, similar researchers and the map come from the text, themes and topics of each paper.

The [About page](https://tmendki.github.io/ccneuro-hub/about/) on the site explains each method in more detail.

## How it works

```text
Official CCN sites ──► Python collectors (pipeline/) ──► JSON data files (apps/web/src/data/)
                                                              │
                         GitHub Pages ◄── static site (Next.js, apps/web/) ◄─┘
```

1. **Collectors** in `pipeline/` read the official CCN pages, normalise the records, tag themes, group researchers and build the maps.
2. **Data files** they write are committed to this repository, so every data change can be reviewed.
3. **The website** in `apps/web/` is built from those files into a fully static site: every page is generated ahead of time. Search and filtering run in the reader's browser over small index files published with the site.
4. **GitHub Actions** publishes the site to GitHub Pages on every change to `main` and once a day. Once a month, a workflow re-collects the data and opens a pull request for review.

There is no server or database to run. More detail is in [docs/architecture.md](docs/architecture.md).

## Running it locally

You need Node.js 20 or newer. Python 3.11 or newer is only needed to refresh the data.

```bash
cd apps/web
npm install
npm run dev            # http://localhost:3000
```

To build the static site exactly as it is published:

```bash
npm run build          # writes apps/web/out/
npm run serve          # serves out/ on http://localhost:3000
```

To refresh the data from the official CCN sites:

```bash
pip install -e './pipeline[discovery,scrape]'
./scripts/update-data.sh
```

**Checks:** `make test` (collectors), then `npm test` and `npm run build` in `apps/web`.

## Repository layout

```text
apps/web/            The website (Next.js, exported as static files)
  src/app/           Pages and components
  src/lib/           Data loading, search, citations, taxonomy
  src/data/          The data files the site is built from (written by the pipeline)
pipeline/            Python collectors, tagging, researcher grouping and maps
scripts/             update-data.sh: refreshes every data file
docs/                How it works, how to maintain and deploy it, data sources
.github/workflows/   Checks, deployment and the monthly data refresh
```

## Documentation

- [Architecture](docs/architecture.md): how the pipeline, data files, static site and search fit together.
- [Maintenance](docs/maintenance.md): what to do when a new meeting is announced, a researcher reports a mistake or a CCN page changes.
- [Deploying](docs/deploying.md): GitHub Pages setup, custom domains and moving the repository.
- [Data dictionary](docs/data-dictionary.md): the fields in each data file.
- [Source audit](docs/source-audit.md): every CCN source, year by year.
- [Data rights](docs/data-rights.md): attribution, licences and removal requests.

## Credits

Created by Tanish Mendki and Pinyuan Feng, Kriegeskorte Lab, Columbia University, and endorsed by CCN.

The archive collectors were informed by Kahini Mehta's MIT-licensed [CCNVisualizer](https://github.com/kahinimehta/CCNVisualizer). Conference content belongs to its authors and to CCN. The code in this repository is MIT-licensed; see [LICENSE](LICENSE).
