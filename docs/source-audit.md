# CCN source audit

Last checked: 2026-10-27. Availability means observed public access, not complete
coverage. Counts are dated observations produced by the direct scraper.

| Year | Observed source | Format / availability | Current candidates | Extraction approach and limitations |
|---|---|---|---:|---|
| 2017 | https://2017.ccneuro.org/index.html@p=618.html | Public HTML table; title, ordered author string, PDF link | 241 | Implemented direct PDF-table adapter. Abstracts are extracted from the linked PDFs. |
| 2018 | https://2018.ccneuro.org/Papers/AcceptedPapers.html | Public legacy accepted-paper table and detail pages | 204 | Implemented legacy adapter. Detail pages add abstracts, DOI/PDF and license text where present. Author/affiliation comma lists are split conservatively. |
| 2019 | https://2019.ccneuro.org/Papers/AcceptedPapers.html | Public legacy accepted-paper table and detail pages | 306 | Implemented legacy adapter. Inspected detail pages expose DOI, PDF, abstract and Creative Commons text. |
| 2020 | https://2020.ccneuro.org/ | Homepage states "CCN 2020 has been postponed to 2021"; only the online GAC series ran | 0 | No paper track exists (verified 2026-11-05). Not a coverage gap; the site labels the year as having no papers. |
| 2021 | https://2021.ccneuro.org/technical_program.html | Online meeting (7 Sep–1 Oct 2021): GACs, keynotes & tutorials, Algonauts | 0 | No paper or poster track (verified 2026-11-05). Talks are collected by `pipeline/sources/ccn_talks.py`. |
| 2022 | https://2022.ccneuro.org/accepted_papers.html | Public legacy table and card-style detail pages | 217 | Implemented legacy adapter; detail pages provide ordered author text, abstract, track, DOI and license. |
| 2023 | https://2023.ccneuro.org/accepted_papers.html | Public card/table archive with author, track and manuscript fields | 359 | Implemented richer legacy listing adapter. Link count is higher than unique PaperNum count, so stable ID deduplication is required. |
| 2024 | https://2024.ccneuro.org/poster-sessions/?view=all | Public MeetingTrakr poster table and detail pages | 473 discovered / 471 retained | Implemented MeetingTrakr adapter. Two titles explicitly marked `[GAC update]` are excluded. Listing names use `Last, First`; detail pages normally provide full ordered authors and PDF links. |
| 2025 | https://2025.ccneuro.org/poster-sessions/?view=all | Public MeetingTrakr poster table and detail pages | 550 | Implemented MeetingTrakr adapter. Detail pages mark proceedings papers ("Proceeding: Full Text on OpenReview", 26 in 2025) and extended abstracts. |
| 2026 | https://2026.ccneuro.org/search-papers/ | Public POST search form plus MeetingTrakr-style detail pages | 568 | Implemented POST search adapter; proceedings are marked as in 2025 (20 in 2026). This count is a dated observation, not an invariant expected total. |

## Direct scraper implementation

The direct adapters are in `pipeline/sources/ccn_direct.py`. They were informed
by Kahini Mehta's MIT-licensed CCNVisualizer
(https://github.com/kahinimehta/CCNVisualizer) and its documented archive
mapping, then rewritten around CCN Hub's
normalized records and provenance model. Improvements include:

- retry/backoff, a descriptive user agent, rate limiting and content-addressed
  raw response caching;
- year-qualified source IDs and deterministic internal UUIDs;
- exact-ID deduplication during discovery instead of fuzzy title carry-forward;
- record-level checksums, retrieval timestamps, parser versions and extraction
  annotations;
- conservative author parsing that removes email addresses and does not claim
  identity resolution;
- explicit partial-year replacement and machine-readable coverage reports;
- deterministic, auditable topic rules and TF-IDF/SVD coordinates rather than a
  required proprietary classification API.

The 2026-10-27 live metadata validation discovered 2,918 rows and emitted 2,916
after two labeled 2024 GAC updates were excluded. 2020 (postponed) and 2021
(online, no paper track) had no accepted papers, so they have no adapters.

## Generative Adversarial Collaborations

Checked 2026-11-06. `pipeline/sources/ccn_gacs.py` reads the official CCN GAC
site (https://sites.google.com/ccneuro.org/gac2020/, linked from ccneuro.org as
gac.ccneuro.org):

- **"GACs by year"**: every GAC from 2020 to 2025 as one paragraph with its title, team and
  bracketed links (proposal, workshop recording, position paper, commentary),
  with "(preprint)" or "(awaiting submission)" marking the paper's status.
  Year headings are split across inline spans.
- **Per-GAC pages (2022 on)**: the abstract or short description, team affiliations,
  the kickoff date, and the proposal PDF on Google Drive. 2026 is not on the index
  yet, so it is read from its year page and per-GAC pages.
- **2020 page**: per-workshop dates and descriptions. 2021 has titles and links
  only; its proposals and abstracts are on OpenReview, whose API returned a bot
  challenge on 2026-11-06, so 2021 GACs are tagged from their titles alone.

Observed: 23 GACs (6, 4, 3, 2, 2, 3, 3 for 2020–2026), 20 recordings, 5
published position papers and 5 preprints. Themes come from the paper tagging
rules applied to each GAC's title and description; team members are linked to
researcher profiles by exact folded name, as talk speakers are. The
unrelated ccn-gacs.github.io summary was not used as a source.

## Rights and safety

See [data-rights.md](data-rights.md). Private OpenReview notes and reviews are
never collected, and emails found in papers are never stored.
