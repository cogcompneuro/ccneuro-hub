# Architecture

CCN Hub has two halves that meet at a set of JSON files:

```text
Official CCN sites
      │  pipeline/ (Python): collect, normalise, tag, group, map
      ▼
apps/web/src/data/*.json   ← committed; every change is reviewed in a pull request
      │  apps/web/ (Next.js): render every page ahead of time
      ▼
apps/web/out/  ──►  GitHub Pages
```

Nothing runs on a server. The site is plain HTML, CSS, JavaScript and JSON, so any static host can serve it.

## The pipeline

`scripts/update-data.sh` runs every step in order and writes these files to `apps/web/src/data/`:

| File | Step | What it holds |
|---|---|---|
| `papers.json` | `pipeline.ingest` | Every paper: title, ordered authors and affiliations, abstract, DOI, poster number, format (proceedings or extended abstract), source record, and the inferred themes, topics and related papers |
| `researchers.json` | `pipeline.ingest --researcher-output` | Researcher groups (name variants and the evidence for grouping them), affiliations, theme profiles, clusters and similar researchers |
| `researcher-map.json` | `pipeline.researcher_map` | The researcher map: everyone with two or more CCN papers, placed with t-SNE, with their neighbours and collaborators |
| `paper-map.json` | `pipeline.paper_map` | The paper map: every paper placed with t-SNE, with shared-author and similar-paper links |
| `gacs.json` | `pipeline.gacs` | GACs from the official GAC site: teams, summaries, proposals, recordings, papers |
| `talks.json` | `pipeline.talks` | Keynotes, tutorials, events (by the format names CCN gave them) and contributed talks, their recordings, and the paper each contributed talk presents |
| `bcom-resources.json` | Edited by hand | Courses, guides and labs' joining pages copied from BCOM's public list, for the Resources and Careers pages (parked in `src/app/_parked/`, not on the site) |

How the main steps work:

- **Fetching.** `pipeline/http.py` (`CachedHttpClient`) rate-limits requests, retries with backoff, identifies itself with `CCN_HUB_USER_AGENT`, and caches raw responses in `data/cache/` so a refresh only downloads what changed. The cache is not committed.
- **One parser per page format.** `pipeline/sources/ccn_direct.py` reads the paper archives. There are four formats: the 2017 PDF table, the 2018–2023 legacy archive, MeetingTrakr poster sessions (2024–2025) and the 2026 search form. `ccn_talks.py` and `ccn_gacs.py` do the same for talks and GACs. Every record keeps its source URL, retrieval time, checksum and parser version.
- **Tagging.** `pipeline/enrich.py` and `pipeline/taxonomy.py` assign one primary theme, up to two secondary themes and a few finer topics. CCN's official topic areas decide the primary theme where they exist. `python -m pipeline.evaluate_tags` measures how often the inferred themes agree with the official areas.
- **Researchers.** `pipeline/identity.py` groups name variants only with evidence (a shared coauthor, the same affiliation, or very similar paper text). `pipeline/researchers.py` builds each person's profile and similar researchers.
- **Maps.** Each person or paper is described by text, themes, topics and discipline mix, then laid out with t-SNE. Related papers and similar researchers come from these descriptions directly, not from map positions.
- **Checks.** `pipeline.audit` reports counts, missing fields and duplicates. The collector tests in `pipeline/tests/` use saved copies of each page format.

To refresh only some years: `./scripts/update-data.sh --years 2027 --merge-existing`.

## The website

The site is a Next.js app exported as static files (`output: "export"` in `apps/web/next.config.mjs`). `npm run build` renders all of about 9,000 pages ahead of time: every paper, researcher, topic, GAC and meeting page. Then `scripts/prune-export.mjs` removes Next's prefetch files, which keeps the site at about 600 MB, under GitHub Pages' 1 GB limit. Links don't prefetch (`src/app/components/SiteLink.tsx`); a click fetches only the page it opens.

**Reading the data.** `src/lib/data.ts` loads the JSON files at build time and builds researchers, topics and lookups. `src/lib/discovery.ts` (topics and related papers), `src/lib/home.ts` (home page) and `src/lib/map-data.ts` (map nodes) derive what each page shows.

**Search, filters and pagination.** A static site can't run a search on a server, so these run in the reader's browser:

- `src/lib/search.ts` holds the search and listing rules: how papers, people, topics and talks are matched and ranked, and how the Papers page sorts (proceedings first within a meeting, then poster order). The build uses it to render each list's default view, and the browser runs the same code for any other query. Both always agree.
- `src/lib/search-index.ts` builds compact index files, published as `/data/papers.json`, `people.json`, `topics.json`, `talks.json` and `abstracts.json` by the route handlers in `src/app/data/`. The maps are published the same way as `map-people.json` and `map-papers.json`.
- `src/lib/use-index.ts` fetches those files the first time a page needs them, and only the parts it needs. For example, abstracts load only when there is text to search.

Pages that read the query string (`?q=`, `?year=`, `?theme=`, `?format=`, `?page=`) render their default view at build time, then recompute in the browser when the URL asks for something else. Each URL still shows the same thing it would have on a server, so links stay shareable. Search fields filter as the reader types (`src/app/components/SearchInput.tsx`), updating the URL in place. Tabs whose content is already on the page (GACs by year) just show or hide sections (`src/app/components/ParamTabs.tsx`). Each meeting's talks have their own page (`/talks/2025/`).

**Saved items** are stored in the reader's browser (`src/lib/library.ts`, under `localStorage`), as a list of ids. The Saved page turns them into cards using the published index.

**The base path.** On GitHub Pages a project site is served under `/<repository>/`. The deploy workflow sets `NEXT_PUBLIC_BASE_PATH` from the Pages configuration. Next's links add it automatically; `withBase()` in `src/lib/site.ts` adds it to the few plain URLs (data fetches, form actions, the map's address bar).

**Look and branding** follow ccneuro.org:
- **Logo:** `src/assets/ccn-logo.svg` is CCN's official mark, which also serves as the browser-tab icon (`src/app/icon.svg`). `src/assets/ccn-wordmark.svg` holds the "CCN" letters from CCN's official lockup.
- **One stylesheet:** `src/app/system.css` holds every style. Its first block defines the tokens the rest uses: the page column every page sits in (`--page-width`), a type scale (`--text-3xs` to `--text-display`), letter-spacing (`--tracking-*`), section spacing (`--space-section`), radii (`--radius-control` for buttons and inputs, `--radius-content` for cards and panels), control heights (`--control` for buttons and tabs, `--control-field` for inputs) and card surfaces (`--card-border`, `--shadow-card`). New styles should use these rather than new values.
- **Fonts:** Inter, self-hosted at build time.
- **Colours:** CCN's warm off-white, near-black and teal, set as variables at the top of `system.css`. Cards and panels are solid white with a hairline border on the off-white page. `system.css` also sets the dark theme from CCN's dark grey and tan.
- **Dotted net:** the home page's dotted net (`src/app/components/HeroDots.tsx`) follows the one on CCN's home page.

The 16 theme colours in `src/lib/taxonomy.ts` are separate and carry meaning on charts and maps, so they don't follow the brand.

**Things fixed at build time.** The next meeting card and deadlines are computed when the site is built. The deploy workflow rebuilds daily, so a passed deadline disappears within a day.

## Automation

| Workflow | When | What |
|---|---|---|
| `ci.yml` | Every push and pull request | Collector tests and data audit; site tests, typecheck and build |
| `deploy.yml` | Push to `main`, daily, or by hand | Builds the site and publishes it to GitHub Pages |
| `update-data.yml` | 1st of each month, or by hand | Re-collects everything in strict mode and opens a pull request with the changed data |
