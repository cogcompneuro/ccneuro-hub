"""Keynotes, tutorials, events and talks from official CCN meeting pages.

Every meeting site uses a different template, so each format has a small
parser. Each talk keeps the name CCN gave its format that year (`format`:
"Keynote & Fireside Chat", "Challenges and Controversies", "Community Event"),
taken from the page that is authoritative for that year: the videos pages
(2017-2019), the technical programme (2021-2023) or the schedule of events
(2024-2026). Recording links are only taken from what the official CCN pages
publish (per-talk YouTube embeds, Panopto links, per-session video pages, or a
meeting playlist). Contributed talks come from each meeting's own session
pages, which name the paper behind every talk.
Per-video matching inside a playlist uses the official YouTube Data API and
only runs when YOUTUBE_API_KEY is set; YouTube pages are never scraped.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup
from tqdm import tqdm

from ..http import CachedHttpClient
from ..identity import PARTICLES, compatible, fold, parse_name
from ..models import Author, Talk
from ..normalize import clean, stable_id
from .ccn_direct import split_legacy_authors

PARSER_VERSION = "ccn-talks/v3"
YOUTUBE_ID = re.compile(r"(?:youtube\.com/(?:watch\?v=|embed/)|youtu\.be/)([\w-]{11})")
PLAYLIST = re.compile(r"https?://(?:www\.)?youtube\.com/playlist\?list=([\w-]+)")
KEYNOTE_PAGE = re.compile(r"/keynote-(?!lectures|tutorial|s-tutorials|and-tutorials)[a-z-]+/?$")
CONTRIBUTED_SESSION = re.compile(r"/contributed-talk/?\?id=\d+")
LEGACY_SESSION = re.compile(r"view_session\w*\.html\?SessionID=\d+&(?:amp;)?talk")
LEGACY_VIDEO = re.compile(r"view_video\w*\.html\?c=\w+")
LEGACY_PAPER = re.compile(r"PaperNum=(\d+)")
# Housekeeping sessions recorded alongside the talks; not talks themselves.
NOT_A_TALK = re.compile(r"^(?:opening|closing)\s+remarks\b|^final\s+words\b", re.I)


def _soup(raw: bytes) -> BeautifulSoup:
    return BeautifulSoup(raw.decode("utf-8", errors="replace"), "lxml")


def _text(node) -> str:
    return clean(node.get_text(" ", strip=True)) if node else ""


# The section each kind of talk sits in on a meeting's page, in order.
KIND_ORDER = ["keynote", "tutorial", "event", "contributed", "talk"]
DEFAULT_FORMAT = {"keynote": "Keynote", "tutorial": "Tutorial"}


def _talk(year: int, kind: str, title: str | None, speakers: list[Author], source_url: str, retrieved_at: str, **extra) -> Talk:
    key = re.sub(r"\s+", "-", fold(title or " ".join(author.name for author in speakers) or kind).strip())[:80]
    extra.setdefault("format", DEFAULT_FORMAT.get(kind))
    return Talk(id=stable_id("ccn_talk", f"{year}:{kind}:{key}"), year=year, kind=kind,
                title=clean(title) or None, speakers=speakers, source_url=source_url, retrieved_at=retrieved_at, **extra)


def _youtube(video_id: str) -> str:
    return f"https://www.youtube.com/watch?v={video_id}"


def _recording(href: str) -> tuple[str | None, str | None]:
    """A single recording (not a playlist or channel) as (url, host)."""
    match = YOUTUBE_ID.search(href)
    if match:
        start = re.search(r"[?&](?:start|t)=(\d+)", href)
        return _youtube(match.group(1)) + (f"&t={start.group(1)}s" if start else ""), "youtube"
    if "panopto" in href and "Viewer.aspx" in href:
        return href, "panopto"
    return None, None


def _authors_line(node) -> list[str]:
    """Names from an author paragraph: "Ada Lovelace<sup>1</sup> (email), Grace Hopper<sup>2</sup>; <sup>1</sup>Univ A ..."."""
    for sup in node.find_all("sup"):
        sup.decompose()
    text = re.sub(r"\([^)]*@[^)]*\)|\([^)]*\[at\][^)]*\)", "", _text(node))
    text = re.sub(r"^Talk \d+,\s*[\d:]+\s*[ap]m\s*[–-]\s*", "", text.split(";")[0], flags=re.I)
    return [clean(name) for name in text.split(",") if clean(name)]


def _names(text: str) -> list[Author]:
    """"Sam Gershman and Anne Collins", "Hyo Gweon, Dan Yamins, Jack Gallant", "Jorge Mejias & Francisco Pascoa"."""
    return [Author(clean(name)) for name in re.split(r",\s*|\s+(?:and|&)\s+", text) if clean(name)]


def contributed_session_links(raw: bytes, base_url: str) -> list[str]:
    """Session pages in the order the listing shows them, which is schedule order."""
    links = [urljoin(base_url, a["href"]) for a in _soup(raw).find_all("a", href=True) if CONTRIBUTED_SESSION.search(a["href"])]
    return list(dict.fromkeys(links))


def parse_contributed_session(raw: bytes, year: int, url: str, stamp: str = "") -> list[Talk]:
    """2024-2026 session pages: h1 session name, an optional session recording, then each talk as an
    h2 title followed by its author paragraph and (2025-26) "Presenter: Name"."""
    soup = _soup(raw)
    heading = soup.find("h1")
    if not heading:
        return []
    session, container = _text(heading), heading.find_parent("div") or soup
    recording: tuple[str | None, str | None] = (None, None)
    entries: list[dict] = []
    for node in heading.find_all_next(["h2", "p"]):
        if container not in node.parents:
            break
        if node.name == "h2":
            entries.append({"title": _text(node), "authors": [], "presenter": None})
        elif not entries:
            link = next((a for a in node.find_all("a", href=True) if re.search(r"recording", _text(a), re.I)), None)
            if link:
                recording = _recording(link["href"])
        elif _text(node).startswith("Presenter:"):
            entries[-1]["presenter"] = clean(_text(node).split(":", 1)[1])
        elif not entries[-1]["authors"] and node.find("sup"):
            entries[-1]["authors"] = _authors_line(node)
    talks = []
    for entry in entries:
        speaker = entry["presenter"] or (entry["authors"][0] if entry["authors"] else None)
        if not entry["title"] or not speaker:
            continue
        talk = _talk(year, "contributed", entry["title"], [Author(speaker)], url, stamp, session=session, page_url=url)
        if recording[0]:
            talk.recording_url, talk.recording_host, talk.recording_source, talk.recording_scope = recording[0], recording[1], "ccn_site", "session"
        talks.append(talk)
    return talks


def legacy_session_links(raw: bytes, base_url: str) -> list[str]:
    text = raw.decode("utf-8", errors="replace")
    links = {urljoin(base_url, match.group(0).replace("&amp;", "&")) for match in LEGACY_SESSION.finditer(text)}
    # Session ids follow the schedule (CT-1 is 1003, CT-2 is 1004, ...); the page names around them are hashes.
    return sorted(links, key=lambda link: int(re.search(r"SessionID=(\d+)", link).group(1)))


def parse_legacy_session(raw: bytes, year: int, url: str, stamp: str = "") -> list[Talk]:
    """2022-2023 session pages: "CT-1: Contributed Talks 1", then one card per talk linking its paper page."""
    soup = _soup(raw)
    header = soup.select_one(".session-detail .card-header")
    session = re.sub(r"^[A-Z]+-\d+:\s*", "", _text(header)) if header else None
    talks = []
    for card in soup.select(".session-paper-info"):
        link = card.find("a", href=True)
        title = re.sub(r"^[A-Z]+-\d+\.\d+:\s*", "", _text(card.select_one(".paper-title")))
        authors = split_legacy_authors(_text(card.select_one(".author-text")))
        number = LEGACY_PAPER.search(link["href"]) if link else None
        if not title or not authors:
            continue
        talks.append(_talk(year, "contributed", title, [authors[0]], url, stamp, session=session, page_url=url,
                           paper_ref=f"{year}:{number.group(1)}" if number else None))
    return talks


def legacy_session_videos(raw: bytes, base_url: str) -> dict[str, str]:
    """Programme rows with a "View Video" page: {session label ("CT-1: Contributed Talks 1"): video page url}."""
    soup, videos = _soup(raw), {}
    for link in soup.find_all("a", href=LEGACY_VIDEO):
        label = link.find_next("strong")
        if label:
            videos[_text(label)] = urljoin(base_url, link["href"])
    return videos


def video_page_recording(raw: bytes) -> tuple[str | None, str | None]:
    """The YouTube video a programme "View Video" page embeds (with its start time)."""
    frame = _soup(raw).find("iframe", src=YOUTUBE_ID)
    return _recording(frame["src"]) if frame else (None, None)


def _kind_from_title(title: str) -> str:
    if re.search(r"\bkeynote\b", title, re.I):
        return "keynote"
    if re.search(r"\btutorial\b|\bT-[A-Z]\b", title, re.I):
        return "tutorial"
    if re.search(r"\b(?:GS|CT|contributed)-?\s?\d|\bcontributed\b", title, re.I):
        return "contributed"
    if re.search(r"\b(?:opening|closing|remarks|award|welcome)\b", title, re.I):
        return "other"
    return "talk"


def _looks_like_name(text: str) -> bool:
    """'Tim Behrens' but not 'What makes representations' (a title that happens to contain quotes)."""
    tokens = text.split()
    return 2 <= len(tokens) <= 5 and all(token[0].isupper() or token.lower() in PARTICLES for token in tokens)


def parse_videos_page(raw: bytes, year: int, url: str, stamp: str = "") -> list[Talk]:
    """2018, 2019 and 2021 'Videos' pages: one embedded YouTube player per talk."""
    talks = []
    for item in _soup(raw).select("li.media"):
        frame = item.find("iframe")
        match = YOUTUBE_ID.search(frame.get("src", "")) if frame else None
        heading = _text(item.select_one(".media-heading"))
        if not match or not heading:
            continue
        kind = _kind_from_title(heading)
        title = re.sub(rf"^CCN\s*{year}\s*:?\s*", "", heading)
        keynote = re.match(r"^Keynote\s*:\s*(.+)$", title, re.I)
        tutorial = re.match(r"^T-\w+\s*[:-]\s*(.*?)(?:\s+-\s+(.+))?$", title)
        # Special events: "SE-CC: Challenges and Controversies - Hyo Gweon, Dan Yamins" (2018), "Challenges and Controversies: The Free Energy Principle" (2019).
        special = re.match(r"^SE-\w+\s*:\s*(.+?)(?:\s+-\s+(.+))?$", title) or re.match(r"^(Challenges and Controversies)\b", title)
        quoted = re.match(r'^([A-Z][^"“:]+?)\s+["“](.+?)["”]?$', title)  # 2019: Speaker "Talk title"
        fmt = None
        if keynote:
            speakers, title = [Author(clean(keynote.group(1)))], None
        elif tutorial:
            kind = "tutorial"
            speakers = _names(tutorial.group(2)) if tutorial.group(2) else []
            title = f"Tutorial: {clean(tutorial.group(1))}"
        elif special:
            kind, fmt = "event", clean(special.group(1))
            speakers = _names(special.group(2)) if special.re.groups > 1 and special.group(2) else []
            title = fmt if special.re.groups > 1 else title
        elif quoted and kind == "talk" and _looks_like_name(quoted.group(1)):
            kind, speakers, title = "keynote", [Author(clean(quoted.group(1)))], clean(quoted.group(2))
        else:
            title = re.sub(r"^(?:GS|CT)-?\d+(?:\.\d+)?\s*:\s*", "", title)
            byline = item.select_one(".media-body p")
            speakers = split_legacy_authors(_text(byline)) if byline else []
        talks.append(_talk(year, kind, title, speakers, url, stamp, recording_url=_youtube(match.group(1)),
                           recording_host="youtube", recording_source="ccn_site", **({"format": fmt} if fmt else {})))
    return talks


def parse_speaker_list(raw: bytes, year: int, url: str, stamp: str = "") -> list[Talk]:
    """2018/2019 'Confirmed speakers': section headings, then name (h3) + affiliation (h4).

    Only the keynote section becomes talks. "Tutorial and Special Event Speakers" mixes tutorial speakers with the
    panel of a special event and does not say who did which, so those names only lend their affiliations
    (speaker_affiliations) to the recorded tutorials and events on the videos page."""
    talks, section = [], None
    headings = _soup(raw).find_all(["h2", "h3", "h4"])
    for index, heading in enumerate(headings):
        text = _text(heading)
        following = headings[index + 1] if index + 1 < len(headings) else None
        is_name = heading.name == "h3" and following is not None and following.name == "h4"
        if not is_name:
            if re.search(r"keynote", text, re.I):
                section = "keynote"
            elif re.search(r"tutorial|special event", text, re.I):
                section = None
            elif heading.name in {"h2", "h3"} and section and not re.search(r"\d{4}", text):
                section = None if re.search(r"breakout|organi[sz]er|committee|panel", text, re.I) else section
            continue
        if section:
            talks.append(_talk(year, section, None, [Author(text, affiliation=_text(following) or None)], url, stamp, page_url=url))
    return talks


def speaker_affiliations(raw: bytes) -> dict[str, str]:
    """Every name (h3) and affiliation (h4) on a 'Confirmed speakers' page, by folded name."""
    headings = _soup(raw).find_all(["h3", "h4"])
    return {fold(_text(name)).strip(): _text(place) for name, place in zip(headings, headings[1:])
            if name.name == "h3" and place.name == "h4" and _text(place)}


def _people(line: str) -> list[Author]:
    """"Josh Tenenbaum, Massachusetts Institute of Technology" or "Matthew Ricci & Junkyung Kim, Brown University"."""
    line = re.sub(r"^Moderator:\s*", "", line).strip()
    names, _, affiliation = line.partition(",")
    return [Author(clean(name), affiliation=clean(affiliation) or None) for name in re.split(r"\s+&\s+", names) if clean(name)]


def parse_2017_videos(raw: bytes, url: str, stamp: str = "") -> list[Talk]:
    """2017 'CCN 2017 Videos' page: the whole programme in order. Section lines ("Keynote 3", "Tutorial talks",
    "Contributed Talks: Sensation & Perception", "Closing Keynote Debate: ..."), an optional italic part
    ("Cognitive Science:", "Panel Discussion:"), a video link, then "Title<br>Name, Affiliation" (a panel lists
    only people). Talks without a video (Nicole Rust, Yael Niv, Birte Forstmann) are kept without a recording."""
    soup = _soup(raw)
    start = next((node for node in soup.find_all("p") if re.match(r"Wednesday, September 6", _text(node))), None)
    section = part = video = None
    talks: list[Talk] = []
    for node in start.find_all_next("p") if start else []:
        if re.match(r"(Mon|Tues|Wednes|Thurs|Fri)day,", _text(node)) or "Dreambox" in _text(node):
            continue
        heading = node if "style3" in (node.get("class") or []) else node.find("strong") or node.find("span", class_="style3")
        if heading and not node.find("a", href=YOUTUBE_ID) and _text(heading) == _text(node):
            section, part = _text(heading).rstrip(": "), None
            continue
        emphasis = node.find("em")
        if emphasis:
            part = _text(emphasis).rstrip(": ")
            emphasis.extract()
        link = node.find("a", href=YOUTUBE_ID)
        if link:
            video = _recording(link["href"])[0]
            link.extract()
        lines = [clean(line) for line in node.get_text("\n").split("\n") if clean(line)]
        if not lines or not section or re.match(r"^(Welcome|Closing)$", section):
            continue
        panel = part == "Panel Discussion"
        title, people = (None, lines) if panel or len(lines) == 1 else (lines[0], lines[1:])
        speakers = [author for line in people for author in _people(line)]
        extra: dict = {"page_url": url}
        if video:
            extra.update(recording_url=video, recording_host="youtube", recording_source="ccn_site", recording_scope="talk")
        if section.startswith("Contributed Talks"):
            talk = _talk(2017, "contributed", title, speakers, url, stamp, session=section.split(":", 1)[-1].strip(), **extra)
        elif section.startswith("Closing Keynote Debate"):
            question = section.split(":", 1)[-1].strip()
            talk = _talk(2017, "event", title or f"Panel discussion: {question}", speakers, url, stamp, format="Closing Keynote Debate",
                         session=part if not panel else None, **extra)
        elif section.startswith("Kavli Opening Keynote Session"):
            theme = section.split(":", 1)[-1].strip()
            talk = (_talk(2017, "event", f"Panel discussion: {theme}", speakers, url, stamp, format="Panel Discussion", **extra) if panel
                    else _talk(2017, "keynote", title, speakers, url, stamp, session=f"Kavli Opening Keynote Session: {part}" if part else None, **extra))
        elif section.startswith("Keynote"):
            talk = _talk(2017, "keynote", title, speakers, url, stamp, **extra)
        elif section.lower().startswith("tutorial"):
            talk = _talk(2017, "tutorial", title, speakers, url, stamp, session=f"Tutorial: {part}" if part else None, **extra)
        else:
            continue
        talks.append(talk)
        video = None
    return talks


# 2021 programme badges, and the formats they stand for (the programme's own key: "K&T consist of a keynote
# lecture, followed by an interactive tutorial"). GACs are listed on the GACs page.
PROGRAMME_2021 = {"K&T": ("tutorial", "Keynote & Tutorial"), "ALG": ("event", "Algonauts")}


def parse_2021_programme(raw: bytes, url: str, stamp: str = "") -> list[Talk]:
    """2021 technical programme: per event a format badge, a Watch link, the title and its speakers."""
    talks = []
    for cell in _soup(raw).select(".eventcell"):
        badge, title = cell.find("div", class_="badge"), cell.find("strong")
        kind, fmt = PROGRAMME_2021.get(_text(badge), (None, None))
        if not kind or not title:
            continue
        watch = next((a["href"] for a in cell.find_all("a", href=True) if YOUTUBE_ID.search(a["href"])), None)
        names = cell.select_one(".event-speakers .name")
        page = title.find_parent("a", href=True)
        talk = _talk(2021, kind, _text(title), _names(_text(names)) if names else [], url, stamp, format=fmt,
                     page_url=urljoin(url, page["href"]) if page else url)
        # Ids as when these came from the videos page as plain "talk"s, so saved talks keep working.
        talk.id = _talk(2021, "talk", talk.title, [], url, stamp).id
        if watch:
            talk.recording_url, talk.recording_host, talk.recording_source, talk.recording_scope = _recording(watch)[0], "youtube", "ccn_site", "talk"
        talks.append(talk)
    return talks


def parse_2023_programme(raw: bytes, url: str) -> list[dict]:
    """2023 programme rows: {badge ("Keynote", "Tutorial" or ""), title, page (url or None), recording (url or None)}."""
    rows = []
    for cell in _soup(raw).select(".eventrow .eventcell"):
        title = cell.find("strong")
        if not title:
            continue
        badge = cell.find("div", class_="badge")
        link = title.find_parent("a", href=True)
        watch = next((a["href"] for a in cell.find_all("a", href=True) if YOUTUBE_ID.search(a["href"])), None)
        rows.append({"badge": _text(badge), "title": _text(title), "page": urljoin(url, link["href"]) if link else None, "recording": watch})
    return rows


# Schedule categories (2024-2026) kept here; keynotes, GACs and contributed talks come from their own pages, and
# socials (2026's "Panel" is the Back2NY social) are not talks.
SCHEDULE_FORMATS = {"K&T Keynote": "tutorial", "K&T Tutorial": "tutorial", "Community Event": "event"}


def parse_schedule(raw: bytes, year: int, url: str, stamp: str = "") -> list[Talk]:
    """2024-2026 'Schedule of Events' table: one row per event with its title (and 'View Recording'), CCN's own
    category for it, and the room."""
    talks = []
    for row in _soup(raw).find_all("tr"):
        cells = row.find_all("td")
        if len(cells) < 3 or _text(cells[2]) not in SCHEDULE_FORMATS:
            continue
        fmt, line = _text(cells[2]), cells[1].find("p", class_="schedule_event")
        links = line.find_all("a", href=True) if line else []
        recording = next((a["href"] for a in links if "recording" in _text(a).lower()), None)
        page = next((a["href"] for a in links if "recording" not in _text(a).lower()), None)
        title = re.sub(r"\s*View Recording\s*$", "", _text(line)) if line else ""
        if not title:
            continue
        talk = _talk(year, SCHEDULE_FORMATS[fmt], title, [], url, stamp, format=fmt, page_url=urljoin(url, page) if page else url)
        if recording:
            talk.recording_url, talk.recording_host = _recording(recording)
            talk.recording_url = talk.recording_url or recording
            talk.recording_source, talk.recording_scope = "ccn_site", "talk"
        talks.append(talk)
    return talks


def listing_entries(raw: bytes, base_url: str) -> dict[str, tuple[str | None, list[Author]]]:
    """'Keynotes & Tutorials' and 'Community Events' pages: each h3 title linking to the event's own page, then a line
    'Organizers: A, B & C'. {title key: (event page, organizers)}."""
    found = {}
    for heading in _soup(raw).find_all("h3"):
        link = heading.find("a", href=True)
        organizers = []
        for node in heading.find_all_next(string=re.compile(r"Organizers:")):
            if node.find_previous("h3") is heading:
                organizers = _names(clean(str(node).split("Organizers:", 1)[1]))
            break
        found[_title_key(_text(heading))] = (urljoin(base_url, link["href"]) if link else None, organizers)
    return found


def event_page_recording(raw: bytes) -> tuple[str | None, str | None]:
    """The recording a 2025-2026 event page shows ("Play YouTube Recording", "View Recording") as (url, host)."""
    for link in _soup(raw).find_all("a", href=True):
        if "recording" in _text(link).lower() and _recording(link["href"])[0]:
            return _recording(link["href"])
    return None, None


def _title_key(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", fold(title)).strip()[:40]


def parse_2022_keynotes(raw: bytes, url: str, stamp: str = "") -> list[Talk]:
    """2022: keynote sessions (h3) followed by speaker cards (name link + italic affiliation)."""
    talks = []
    soup = _soup(raw)
    for heading in soup.select(".col > h3, .col > h4"):
        title = _text(heading)
        if not title or re.search(r"\d{4}|^Keynotes? & Tutorials$", title):
            continue
        speakers, kind = [], "keynote"  # the "Keynotes & Fireside Chat" sessions
        for sibling in heading.find_next_siblings():
            if sibling.name in {"h3", "h4"}:
                break
            for card in sibling.select(".card-body") if sibling.name == "div" else []:
                name = card.select_one("p a") or card.select_one("p")
                affiliation = card.select_one("p em")
                if _text(name):
                    speakers.append(Author(_text(name), affiliation=_text(affiliation) or None))
            if "tutorial" in _text(sibling).casefold():
                kind = "tutorial"
        if speakers:
            link = heading.find("a")
            talks.append(_talk(2022, kind, title, speakers, url, stamp, format="Keynote & Fireside Chat" if kind == "keynote" else None,
                               page_url=urljoin(url, link["href"]) if link and link.get("href") else url))
    # "Keynotes & Tutorials": each column has a bold italic title, then name (p.mb-0) + affiliation paragraphs.
    section = next((h for h in soup.find_all("h3") if re.search(r"Keynotes? & Tutorials", _text(h))), None)
    for column in section.parent.select(".row > div") if section else []:
        heading = column.select_one("p.fst-italic.fw-bold")
        speakers = [Author(_text(name), affiliation=_text(name.find_next_sibling("p")) or None) for name in column.select("p.mb-0") if _text(name)]
        if heading and speakers:
            link = heading.find("a")
            # The programme calls these "Tutorial Keynote" (TK-1, TK-2); their tutorials follow as "Tutorial" (T-1, T-2).
            talks.append(_talk(2022, "keynote", _text(heading), speakers, url, stamp, format="Tutorial Keynote",
                               page_url=urljoin(url, link["href"]) if link and link.get("href") else url))
    return talks


def parse_2023_keynotes(speakers_raw: bytes, talks_raw: bytes, speakers_url: str, talks_url: str, stamp: str = "") -> list[Talk]:
    """2023: keynote titles on keynote_talks.html (card with speaker photo + h4); affiliations from the speaker cards."""
    affiliations = {}
    for card in _soup(speakers_raw).select(".card-body"):
        name = _text(card.select_one("strong"))
        lines = [clean(line) for line in card.select_one("p").get_text("\n").split("\n") if clean(line)] if card.select_one("p") else []
        if name:
            affiliations[fold(name).strip()] = lines[-1] if len(lines) > 1 else None
    talks = []
    for card in _soup(talks_raw).select(".card-body"):
        image, heading = card.find("img"), card.find(["h3", "h4"])
        if not image or not heading or not image.get("alt"):
            continue
        name = clean(image["alt"])
        talks.append(_talk(2023, "keynote", _text(heading), [Author(name, affiliation=affiliations.get(fold(name).strip()))],
                           talks_url, stamp, page_url=talks_url))
    return talks


def parse_keynote_page(raw: bytes, year: int, url: str, stamp: str = "") -> Talk | None:
    """2024-2026 WordPress keynote pages: h1 'Keynote Lecture: Name', h2 talk title."""
    soup = _soup(raw)
    heading = _text(soup.find("h1"))
    match = re.match(r"^Keynote(?: Lecture)?\s*:\s*(.+)$", heading, re.I)
    if not match:
        return None
    title = _text(soup.find("h2")) or None
    talk = _talk(year, "keynote", title, [Author(clean(match.group(1)))], url, stamp, page_url=url)
    # Later pages carry the recording themselves (2026: a YouTube link under the abstract).
    content = soup.find("h1").find_parent("div") or soup
    for link in content.find_all("a", href=True):
        recording, host = _recording(link["href"])
        if recording:
            talk.recording_url, talk.recording_host, talk.recording_source, talk.recording_scope = recording, host, "ccn_site", "talk"
            break
    return talk


def keynote_page_links(raw: bytes, base_url: str) -> list[str]:
    links = {urljoin(base_url, a["href"]).split("#")[0] for a in _soup(raw).find_all("a", href=True)}
    return sorted(link for link in links if urlparse(link).netloc.endswith("ccneuro.org") and KEYNOTE_PAGE.search(urlparse(link).path))


def lecture_list(raw: bytes, base_url: str) -> dict[str, tuple[str, str | None, str | None]]:
    """Keynote-lectures list: {keynote page path: (heading text, recording url, host)}."""
    result = {}
    for heading in _soup(raw).select(".fl-rich-text h3"):
        link = heading.find("a", href=True)
        if not link:
            continue
        detail = heading.find_next_sibling()
        recording = next((a for a in detail.find_all("a", href=True) if re.search("recording", _text(a), re.I)), None) if detail else None
        href = recording["href"] if recording else None
        host = None if not href else "youtube" if "youtu" in href else "panopto" if "panopto" in href else urlparse(href).netloc
        result[urlparse(urljoin(base_url, link["href"])).path.rstrip("/")] = (_text(heading), href, host)
    return result


def playlist_link(raw: bytes) -> str | None:
    match = PLAYLIST.search(raw.decode("utf-8", errors="replace"))
    return match.group(0) if match else None


UMLAUTS = str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "Ä": "Ae", "Ö": "Oe", "Ü": "Ue", "ß": "ss"})


def same_person(left: str, right: str) -> bool:
    """Same speaker across a meeting's own pages: nicknames, initials and umlaut spellings ("Schölkopf"/"Schoelkopf")."""
    for a, b in ((left, right), (left.translate(UMLAUTS), right.translate(UMLAUTS))):
        forms = parse_name(a), parse_name(b)
        if forms[0] and forms[1] and (forms[0].key == forms[1].key or compatible(*forms)):
            return True
    return False


def _merge(talks: list[Talk]) -> list[Talk]:
    """Speaker-list entries and video entries for the same keynote become one talk."""
    merged: list[Talk] = []
    for talk in talks:
        # Contributed talks are one entry each already; a presenter with two talks keeps both.
        match = next((item for item in merged if item.year == talk.year and item.kind == talk.kind and item.format == talk.format and talk.speakers and talk.kind != "contributed"
                      and len(item.speakers) == len(talk.speakers)
                      and all(any(same_person(a.name, b.name) for b in item.speakers) for a in talk.speakers)), None)
        if not match:
            merged.append(talk)
            continue
        match.title = match.title or talk.title
        match.recording_url = match.recording_url or talk.recording_url
        match.recording_host = match.recording_host or talk.recording_host
        match.recording_source = match.recording_source or talk.recording_source
        match.page_url = match.page_url or talk.page_url
        for mine, theirs in zip(match.speakers, talk.speakers):
            mine.affiliation = mine.affiliation or theirs.affiliation
    return merged


@dataclass(frozen=True)
class YearSources:
    year: int
    collect: Callable[[CachedHttpClient], list[Talk]]


def _get(client: CachedHttpClient, url: str):
    return client.get(url)


def _videos(year: int, url: str):
    def collect(client):
        result = _get(client, url)
        return parse_videos_page(result.content, year, url, result.retrieved_at)
    return collect


def _speakers_and_videos(year: int, speakers_url: str, videos_url: str):
    def collect(client):
        speakers, videos = _get(client, speakers_url), _get(client, videos_url)
        recorded = parse_videos_page(videos.content, year, videos_url, videos.retrieved_at)
        places = speaker_affiliations(speakers.content)
        for talk in recorded:
            for author in talk.speakers:
                author.affiliation = author.affiliation or places.get(fold(author.name).strip())
        return parse_speaker_list(speakers.content, year, speakers_url, speakers.retrieved_at) + recorded
    return collect


def _same_title(left: str, right: str) -> bool:
    """The same event named on two pages ("The Algonauts 2025 Project Challenge" / "The Algonauts Project 2025 Challenge")."""
    a, b = (set(re.findall(r"[a-z0-9]+", fold(title))) for title in (left, right))
    return bool(a and b) and len(a & b) >= .8 * min(len(a), len(b))


def _schedule_events(client, year: int, home_url: str, listings: tuple[str, ...]) -> list[Talk]:
    """K&Ts and community events from the schedule, with their own pages and organizers from the K&T and community event
    pages. Where that page holds the recording, the recording link is the page: CCN shows the video with the session's
    details, so the hub sends people there rather than straight to YouTube or Panopto."""
    schedule_url = urljoin(home_url, "schedule-of-events/")
    schedule = _get(client, schedule_url)
    events = parse_schedule(schedule.content, year, schedule_url, schedule.retrieved_at)
    entries: dict[str, tuple[str | None, list[Author]]] = {}
    for path in listings:
        listing_url = urljoin(home_url, path)
        entries.update(listing_entries(_get(client, listing_url).content, listing_url))
    listing_pages = {urljoin(home_url, path).rstrip("/") for path in listings}
    host = urlparse(home_url).netloc
    for event in events:
        key = _title_key(event.title or "")
        page, found = entries.get(key) or next((entry for title, entry in entries.items() if _same_title(event.title or "", title)), (None, []))
        event.speakers = [Author(author.name) for author in found]
        # The schedule links 2026's "K&T Keynotes" to the K&T listing itself; the listing links its own page.
        if page and (not event.page_url or event.page_url.rstrip("/") in listing_pages):
            event.page_url = page
        if event.page_url and urlparse(event.page_url).netloc == host and event.page_url.rstrip("/") not in listing_pages:
            video, _ = event_page_recording(_get(client, event.page_url).content)
            if video:
                # 2025 K&T pages show the keynote's and the tutorial's recordings; the schedule row names this one's.
                event.video_url = event.recording_url or video
                event.recording_url, event.recording_host, event.recording_source, event.recording_scope = event.page_url, "ccn", "ccn_site", "talk"
    return events


def _wordpress(year: int, home_url: str, lectures_url: str | None, listings: tuple[str, ...] = ()):
    def collect(client):
        home = _get(client, home_url)
        lectures = _get(client, lectures_url) if lectures_url else None
        pages = sorted(set(keynote_page_links(home.content, home_url) + (keynote_page_links(lectures.content, lectures_url) if lectures else [])))
        listed = lecture_list(lectures.content, lectures_url) if lectures else {}
        playlist = playlist_link(home.content) or (playlist_link(lectures.content) if lectures else None)
        talks = []
        for page_url in pages:
            page = _get(client, page_url)
            talk = parse_keynote_page(page.content, year, page_url, page.retrieved_at)
            if not talk:
                continue
            heading, recording, host = listed.get(urlparse(page_url).path.rstrip("/"), (None, None, None))
            if not talk.title and heading:
                # List headings are "Speaker - Title" (2025) or just the title (2026).
                speaker = talk.speakers[0].name if talk.speakers else ""
                title = heading.split(" - ", 1)[1] if " - " in heading and fold(heading.split(" - ", 1)[0]).strip() == fold(speaker).strip() else heading
                talk.title = None if fold(title).strip() == fold(speaker).strip() else clean(title)
            if recording:
                talk.recording_url, talk.recording_host, talk.recording_source = recording, host, "ccn_site"
            talk.playlist_url = playlist or playlist_link(page.content)
            talks.append(talk)
        events = _schedule_events(client, year, home_url, listings)
        for event in events:
            event.playlist_url = None if event.recording_url else playlist
        return talks + events + _wordpress_contributed(client, year, home_url, playlist)
    return collect


def _wordpress_contributed(client, year: int, home_url: str, playlist: str | None) -> list[Talk]:
    listing_url = urljoin(home_url, "contributed-talks/")
    talks = []
    for session_url in contributed_session_links(_get(client, listing_url).content, listing_url):
        page = _get(client, session_url)
        for talk in parse_contributed_session(page.content, year, session_url, page.retrieved_at):
            talk.playlist_url = None if talk.recording_url else playlist
            talks.append(talk)
    return talks


def _legacy_programme(year: int, home_url: str):
    """2022-2023: contributed talks from the programme's session pages, and each programme session's
    "View Video" recording (2022) attached to the keynotes, tutorials and contributed talks it shows."""
    def collect(client, talks: list[Talk]) -> list[Talk]:
        programme_url = urljoin(home_url, "program.html")
        programme = _get(client, programme_url)
        contributed = []
        for session_url in legacy_session_links(programme.content, programme_url):
            page = _get(client, session_url)
            contributed += parse_legacy_session(page.content, year, session_url, page.retrieved_at)
        videos = {label: video_page_recording(_get(client, url).content) for label, url in legacy_session_videos(programme.content, programme_url).items()}
        for label, (recording, host) in videos.items():
            if not recording:
                continue
            # "KF-1 Continued Discussion" rows have no title of their own; only "CODE-n: Title" rows match.
            parts = re.match(r"^(CT|KF|TK|T)-\d+:\s*(.+)$", label)
            if not parts:
                continue
            code, name = parts.group(1), clean(parts.group(2)).strip('"“” ')
            if code == "CT":
                matches = [talk for talk in contributed if talk.session and fold(talk.session) == fold(name)]
                scope = "session"
            elif code == "T":
                # "T-1: Varieties of human-like AI": the tutorial after its tutorial keynote, led by the same people.
                keynote = next((talk for talk in talks if talk.format == "Tutorial Keynote" and talk.title and fold(talk.title).startswith(fold(name)[:30])), None)
                tutorial = _talk(year, "tutorial", name, [Author(a.name, affiliation=a.affiliation) for a in keynote.speakers] if keynote else [],
                                 programme_url, programme.retrieved_at, page_url=keynote.page_url if keynote else programme_url)
                talks.append(tutorial)
                matches, scope = [tutorial], "talk"
            else:
                # "TK-1: \"Varieties of human-like AI\" - Ida Momennejad": the keynote with that title.
                topic = fold(re.split(r'["”]?\s+-\s+', name)[0])
                matches = [talk for talk in talks if talk.kind in ("keynote", "tutorial") and talk.title and fold(talk.title).startswith(topic[:40])]
                scope = "talk"
            for talk in matches:
                talk.recording_url, talk.recording_host, talk.recording_source, talk.recording_scope = recording, host, "ccn_site", scope
        return talks + contributed
    return collect


def _with_playlist(collect, *playlist_pages: str):
    def wrapped(client):
        talks = collect(client)
        playlist = next((link for link in (playlist_link(_get(client, url).content) for url in playlist_pages) if link), None)
        for talk in talks:
            talk.playlist_url = talk.playlist_url or playlist
        return talks
    return wrapped


def _2021(client):
    url = "https://2021.ccneuro.org/technical_program.html"
    result = _get(client, url)
    return parse_2021_programme(result.content, url, result.retrieved_at)


def _2017(client):
    url = "https://2017.ccneuro.org/index.html%40p%3d602.html"  # "CCN 2017 Videos", linked from the 2017 menu
    result = _get(client, url)
    return parse_2017_videos(result.content, url, result.retrieved_at)


def _2022(client):
    url = "https://2022.ccneuro.org/keynote_speakers.html"
    result = _get(client, url)
    return _legacy_programme(2022, "https://2022.ccneuro.org/")(client, parse_2022_keynotes(result.content, url, result.retrieved_at))


def _2023(client):
    speakers_url, talks_url = "https://2023.ccneuro.org/confirmed_speakers.html", "https://2023.ccneuro.org/keynote_talks.html"
    speakers, talks = _get(client, speakers_url), _get(client, talks_url)
    keynotes = parse_2023_keynotes(speakers.content, talks.content, speakers_url, talks_url, talks.retrieved_at)
    # The programme's "Watch Recording" links: keynote rows name the speaker; K&T rows (kt1-3.html) and Algonauts their session.
    programme_url = "https://2023.ccneuro.org/program.html"
    programme = _get(client, programme_url)
    extra = []
    for row in parse_2023_programme(programme.content, programme_url):
        recording = dict(recording_url=_recording(row["recording"])[0], recording_host="youtube", recording_source="ccn_site", recording_scope="talk") if row["recording"] else {}
        if row["badge"] == "Keynote" and re.search(r"/kt\d+\.html", row["page"] or ""):
            extra.append(_talk(2023, "tutorial", row["title"], [], programme_url, programme.retrieved_at, format="Keynote & Tutorial", page_url=row["page"], **recording))
        elif row["badge"] == "Keynote":
            for keynote in keynotes:
                if recording and keynote.speakers and same_person(keynote.speakers[0].name, row["title"]):
                    for field, value in recording.items():
                        setattr(keynote, field, value)
        elif row["title"] == "Algonauts":
            extra.append(_talk(2023, "event", "Algonauts", [], programme_url, programme.retrieved_at, format="Algonauts", page_url=row["page"], **recording))
    return _legacy_programme(2023, "https://2023.ccneuro.org/")(client, keynotes + extra)


TALK_SOURCES = {
    2017: _2017,
    2018: _speakers_and_videos(2018, "https://2018.ccneuro.org/confirmed_speakers.html", "https://2018.ccneuro.org/videos.html"),
    2019: _speakers_and_videos(2019, "https://2019.ccneuro.org/confirmed_speakers.html", "https://2019.ccneuro.org/videos.html"),
    2021: _2021,
    2022: _with_playlist(_2022, "https://2022.ccneuro.org/"),
    2023: _with_playlist(_2023, "https://2023.ccneuro.org/"),
    2024: _wordpress(2024, "https://2024.ccneuro.org/", None),  # no keynote list page; keynotes are linked from the home page
    2025: _wordpress(2025, "https://2025.ccneuro.org/", "https://2025.ccneuro.org/keynote-lectures/", ("keynote-tutorial/", "community-events/")),
    2026: _wordpress(2026, "https://2026.ccneuro.org/", "https://2026.ccneuro.org/keynote-lectures/", ("keynotes-tutorials/", "community-events/")),
}


def match_playlist_videos(talks: list[Talk], videos: list[tuple[str, str]]) -> int:
    """Attach playlist videos ([(video id, title)]) to talks by speaker surname; only unambiguous matches."""
    matched = 0
    for talk in talks:
        if talk.recording_url or not talk.speakers:
            continue
        surnames = {fold(author.name).split()[-1] for author in talk.speakers if fold(author.name).split()}
        hits = [video_id for video_id, title in videos if surnames & set(re.findall(r"[\w-]+", fold(title)))]
        if len(hits) == 1:
            talk.recording_url, talk.recording_host, talk.recording_source = _youtube(hits[0]), "youtube", "youtube_api"
            matched += 1
    return matched


def youtube_playlist_videos(playlist_id: str, api_key: str) -> list[tuple[str, str]]:
    """Official YouTube Data API v3 playlistItems. Deliberately uncached so the key never reaches the disk cache."""
    import requests

    videos, token = [], ""
    while True:
        query = {"part": "snippet", "maxResults": "50", "playlistId": playlist_id, "key": api_key, **({"pageToken": token} if token else {})}
        response = requests.get("https://www.googleapis.com/youtube/v3/playlistItems", params=query, timeout=30)
        response.raise_for_status()
        payload = response.json()
        videos += [(item["snippet"]["resourceId"]["videoId"], item["snippet"]["title"]) for item in payload.get("items", [])]
        token = payload.get("nextPageToken", "")
        if not token:
            return videos


def scrape_talks(years: list[int], client: CachedHttpClient, *, youtube_api_key: str | None = None) -> tuple[list[Talk], list[str]]:
    talks: list[Talk] = []
    warnings: list[str] = []
    for year in tqdm(years, desc="CCN talks", unit="year"):
        try:
            talks += TALK_SOURCES[year](client)
        except Exception as exc:  # noqa: BLE001 - one broken year must not drop the others
            warnings.append(f"{year}: talks failed: {exc}")
    talks = [talk for talk in _merge(talks) if not NOT_A_TALK.search(talk.title or "")]
    if youtube_api_key:
        for playlist in sorted({talk.playlist_url for talk in talks if talk.playlist_url and not talk.recording_url}):
            playlist_id = PLAYLIST.search(playlist).group(1)
            try:
                matched = match_playlist_videos([talk for talk in talks if talk.playlist_url == playlist], youtube_playlist_videos(playlist_id, youtube_api_key))
                warnings.append(f"{playlist_id}: matched {matched} talks to playlist videos")
            except Exception as exc:  # noqa: BLE001
                warnings.append(f"{playlist_id}: YouTube API failed: {exc}")
    seen: set[str] = set()
    for talk in talks:
        talk.speakers = [author for author in talk.speakers if author.name]
        # A K&T's keynote and its tutorial share a title: the second gets an id of its own, from its format.
        if talk.id in seen:
            talk.id = stable_id("ccn_talk", f"{talk.id}:{fold(talk.format or talk.kind)}")
        seen.add(talk.id)
    # Each meeting: keynotes, then tutorials and K&Ts, then other events, then contributed talks; each in the order
    # the meeting's own pages list them (programme order).
    return sorted(talks, key=lambda talk: (-talk.year, KIND_ORDER.index(talk.kind) if talk.kind in KIND_ORDER else len(KIND_ORDER))), warnings
