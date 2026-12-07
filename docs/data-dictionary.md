# Data dictionary

The pipeline writes these files to `apps/web/src/data/` (see
[architecture.md](architecture.md) for which step writes which). Researchers are
provisional entities: exact normalized-name matches are not sufficient evidence
to merge two people.

## Papers (`papers.json`)

Each paper has:

- `id`, `title`, `year`, `track`, optional `abstract`, `doi`, `pdf_url`
- `paper_format`: `proceedings` (CCN's 8-page proceedings papers) or
  `extended_abstract`, where the official page says (2025 on), and
  `full_text_url`, a proceedings paper's full text on OpenReview
- `spotlight`: true when the official page marks the paper "Spotlight
  Presentation" (2026 on). The site also tags papers given as a contributed
  talk, from `talks.json`.
- `abstract_reuse_status`: the licence the archive states, if any
- `authors`: ordered objects with `name`, published `affiliation`, optional
  verified `researcher_id`, and `provisional_researcher_id` (see below)
- `sources`: one or more objects with source name, record ID, URL, retrieval
  timestamp, checksum, parser version, license notes, optional cached raw payload
  path and field-level extraction annotations
- `keywords`, `inferred_topics`, optional `poster_number`, `projection_x` and
  `projection_y`; inferred values are discovery aids rather than source claims
- `tags`: structured discovery tags (taxonomy in `pipeline/taxonomy.py`), each
  `{label, level, rank, source, score, parent, evidence}`:
  - `level`: `theme` (16 broad themes) or `subtopic` (fine-grained, with a
    `parent` theme)
  - `rank`: one `primary` theme, up to two `secondary` themes, up to four
    `tertiary` subtopics
  - `source`: `ccn_topic_area` (official CCN topic area, 2025–2026),
    `similar_papers` (themes voted by the 15 most similar papers that have a
    topic area; used for 2017–2024), `author_keywords` or `text_rules`
  - `score`: heuristic 0–1 ranking value, not a calibrated probability;
    `evidence` lists matched phrases or the topic area
  - `inferred_topics` is kept as the primary + secondary theme labels
- `discipline_mix`: share of cognitive science / neuroscience / AI evidence
  (2017 CCN discipline areas act as a strong prior)

## Researchers (`researchers.json`)

`--researcher-output` writes researcher embeddings built from those papers:
`clusters` (id, label, size, top themes/subtopics, discipline mix) and
`researchers` keyed by exact normalized name, with soft cluster memberships,
interdisciplinarity (normalized theme + discipline entropy), theme/subtopic
profiles, a 2D layout and similar non-coauthor researchers.

`python -m pipeline.evaluate_tags --input <papers.json>` re-tags papers that
have an official topic area with that area hidden, and reports how often the
text-only themes match the area's mapped themes.

Direct CCN source identities use `ccn_archive` plus a year-qualified record ID
such as `2025:7a037ikWOC`. Qualification is required because numeric paper and
poster identifiers repeat across meetings.


`provisional_researcher_id` (`pipeline/identity.py`) groups published name
forms. Forms that differ only in case, accents, punctuation or spacing always
group; compatible variants (nicknames, initials, missing middle names) merge
only with supporting evidence: a shared coauthor, the same published
affiliation, or (full first names only) paper-text cosine >= 0.4. Forms with
conflicting middle initials or that co-occur on one paper never merge. The
researcher output lists `name_variants` and `grouping_evidence` per person.

## Talks (`talks.json`)

`python -m pipeline.talks --output <talks.json> --papers <papers.json> --gacs <gacs.json>` collects
keynotes, tutorials, events and talks from each official CCN meeting site (2017-2019,
2021-2026; `pipeline/sources/ccn_talks.py`). Each talk has `year`, `kind`
(keynote, tutorial, event, contributed; the section it sits in), `format` (the
name CCN gave the format that year, such as "Keynote & Fireside Chat",
"Challenges and Controversies", "K&T Tutorial" or "Community Event"), optional
`title` and `session`, ordered `speakers` (with `provisional_researcher_id` when the
published name exactly matches a paper author), `page_url`, and recording
fields:

- `session`, and for contributed talks `paper_id` (the paper the talk presents,
  matched by paper number or by title at the same meeting); GAC workshops are
  left out
- `recording_scope`: `talk`, or `session` when one video covers a whole
  contributed-talk session
- `recording_url` / `recording_host` (youtube, panopto): a recording the
  official site links for that talk (`recording_source: ccn_site`; for 2026
  K&Ts and community events, the video on the event's own CCN page); or a video
  matched inside the official meeting playlist through the YouTube Data API
  (`recording_source: youtube_api`, only when `YOUTUBE_API_KEY` is set and the
  speaker's surname matches exactly one video)
- `playlist_url`: the meeting's official recordings playlist, when the site
  publishes one instead of per-talk links (2022-2024)

Each year's formats come from the page that is authoritative for that year: the
videos pages (2017-2019), the technical programme (2021-2023), or the schedule of
events with organizers from the Keynotes & Tutorials and Community Events pages
(2024-2026); each K&T and community event takes its own page from those listings.
Socials on the schedule (2026's Back2NY, filed as "Panel") are not collected. The 2018-2019 "Tutorial and Special Event Speakers" lists do not say
who did which, so they only lend affiliations. A meeting whose site links no
playlist gets its CCN YouTube channel playlist on the Talks & Events page
(`CHANNEL_PLAYLISTS` in `apps/web/src/app/talks/TalksMeeting.tsx`).

YouTube pages are never scraped; the API key is never written to the HTTP cache.

## GACs (`gacs.json`)

`python -m pipeline.gacs` reads the official GAC site. Each GAC has `year`,
`title`, ordered `team` (linked to researchers like talk speakers), `summary`,
`kickoff`, `page_url`, `proposal_url`, `recording_url`, `paper_url`,
`paper_status` (`published`, `preprint` or `awaiting`), `commentary_url` and
inferred theme `tags`.

## Maps (`researcher-map.json`, `paper-map.json`)

Both maps list each dot's t-SNE position (`x`, `y`), `primary_theme`, nearest
`neighbors` by text similarity and links: collaborators for the researcher map,
papers sharing authors (`shared`) for the paper map. The site does not use the
`neighbors` field: it lists each dot's eight nearest dots by distance on the
map itself (`nearestOnMap` in `apps/web/src/lib/map-data.ts`). The researcher map includes everyone
with at least `criteria.min_papers` CCN papers (two), in any author position.
Each person also has `total_papers`, `senior_papers` (papers where they were
last author on a full multi-author list; used only to weight their position)
and `recent_papers`.
