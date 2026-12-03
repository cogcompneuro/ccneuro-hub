# Maintenance

What to do, and roughly how long it takes, when something changes: a new meeting, a researcher reporting a mistake, or an official CCN page moving. Most of the site is generated from CCN's pages, so maintenance usually means rerunning or adjusting a collector, not editing pages by hand.

Two roles are enough:

- **Editor:** anyone comfortable editing a file on GitHub. Handles meeting dates, deadlines, resource links and first replies to reports.
- **Maintainer:** someone who can run Python and a Node.js build, for example a graduate student in a CCN lab. Handles new years, parsers, corrections and updates.

Every change goes through a pull request. Merging it into `main` publishes the site within a few minutes ([deploying.md](deploying.md)).

## At a glance

| | Trigger | How often | Who | Effort |
|---|---|---|---|---|
| T1 | Next meeting or deadlines announced | Once a year | Editor | 15 min |
| T2 | A new year's accepted papers are published | Once a year | Maintainer | ½ day – 3 days |
| T3 | Keynotes or recordings are posted | Twice a year | Maintainer | 1 – 4 hours |
| T4 | New GACs are announced | Once or twice a year | Maintainer | Under 1 hour |
| T5 | The monthly data refresh opens a pull request | Monthly | Maintainer | 15 min – 4 hours |
| T6 | A researcher reports a profile error | As reported | Maintainer | 15 – 30 min |
| T7 | A paper's details are wrong | As reported | Maintainer | 15 min – 2 hours |
| T8 | Someone asks for removal | Rare | Maintainer | 30 min |
| T9 | A topic tag looks wrong | Batched, twice a year | Maintainer | 1 – 3 hours |
| T10 | A resource is suggested or a link breaks | As reported | Editor | 10 – 20 min |
| T11 | A security update is released | Monthly check | Maintainer | 30 min – 2 hours |
| T12 | The maintainer changes | Every year or two | Both | ½ day |

## Conference events

### T1 · The next meeting or its deadlines are announced

The home page's meeting card and the next-deadline line at the top of the Papers and GACs pages both read the `nextMeeting` block in `apps/web/src/lib/data.ts`.

1. From ccneuro.org, note the meeting name, city, venue, start and end dates, each submission deadline with its label, and the link to the GAC call.
2. Edit `nextMeeting`. Dates are written as `2027-07-26`, and each deadline is marked `"paper"` or `"gac"`.
3. Open a pull request, check the preview build passes, merge.

Once a meeting has ended, also add it to `pastMeetings` in the same file (year, city, a short detail, its official site and a landmark icon from `MeetingIcon`), so it appears under "Past meetings" on the home page. A new city needs a new icon in `apps/web/src/app/components/CityIcon.tsx`.

If this is forgotten, nothing breaks. Passed deadlines hide themselves at the end of the day, anywhere on Earth, and the meeting card disappears after the meeting ends. The daily deploy keeps this current.

### T2 · A new year's accepted papers are published

This is the largest recurring task. The work depends mainly on whether the new year's website looks like a previous one. So far CCN has used four formats: a PDF table (2017), the older HTML archive (2018–2023), MeetingTrakr poster sessions (2024–2025) and a paper search page (2026).

1. Find the official accepted-papers page and decide which known format it matches, if any.
2. Add the year, its URL and its format to `ARCHIVES` in `pipeline/sources/ccn_direct.py`. If the format is new, write a parser for the listing and paper pages, with a test built from a saved copy of the page in `pipeline/fixtures/`.
3. If CCN published official topic areas, map each one to the site's themes in `pipeline/taxonomy.py` (`CCN_TOPIC_AREAS`). Without this, the year's themes are inferred, which is less accurate.
4. Run `./scripts/update-data.sh`. Everything is rebuilt, because new papers change researcher grouping, similar researchers and both maps.
5. Read the coverage report (`data/coverage.json`) and the audit printed at the end. Check that the paper count matches CCN's listing, and look at failures, missing abstracts and missing authors. Check that the tag evaluation's agreement hasn't dropped.
6. Spot-check a few papers against CCN's pages, the profiles of the most prolific new authors (to catch wrong merges), the new year on the Papers page and the Trends page.
7. Update the README and About page wherever they name the covered years or counts. Then open a pull request with the code and data together.

### T3 · Keynotes, talks or recordings are posted

Each meeting site lays out its programme differently, so each year has its own small parser. Recording links are only taken from what CCN publishes.

1. Find the year's keynote, contributed-talk and schedule pages, and add the year to `TALK_SOURCES` in `pipeline/sources/ccn_talks.py`, reusing the closest previous year's parser. Check the schedule's category list: a new format name is kept as CCN wrote it, but `SCHEDULE_FORMATS` decides which categories are collected (talks and events only, not socials).
2. If CCN posts one YouTube playlist rather than a link per talk, make sure the `YOUTUBE_API_KEY` secret is set ([deploying.md](deploying.md)). Locally, set it in your shell; never write it into a file.
3. Run the talks step (the last two lines of `scripts/update-data.sh`). Check titles, speakers, sessions and recording links against the official pages, and that contributed talks found their papers.
4. Open a pull request.

### T4 · New GACs are announced

1. Run the GAC and talks steps. They read the official "GACs by year" page and each GAC's own page, so new GACs are picked up without code changes. GAC workshops are kept out of the talks list.
2. Compare the GACs, teams and links (proposal, recording, position paper) with the official site.
3. Open a pull request.

### T5 · The monthly data refresh opens a pull request

On the 1st of each month, **Refresh CCN data** re-collects everything in strict mode.

- **A pull request appears.** CCN's pages changed. Review the changed files: new or corrected papers are expected; large unexplained drops are not. Merge to publish.
- **No pull request.** Nothing changed.
- **The workflow fails.** An official page moved, changed layout or went offline. The live site is unaffected and keeps the last good data. Open the failed run, find the year and source that failed, then update the URL or parser and its test. If a page is gone for good, keep the existing data and note it in [source-audit.md](source-audit.md). Run the workflow again by hand to confirm.

## Reports from people

Every paper, profile and GAC page has a corrections link (`CORRECTIONS_URL`, see [deploying.md](deploying.md)). Each report should get a reply, and each fix should be recorded so it survives the next data refresh.

### T6 · A researcher reports an error with their profile

Profiles group author names across papers, merging variants only with supporting evidence. Common reports:

| Report | Fix |
|---|---|
| Two people in one profile | Split them, so each name variant goes to the right person |
| One person across two profiles | Merge them, for example after a name change |
| Wrong affiliation or spelling | Check CCN's record first; the site copies what CCN published |
| A talk is not on the profile | Link the speaker to the profile |

1. Reply to say the report was received.
2. Open the official CCN page for each paper involved (linked under "Record" on each paper's page).
3. Decide whether the error is in CCN's source or in the site's grouping.
4. Fix it. Grouping rules live in `pipeline/identity.py`. A corrections file that records individual merges, splits, renames and hidden items is planned. Until it exists, a one-off fix means a rule change or a note to fix it by hand after each refresh.
5. Open a pull request, merge, and confirm the fix with the person who reported it.

### T7 · A paper's title, authors or abstract is wrong

1. Compare the paper with its official CCN page.
2. If CCN's page is also wrong, ask the author to contact the CCN organisers. The next monthly refresh picks up their fix.
3. If the site read CCN's page incorrectly, fix the parser and add a test. This usually fixes every paper from that year with the same problem.
4. Open a pull request and reply.

### T8 · Someone asks for a profile or abstract to be removed

1. Confirm the request comes from the person concerned, for example from their institutional email address.
2. Hide the profile or abstract. The paper's title and link to CCN's page stay, as part of CCN's public record, unless CCN decides otherwise.
3. Publish, confirm with the requester, and keep a note of the request.

### T9 · A topic tag looks wrong

Themes come from CCN's official topic areas where they exist (2025 and 2026). Other papers' themes are inferred and shown with a dashed outline. On papers with a known topic area, the inferred theme agrees about 59% of the time.

1. Collect reports and group them by theme to find the rule causing them.
2. Adjust the rules in `pipeline/taxonomy.py`.
3. Run `make evaluate-tags` and keep the change only if agreement does not drop. Then refresh the data and open a pull request.

### T10 · A resource is suggested or a resource link breaks

The Resources page and labs' joining pages come from BCOM's public list, copied into `apps/web/src/data/bcom-resources.json`. Both pages are currently off the site, parked in `apps/web/src/app/_parked/`; this applies once they return.

1. Add, fix or remove the entry in that file.
2. Open the link to confirm it works, then open a pull request.

## System events

### T11 · A security update is released

1. Update the affected package: `npm install next@<version>` in `apps/web`, or the version range in `pipeline/pyproject.toml`.
2. Run `npm test`, `npm run build` and `make test`. Open the main pages of the built site to check them.
3. Open a pull request.

### T12 · The maintainer changes

1. Give the new maintainer admin access to the repository. Create a new YouTube API key in their Google Cloud project, and replace the `YOUTUBE_API_KEY` secret rather than passing the old key on.
2. Point `CORRECTIONS_URL` at an inbox they read, and make sure workflow failure emails reach them (GitHub → Settings → Notifications → Actions).
3. Walk through this guide and [architecture.md](architecture.md) together, then do one full refresh and deploy.
