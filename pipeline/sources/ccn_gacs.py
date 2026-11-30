"""Generative Adversarial Collaborations from the official CCN GAC site.

The "GACs by year" page lists every GAC with its team and links to the
proposal, workshop recording and position paper. Each GAC from 2022 on also
has its own page with the abstract, team affiliations and kickoff details;
2020 GACs are described on one shared page. Years the index has not caught
up with yet are read from their year page.
"""

from __future__ import annotations

import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup, NavigableString, Tag as Node
from tqdm import tqdm

from ..http import CachedHttpClient
from ..identity import fold
from ..models import Author, Gac
from ..normalize import clean, normalized, stable_id

PARSER_VERSION = "ccn-gacs/v1"
SITE = "https://sites.google.com/ccneuro.org/gac2020/"
INDEX_URL = urljoin(SITE, "gacs-by-year")
YEAR_HEADING = re.compile(r"^(20\d\d) GACs$")
SUBPAGE = re.compile(r"/gacs-by-year/(20\d\d)-gacs(?:_\d+)?(?:/(20\d\d-\d+))?/?$")
# Lines on a GAC page that end its abstract.
SUMMARY_END = re.compile(r"^(>>>|Download this GAC|GAC kickoff|Kickoff workshop|Please fill|Schedule|Comment on)", re.I)
TEAM_HEADER = re.compile(r"^(Authors|Organizers.*|Other contributors|Team)\s*:?\s*$", re.I)
# "GAC kickoff workshop, August 6th at CCN" and "Kickoff workshop schedule at CCN 2023 on Friday, 25th of August"
KICKOFF = (re.compile(r"kickoff workshop,?\s+(?P<month>[A-Z][a-z]+)\s+(?P<day>\d{1,2})(?:st|nd|rd|th)?\s+at\s+CCN", re.I),
           re.compile(r"kickoff workshop[^\n]*?\bon\s+(?:\w+day,\s+)?(?P<day>\d{1,2})(?:st|nd|rd|th)?\s+of\s+(?P<month>[A-Z][a-z]+)", re.I))
WORKSHOP_STOP = re.compile(r"^(Schedule|Workshop schedule|Read more|Full proposal|Invited speakers|If you want to read more)", re.I)


def _soup(raw: bytes) -> BeautifulSoup:
    return BeautifulSoup(raw.decode("utf-8", errors="replace"), "lxml")


def title_key(title: str) -> str:
    return normalized(fold(title)).replace(" ", "")


def _lines(paragraph: Node) -> list[list[Node | str]]:
    """Split a paragraph on <br>, keeping the nodes of each visual line."""
    lines: list[list[Node | str]] = [[]]
    for node in paragraph.descendants:
        if isinstance(node, Node) and node.name == "br":
            lines.append([])
        elif isinstance(node, NavigableString) and not any(parent.name == "a" for parent in node.parents if parent is not paragraph):
            lines[-1].append(str(node))
        elif isinstance(node, Node) and node.name == "a":
            lines[-1].append(node)
    return [line for line in lines if clean("".join(item if isinstance(item, str) else item.get_text() for item in line))]


def _line_text(line: list[Node | str]) -> str:
    return clean("".join(item if isinstance(item, str) else item.get_text() for item in line))


def _names(text: str) -> list[Author]:
    return [Author(name=clean(name)) for name in re.split(r",\s*|\s+&\s+|\s+and\s+", text) if clean(name)]


def recording_host(url: str | None) -> str | None:
    if not url: return None
    return "panopto" if "panopto" in url else "youtube" if re.search(r"youtu\.?be", url) else "other"


def parse_index(raw: bytes, url: str, retrieved_at: str) -> list[Gac]:
    soup = _soup(raw)
    gacs: list[Gac] = []
    year: int | None = None
    for block in soup.find_all(["h1", "h2", "h3", "h4", "p"]):
        text = clean(block.get_text(""))
        if block.name != "p":
            if match := YEAR_HEADING.match(text): year = int(match.group(1))
            continue
        lines = _lines(block)
        if year is None or len(lines) < 3 or not _line_text(lines[-1]).startswith("["):
            continue
        title = _line_text(lines[0]).rstrip(" .")
        page = next((urljoin(url, item["href"]) for item in lines[0] if isinstance(item, Node) and item.get("href")), None)
        gac = Gac(id=stable_id("ccn_gac", f"{year}:{title_key(title)}"), year=year, title=title,
                  team=_names(_line_text(lines[1])), page_url=page if page and (match := SUBPAGE.search(page)) and match.group(2) else None,
                  source_url=url, retrieved_at=retrieved_at)
        links = _line_text(lines[-1])
        for item in lines[-1]:
            if not isinstance(item, Node) or not item.get("href"): continue
            label, href = clean(item.get_text()).casefold(), item["href"]
            if label == "proposal": gac.proposal_url = href
            elif label.startswith("workshop recording"): gac.recording_url, gac.recording_host = href, recording_host(href)
            elif label.startswith("position paper"):
                gac.paper_url = href
                gac.paper_status = "preprint" if re.search(r"position paper\s*\]?\s*\(preprint\)", links, re.I) else "published"
            elif label.startswith("commentary"): gac.commentary_url = href
        gacs.append(gac)
    return gacs


def _content_lines(soup: BeautifulSoup) -> list[str]:
    """Visible text lines of a Google Sites page body, after the navigation."""
    lines = []
    for block in soup.find_all(["h1", "h2", "h3", "h4", "h5", "p", "li"]):
        if block.find(["p", "li"]): continue
        lines.extend(_line_text(line) for line in _lines(block))
    # The navigation menu repeats three times; content follows its last item.
    last = max((index for index, line in enumerate(lines) if line == "Instructions for authors"), default=-1)
    body = lines[last + 1:]
    end = next((index for index, line in enumerate(body) if line in {"Report abuse", "Instructions for CCN community members:"}), len(body))
    return body[:end]


def parse_gac_page(raw: bytes) -> dict:
    """Title, team with affiliations, abstract, kickoff and proposal link from one GAC's page."""
    soup = _soup(raw)
    lines = _content_lines(soup)
    start = next((index for index, line in enumerate(lines) if re.match(r"^20\d\d GAC \d+$", line)), None)
    if start is None or start + 1 >= len(lines): return {}
    title = lines[start + 1].rstrip(" .")
    team, summary, mode = [], [], "team"
    for line in lines[start + 2:]:
        if re.match(r"^(Abstract|Short description)\s*:?$", line, re.I): mode = "summary"; continue
        if mode == "summary":
            if SUMMARY_END.match(line): break
            summary.append(line)
        elif TEAM_HEADER.match(line): continue
        elif "," in line and len(line) < 140:
            name, affiliation = line.split(",", 1)
            team.append(Author(name=clean(name), affiliation=clean(affiliation) or None))
        elif line.startswith("Authors:"):
            team.extend(_names(line.split(":", 1)[1]))
    whole = "\n".join(lines)
    kickoff = next((match for pattern in KICKOFF if (match := pattern.search(whole))), None)
    proposal = next((link["href"] for link in soup.find_all("a", href=True) if "drive.google.com/file" in link["href"]), None)
    recording = next((link["href"] for link in soup.find_all("a", href=True)
                      if recording_host(link["href"]) in {"youtube", "panopto"} and "recording" in clean(link.get_text(" ")).casefold()
                      or re.search(r"recording", clean((link.find_parent(["p", "div"]) or link).get_text(" ")), re.I) and recording_host(link["href"]) in {"youtube", "panopto"}), None)
    return {"title": title, "team": team, "summary": clean(" ".join(summary)) or None,
            "kickoff_date": f"{kickoff['month']} {int(kickoff['day'])}" if kickoff else None, "proposal_url": proposal, "recording_url": recording}


def parse_year_page(raw: bytes, year: int, url: str, retrieved_at: str) -> list[Gac]:
    """GACs listed on a year page as a title line followed by a line of names."""
    lines = _content_lines(_soup(raw))
    gacs = []
    for title, people in zip(lines, lines[1:]):
        if title.endswith("?") or (len(title.split()) > 4 and ":" in title and "," not in title):
            if people.count(",") >= 2 and not people.endswith("?"):
                gacs.append(Gac(id=stable_id("ccn_gac", f"{year}:{title_key(title)}"), year=year, title=title.rstrip(" ."),
                                team=_names(people), source_url=url, retrieved_at=retrieved_at))
    return gacs


def parse_2020_workshops(raw: bytes) -> dict[str, dict]:
    """Per-workshop date and description from the shared 2020 page, keyed by title."""
    lines = _content_lines(_soup(raw))
    start = next((index for index, line in enumerate(lines) if line == "Individual workshop schedules"), len(lines))
    found: dict[str, dict] = {}
    current = None
    for index in range(start + 1, len(lines)):
        line = lines[index]
        if index + 1 < len(lines) and lines[index + 1].startswith(">> link to recording"):
            current = title_key(line.rstrip(" ."))
            found[current] = {"date": None, "summary": None}
        elif current and not found[current]["date"]:
            match = re.match(r"^\w+day, (\w+ \d+)", line)
            if match: found[current]["date"] = match.group(1)
        elif current and line.startswith("Workshop organizers"):
            # The description runs until the schedule; short lines are subheadings such as "Overview".
            parts = []
            for text in lines[index + 1:index + 8]:
                if WORKSHOP_STOP.match(text): break
                if len(text) > 40: parts.append(text)
            found[current]["summary"] = clean(" ".join(parts)) or None
    return found


def _merge_team(listed: list[Author], detailed: list[Author]) -> list[Author]:
    """The index's team order and membership, with affiliations from the GAC's own page."""
    if not listed: return detailed
    affiliations = {fold(author.name): author.affiliation for author in detailed}
    surnames = {fold(author.name).split()[-1]: author.affiliation for author in detailed if author.name.split()}
    for author in listed:
        key = fold(author.name)
        author.affiliation = affiliations.get(key) or (surnames.get(key.split()[-1]) if key.split() else None)
    return listed


def scrape_gacs(client: CachedHttpClient) -> tuple[list[Gac], list[str]]:
    warnings: list[str] = []
    index = client.get(INDEX_URL)
    soup = _soup(index.content)
    gacs = parse_index(index.content, INDEX_URL, index.retrieved_at)
    by_title = {title_key(gac.title): gac for gac in gacs}

    pages = sorted({urljoin(INDEX_URL, link["href"]) for link in soup.find_all("a", href=True) if SUBPAGE.search(urljoin(INDEX_URL, link["href"]))})
    for url in tqdm(pages, desc="CCN GAC pages", unit="page"):
        match = SUBPAGE.search(url)
        year = int(match.group(1))
        fetched = client.get(url)
        if match.group(2):
            details = parse_gac_page(fetched.content)
            if not details:
                warnings.append(f"No GAC found on {url}"); continue
            gac = by_title.get(title_key(details["title"])) or next(
                (item for item in gacs if item.year == year and item.page_url and item.page_url.rstrip("/").endswith(match.group(2))), None)
            if gac is None:
                gac = Gac(id=stable_id("ccn_gac", f"{year}:{title_key(details['title'])}"), year=year, title=details["title"],
                          source_url=url, retrieved_at=fetched.retrieved_at)
                gacs.append(gac); by_title[title_key(gac.title)] = gac
            gac.page_url = url
            gac.team = _merge_team(gac.team, details["team"])
            gac.summary = gac.summary or details["summary"]
            gac.proposal_url = gac.proposal_url or details["proposal_url"]
            if not gac.recording_url and details["recording_url"]:
                gac.recording_url, gac.recording_host = details["recording_url"], recording_host(details["recording_url"])
            if details["kickoff_date"]: gac.kickoff = f"{details['kickoff_date']}, {year} · CCN {year}"
        elif year == 2020:
            for key, workshop in parse_2020_workshops(fetched.content).items():
                gac = by_title.get(key) or next((item for item in gacs if item.year == 2020 and (title_key(item.title).startswith(key[:30]) or key.startswith(title_key(item.title)[:30]))), None)
                if gac is None: continue
                gac.summary = gac.summary or workshop["summary"]
                gac.kickoff = f"{workshop['date']}, 2020 · online" if workshop["date"] else gac.kickoff
        elif not any(gac.year == year for gac in gacs):
            listed = parse_year_page(fetched.content, year, url, fetched.retrieved_at)
            for gac in listed: by_title.setdefault(title_key(gac.title), gac)
            gacs.extend(listed)

    for gac in gacs:
        if not gac.kickoff:
            gac.kickoff = f"October {gac.year} · online" if gac.year <= 2021 else f"CCN {gac.year}"
    if not gacs: warnings.append("No GACs found on the index page")
    return sorted(gacs, key=lambda gac: (-gac.year, gac.title)), warnings
