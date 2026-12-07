from __future__ import annotations

import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from hashlib import sha256
from io import BytesIO
from typing import Iterable
from urllib.parse import parse_qs, urljoin, urlparse

from bs4 import BeautifulSoup, Tag
from tqdm import tqdm

from ..http import CachedHttpClient, FetchResult
from ..models import Author, Paper, Source
from ..normalize import clean, normalize_doi, stable_id

PARSER_VERSION = "ccn-direct/v2"


@dataclass(frozen=True)
class ArchiveSpec:
    year: int
    kind: str
    listing_url: str
    link_pattern: str = ""


ARCHIVES = {
    2017: ArchiveSpec(2017, "pdf_table", "https://2017.ccneuro.org/index.html@p=618.html"),
    2018: ArchiveSpec(2018, "legacy", "https://2018.ccneuro.org/Papers/AcceptedPapers.html", r"ViewPaper"),
    2019: ArchiveSpec(2019, "legacy", "https://2019.ccneuro.org/Papers/AcceptedPapers.html", r"ViewPaper"),
    2022: ArchiveSpec(2022, "legacy", "https://2022.ccneuro.org/accepted_papers.html", r"view_paper"),
    2023: ArchiveSpec(2023, "legacy", "https://2023.ccneuro.org/accepted_papers.html", r"view_paper"),
    2024: ArchiveSpec(2024, "meetingtrakr", "https://2024.ccneuro.org/poster-sessions/?view=all"),
    2025: ArchiveSpec(2025, "meetingtrakr", "https://2025.ccneuro.org/poster-sessions/?view=all"),
    2026: ArchiveSpec(2026, "search", "https://2026.ccneuro.org/search-papers/"),
}

SEARCH_FORM = {
    "form": "search_form",
    "search_string": "",
    "search_papers": "Entire Paper",
    "submit": "Search",
}

# Institution words, prefix-matched so common misspellings ("Univeristy",
# "Universitat", "Colleges") are still recognized.
AFFILIATION_PATTERN = re.compile(
    r"(?<![^\W\d_])(?:univ|institu|colleg|school|departm|faculty|laborator|labs?(?![^\W\d_])|hospital|centre|center|clinic|"
    r"academ|foundation|research|sciences(?![^\W\d_])|technolog|polytechn|politecnico|hochschule|ecole|école|cnrs|inria|inserm|"
    r"donders|mila(?![^\W\d_])|max planck|deepmind|google|microsoft|meta(?![^\W\d_])|ibm(?![^\W\d_])|intel(?![^\W\d_])|nvidia|"
    r"amazon|apple(?![^\W\d_])|facebook|vicarious|inc(?![^\W\d_])|ltd|gmbh|corporation|company|group(?![^\W\d_])|program|"
    r"csic|riken|nih(?![^\W\d_])|nimh|national|ministry|council|consortium|initiative|unit(?![^\W\d_]))",
    re.I,
)
CAMPUS_ACRONYM = re.compile(r"^(?:UC|UT|UCL|UCLA|UCSD|UCSB|NYU|MIT|CMU|ETH|EPFL|KAIST|KTH|SISSA|NIH|NIMH|HHMI)\b")
COUNTRIES = {
    "argentina", "australia", "austria", "belgium", "brazil", "canada", "chile", "china", "colombia", "czech republic", "czechia",
    "denmark", "england", "estonia", "finland", "france", "germany", "greece", "hong kong", "hungary", "iceland", "india",
    "iran", "ireland", "israel", "italy", "japan", "korea", "south korea", "republic of korea", "luxembourg", "mexico",
    "netherlands", "the netherlands", "new zealand", "norway", "pakistan", "poland", "portugal", "qatar", "romania", "russia",
    "russian federation", "saudi arabia", "scotland", "singapore", "slovenia", "south africa", "spain", "sweden", "switzerland",
    "taiwan", "thailand", "turkey", "türkiye", "ukraine", "united arab emirates", "united kingdom", "uk", "united states",
    "united states of america", "usa", "us", "vietnam", "wales",
}
NUMBER_MARKS = r"[\d†‡*#]+"


def is_affiliation(token: str) -> bool:
    value = clean(token)
    return bool(AFFILIATION_PATTERN.search(value) or CAMPUS_ACRONYM.match(value) or "&" in value
                or (re.fullmatch(r"[A-Z]{2,6}", value) is not None) or value.casefold() in COUNTRIES)


def _plausible_name(name: str, allow_single: bool) -> bool:
    words = name.split()
    return (bool(re.search(r"[^\W\d_]", name)) and not re.search(r"\d", name) and len(name) <= 60
            and (len(words) >= 2 or allow_single) and len(words) <= 6 and not is_affiliation(name))


@dataclass
class DiscoveredRecord:
    year: int
    record_id: str
    title: str
    detail_url: str
    authors_raw: str = ""
    topic_area: str = ""
    track: str = "poster"
    poster_number: str = ""
    pdf_url: str = ""
    listing_annotations: dict[str, object] = field(default_factory=dict)


@dataclass
class ScrapeReport:
    papers: list[Paper]
    coverage: dict[str, dict[str, int]]
    warnings: list[str]


def _soup(raw: bytes) -> BeautifulSoup:
    return BeautifulSoup(raw.decode("utf-8", errors="replace"), "lxml")


def _paper_number(url: str) -> str:
    return (parse_qs(urlparse(url).query).get("PaperNum") or [""])[0]


def _poster_id(url: str) -> str:
    return (parse_qs(urlparse(url).query).get("id") or [""])[0]


def _field_table(container: Tag | BeautifulSoup) -> dict[str, tuple[str, Tag]]:
    fields: dict[str, tuple[str, Tag]] = {}
    for row in container.select("tr, .card-body .row"):
        cells = row.find_all(["th", "td"], recursive=False)
        if len(cells) >= 2:
            label = clean(cells[0].get_text(" ", strip=True)).rstrip(":").casefold()
            value = clean(" ".join(cell.get_text(" ", strip=True) for cell in cells[1:]))
        else:
            text = clean(row.get_text(" ", strip=True))
            match = re.match(r"([^:]{2,40}):\s*(.+)", text, re.S)
            if not match:
                continue
            label, value = match.group(1).casefold(), clean(match.group(2))
        if label and value and label not in fields:
            fields[label] = (value, row)
    return fields


def _strip_presentation_prefix(title: str) -> str:
    return re.sub(r"^(?:Paper\s+)?[A-Z]+-?\d+[A-Z]?(?:\.\s*\d+)?\s*:\s*", "", clean(title), flags=re.I)


def split_authors(raw: str) -> list[Author]:
    """Numbered-credit format (2024+): "Ada Lovelace 1,2 (email), Grace Hopper 2 ; 1 Univ A, 2 Univ B"."""
    names_part, _, affiliation_part = raw.partition(";")
    value = clean(re.sub(r"\([^)]*@[^)]*\)", "", names_part))
    # Protect per-author affiliation numbers ("1,2") from the comma split.
    value = re.sub(rf"\s+({NUMBER_MARKS}(?:\s*,\s*{NUMBER_MARKS})*)(?=\s*(?:,|$))",
                   lambda match: "{" + re.sub(r"\s*,\s*", "|", match.group(1)) + "}", value)
    comma_parts = [clean(part) for part in value.split(",")]
    if len(comma_parts) == 2 and len(comma_parts[0].split()) == 1 and 1 <= len(comma_parts[1].split()) <= 3 and "{" not in value:
        value = f"{comma_parts[1]} {comma_parts[0]}"
    pieces = re.split(r"(?:^|,)\s*(\d+)\s+", clean(affiliation_part))
    affiliations = {pieces[i]: clean(pieces[i + 1]).rstrip(",") for i in range(1, len(pieces) - 1, 2)}
    unnumbered = clean(pieces[0]) if pieces and clean(pieces[0]) else None
    allow_single_name = "," not in value and not re.search(r"\s+\band\b\s+", value, re.I)
    credits: list[Author] = []
    for part in re.split(r"\s*,\s*|\s+\band\b\s+", value):
        match = re.match(r"^(.*?)(?:\{([^}]*)\})?$", clean(part))
        name = clean(re.sub(rf"^{NUMBER_MARKS}|{NUMBER_MARKS}$", "", match.group(1) if match else part))
        if not name:
            continue
        if is_affiliation(name):
            break
        if not _plausible_name(name, allow_single_name):
            continue
        numbers = [item for item in (match.group(2) or "").split("|") if item in affiliations] if match else []
        affiliation = "; ".join(dict.fromkeys(affiliations[item] for item in numbers)) or (unnumbered if not affiliations else None)
        credits.append(Author(name=name, affiliation=affiliation or None))
    return credits


def split_legacy_authors(raw: str) -> list[Author]:
    """2018-2023 format: "Ada Lovelace, Grace Hopper, Univ A, Country; Alan Turing, Univ B, Country"."""
    credits: list[Author] = []
    for group in clean(raw).split(";"):
        tokens = [clean(token) for token in re.sub(r"\([^)]*@[^)]*\)", "", group).split(",") if clean(token)]
        had_country = bool(tokens) and tokens[-1].casefold() in COUNTRIES
        if had_country:
            tokens = tokens[:-1]
        cut = next((index for index, token in enumerate(tokens) if index > 0 and is_affiliation(token)), None)
        if cut is None and had_country and len(tokens) >= 2:
            cut = len(tokens) - 1  # an unrecognized institution precedes the country
        names = tokens[:cut] if cut is not None else tokens
        affiliation = ", ".join(tokens[cut:]) if cut is not None else None
        for token in names:
            for name in re.split(r"\s+\band\b\s+", token):
                name = clean(re.sub(rf"^{NUMBER_MARKS}|{NUMBER_MARKS}$", "", name))
                if _plausible_name(name, allow_single=len(tokens) == 1):
                    credits.append(Author(name=name, affiliation=affiliation))
    return credits


def parse_pdf_table_listing(raw: bytes, spec: ArchiveSpec) -> list[DiscoveredRecord]:
    records: list[DiscoveredRecord] = []
    for row in _soup(raw).select("table tr"):
        link = row.find("a", href=re.compile(r"abstract_(\d+)\.pdf", re.I))
        cells = row.find_all("td")
        if not link or len(cells) < 4:
            continue
        match = re.search(r"abstract_(\d+)\.pdf", link.get("href", ""), re.I)
        if not match:
            continue
        pdf_url = urljoin(spec.listing_url, link.get("href", ""))
        records.append(DiscoveredRecord(spec.year, match.group(1), clean(cells[2].get_text(" ", strip=True)), pdf_url,
                                        clean(cells[3].get_text(" ", strip=True)), pdf_url=pdf_url))
    return list({record.record_id: record for record in records}.values())


def parse_legacy_listing(raw: bytes, spec: ArchiveSpec) -> list[DiscoveredRecord]:
    soup = _soup(raw)
    records: dict[str, DiscoveredRecord] = {}
    for link in soup.find_all("a", href=re.compile(spec.link_pattern, re.I)):
        detail_url = urljoin(spec.listing_url, link.get("href", ""))
        record_id = _paper_number(detail_url)
        if not record_id:
            continue
        row = link.find_parent("tr")
        title = _strip_presentation_prefix(link.get_text(" ", strip=True))
        authors = ""
        track = "poster"
        pdf_url = ""
        if row:
            cells = row.find_all("td")
            if len(cells) >= 2 and clean(cells[1].get_text(" ", strip=True)):
                title = _strip_presentation_prefix(cells[1].get_text(" ", strip=True))
            if len(cells) >= 3:
                authors = clean(cells[2].get_text(" ", strip=True))
        table = link.find_parent("table")
        if table:
            fields = _field_table(table)
            title = _strip_presentation_prefix(fields.get("paper", fields.get("paper title", (title, table)))[0]) or title
            authors = fields.get("authors", (authors, table))[0] or authors
            track = fields.get("track", (track, table))[0] or track
            pdf_link = table.find("a", href=re.compile(r"\.pdf(?:$|\?)", re.I))
            if pdf_link:
                pdf_url = urljoin(spec.listing_url, pdf_link.get("href", ""))
        if title:
            records[record_id] = DiscoveredRecord(spec.year, record_id, title, detail_url, authors, track=track,
                                                   poster_number=record_id, pdf_url=pdf_url)
    return list(records.values())


def parse_meetingtrakr_listing(raw: bytes, spec: ArchiveSpec) -> list[DiscoveredRecord]:
    records: dict[str, DiscoveredRecord] = {}
    for row in _soup(raw).select("table.listing tr"):
        cells = row.find_all("td")
        if len(cells) < 3:
            continue
        link = cells[1].find("a", href=re.compile(r"/poster/\?id="))
        if not link:
            continue
        detail_url = urljoin(spec.listing_url, link.get("href", ""))
        record_id = _poster_id(detail_url)
        if not record_id:
            continue
        topic_area = clean(cells[3].get_text(" ", strip=True)) if len(cells) > 3 else ""
        if topic_area.casefold().startswith("view pdf"):
            topic_area = ""
        records[record_id] = DiscoveredRecord(
            spec.year, record_id, clean(link.get_text(" ", strip=True)), detail_url,
            clean(cells[2].get_text(" ", strip=True)),
            topic_area,
            poster_number=clean(cells[0].get_text(" ", strip=True)),
            listing_annotations={"listing_author_scope": "presenter"},
        )
    return list(records.values())


def discover(spec: ArchiveSpec, result: FetchResult) -> list[DiscoveredRecord]:
    if spec.kind == "pdf_table":
        return parse_pdf_table_listing(result.content, spec)
    if spec.kind == "legacy":
        return parse_legacy_listing(result.content, spec)
    return parse_meetingtrakr_listing(result.content, spec)


def parse_legacy_detail(raw: bytes, base_url: str) -> dict[str, object]:
    soup = _soup(raw)
    fields = _field_table(soup)
    page_text = clean(soup.get_text(" ", strip=True))
    title = fields.get("paper title", ("", soup))[0]
    if not title:
        heading = soup.select_one(".paper-detail h3, .card-body h3")
        title = clean(heading.get_text(" ", strip=True)) if heading else ""
    abstract = fields.get("abstract", ("", soup))[0]
    abstract_node = soup.select_one(".paper-abstract")
    if abstract_node:
        abstract = clean(abstract_node.get_text(" ", strip=True)).removeprefix("Abstract: ")
    authors = fields.get("authors", ("", soup))[0]
    if not authors:
        for row in soup.select(".card-body .row"):
            text = clean(row.get_text(" ", strip=True))
            if "," in text and len(text) < 800 and not re.match(r"(?:Session|Track|Location|Presentation|Abstract|Manuscript):", text, re.I):
                authors = text
                break
    track = fields.get("track", ("", soup))[0]
    doi = normalize_doi(fields.get("doi", ("", soup))[0])
    if not doi:
        doi_match = re.search(r"\bDOI:\s*(?:https?://(?:dx\.)?doi\.org/)?(10\.\d{4,9}/[^\s]+)", page_text, re.I)
        doi = normalize_doi(doi_match.group(1).rstrip(".,;")) if doi_match else None
    license_text = fields.get("license", ("", soup))[0]
    if not license_text:
        license_match = re.search(r"\bLicense:\s*(.+?)(?:\s+DOI:|\s+Publication:|$)", page_text, re.I)
        license_text = clean(license_match.group(1)) if license_match else ""
    pdf_link = soup.find("a", href=re.compile(r"\.pdf(?:$|\?)", re.I))
    return {"title": title, "authors": authors, "abstract": abstract, "track": track,
            "doi": doi, "license": license_text, "pdf_url": urljoin(base_url, pdf_link.get("href", "")) if pdf_link else "", "keywords": []}


def parse_meetingtrakr_detail(raw: bytes, base_url: str) -> dict[str, object]:
    soup = _soup(raw)
    rich = soup.select_one(".fl-rich-text")
    if not rich:
        return {}
    heading = rich.find("h2")
    title = clean(heading.get_text(" ", strip=True)) if heading else ""
    authors = ""
    presenter = ""
    topic = ""
    keywords: list[str] = []
    abstract_candidates: list[str] = []
    for paragraph in rich.find_all("p"):
        text = clean(paragraph.get_text(" ", strip=True))
        lowered = text.casefold()
        if lowered.startswith("presenter:"):
            presenter = clean(text.split(":", 1)[1])
        elif lowered.startswith("topic area:"):
            topic = clean(text.split(":", 1)[1])
        elif lowered.startswith("keywords:"):
            # 2024 separates keywords with em spaces, which clean() would collapse.
            raw_keywords = paragraph.get_text("").split(":", 1)[1]
            keywords = [clean(item) for item in re.split(r"[,;|\u2002\u2003\t]", raw_keywords) if clean(item)]
        elif not authors and (paragraph.find("sup") or (";" in text and "," in text)) and len(text) < 900:
            authors = text
        elif len(text) > 120 and not any(marker in lowered for marker in ("search papers", "poster session", "view pdf")):
            abstract_candidates.append(text)
    pdf_link = rich.find("a", href=re.compile(r"\.pdf(?:$|\?)", re.I))
    # 2025 on: proceedings papers carry a "PROCEEDING" badge, a CCN DOI and "Proceeding: Full Text on
    # OpenReview"; extended abstracts say "Extended Abstract: Full Text PDF". From 2026 a paper chosen for a
    # spotlight adds "Spotlight Presentation" to that line.
    paper_format, full_text, spotlight = None, "", False
    for paragraph in rich.find_all("p"):
        label = clean(paragraph.get_text(" ", strip=True)).casefold()
        link = paragraph.find("a", href=True)
        if label.startswith("proceeding:") and link:
            paper_format, full_text = "proceedings", link["href"]
        elif label.startswith("extended abstract:") and not paper_format:
            paper_format = "extended_abstract"
        if label.startswith(("proceeding:", "extended abstract:")) and "spotlight presentation" in label:
            spotlight = True
    doi_link = rich.find("a", href=re.compile(r"doi\.org/10\.", re.I))
    poster_match = re.search(r"Poster\s+([A-Z]+\d+)", clean(rich.get_text(" ", strip=True)), re.I)
    return {
        "title": title,
        "authors": authors or presenter,
        "author_scope": "full" if authors else "presenter_only",
        "abstract": max(abstract_candidates, key=len) if abstract_candidates else "",
        "track": "poster",
        "topic_area": topic,
        "keywords": keywords,
        "pdf_url": urljoin(base_url, pdf_link.get("href", "")) if pdf_link else "",
        "poster_number": poster_match.group(1) if poster_match else "",
        "license": "",
        "doi": doi_link["href"] if doi_link else None,
        "paper_format": paper_format,
        "full_text_url": full_text,
        "spotlight": spotlight,
    }


def _pdf_2017_fields(raw: bytes) -> dict[str, str]:
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise RuntimeError("PDF extraction requires: pip install -e './pipeline[scrape]'") from exc
    text = "\n".join(page.extract_text() or "" for page in PdfReader(BytesIO(raw)).pages)
    abstract_match = re.search(r"Presentation Abstract Summary\s+(.+?)(?:\nPaper Upload|\nCo-author|\Z)", text, re.S | re.I)
    topic_match = re.search(r"Topic\s+(.+?)(?:\nStatus|\nSubmitter)", text, re.S | re.I)
    return {"abstract": clean(abstract_match.group(1)) if abstract_match else "", "topic_area": clean(topic_match.group(1)) if topic_match else ""}


def _license_status(license_text: str, has_abstract: bool, include_unlicensed: bool) -> tuple[bool, str]:
    license_name = _clean_license(license_text)
    if re.search(r"creative commons attribution|\bCC BY(?:[- ]|$)", license_name, re.I):
        return True, license_name or "CC BY"
    if has_abstract and include_unlicensed:
        return True, "source-public-rights-unverified"
    return False, license_name or "unknown"


def _clean_license(value: str) -> str:
    text = clean(value)
    creative_commons = re.search(
        r"This work is licensed under a Creative Commons Attribution(?:-[A-Za-z]+)?\s+[^.]{1,100}License\s*\.",
        text,
        re.I,
    )
    if creative_commons:
        return clean(creative_commons.group(0))
    return text if len(text) <= 300 else "Record-level license text could not be isolated from source page"


def _to_paper(
    record: DiscoveredRecord,
    listing: FetchResult,
    detail: FetchResult | None,
    fields: dict[str, object],
    include_unlicensed_abstracts: bool,
) -> Paper:
    title = clean(str(fields.get("title") or record.title))
    authors_raw = clean(str(fields.get("authors") or record.authors_raw))
    abstract = clean(str(fields.get("abstract") or ""))
    include_abstract, reuse = _license_status(str(fields.get("license") or ""), bool(abstract), include_unlicensed_abstracts)
    raw = detail.content if detail else listing.content
    source_url = record.detail_url or record.pdf_url or listing.url
    author_scope = str(fields.get("author_scope") or record.listing_annotations.get("listing_author_scope") or "full")
    track = clean(str(fields.get("track") or record.track)) or "unknown"
    topic = clean(str(fields.get("topic_area") or record.topic_area))
    keywords = [clean(str(item)) for item in (fields.get("keywords") or []) if clean(str(item))]
    if topic and topic.casefold() not in {item.casefold() for item in keywords}:
        keywords.append(topic)
    pdf_url = clean(str(fields.get("pdf_url") or record.pdf_url)) or None
    stamp = detail.retrieved_at if detail else listing.retrieved_at
    cache_path = detail.cache_path if detail else listing.cache_path
    license_text = _clean_license(str(fields.get("license") or ""))
    source = Source(
        name="ccn_archive",
        record_id=f"{record.year}:{record.record_id}",
        url=source_url,
        retrieved_at=stamp,
        raw_checksum=sha256(raw).hexdigest(),
        parser_version=f"{PARSER_VERSION}:{ARCHIVES[record.year].kind}",
        license_notes=license_text or "Public CCN archive; record-level reuse terms not stated",
        raw_payload_path=cache_path,
        field_annotations={"archive_kind": ARCHIVES[record.year].kind, "author_scope": author_scope, "topic_area": topic},
    )
    return Paper(
        id=stable_id("ccn_archive", source.record_id),
        title=title,
        year=record.year,
        track=track,
        abstract=abstract if include_abstract else None,
        doi=normalize_doi(str(fields.get("doi") or "")),
        canonical_url=source_url,
        pdf_url=pdf_url,
        abstract_reuse_status=reuse,
        authors=split_legacy_authors(authors_raw) if ARCHIVES[record.year].kind == "legacy" else split_authors(authors_raw),
        sources=[source],
        keywords=keywords,
        poster_number=clean(str(fields.get("poster_number") or record.poster_number)) or None,
        paper_format=str(fields.get("paper_format") or "") or None,
        full_text_url=clean(str(fields.get("full_text_url") or "")) or None,
        spotlight=bool(fields.get("spotlight")),
    )


def scrape_archives(
    years: Iterable[int],
    client: CachedHttpClient,
    *,
    include_unlicensed_abstracts: bool = False,
    metadata_only: bool = False,
    workers: int = 6,
    strict: bool = False,
) -> ScrapeReport:
    papers: list[Paper] = []
    warnings: list[str] = []
    coverage: dict[str, dict[str, int]] = {}
    for year in sorted(set(years)):
        if year not in ARCHIVES:
            warnings.append(f"{year}: no verified archive adapter")
            continue
        spec = ARCHIVES[year]
        try:
            listing = client.post(spec.listing_url, SEARCH_FORM) if spec.kind == "search" else client.get(spec.listing_url)
            records = discover(spec, listing)
        except Exception as exc:  # noqa: BLE001
            message = f"{year}: listing failed: {exc}"
            if strict:
                raise RuntimeError(message) from exc
            warnings.append(message)
            coverage[str(year)] = {"discovered": 0, "emitted": 0, "failed": 1, "missing_abstract": 0, "missing_authors": 0}
            continue
        year_papers: list[Paper] = []
        failures = 0

        def process(record: DiscoveredRecord) -> Paper:
            if metadata_only:
                return _to_paper(record, listing, None, {}, include_unlicensed_abstracts)
            if spec.kind == "pdf_table":
                if not include_unlicensed_abstracts:
                    return _to_paper(record, listing, None, {"pdf_url": record.pdf_url}, include_unlicensed_abstracts)
                pdf = client.get(record.pdf_url)
                fields: dict[str, object] = _pdf_2017_fields(pdf.content)
                fields["pdf_url"] = record.pdf_url
                return _to_paper(record, listing, pdf, fields, include_unlicensed_abstracts)
            detail = client.get(record.detail_url)
            fields = parse_meetingtrakr_detail(detail.content, record.detail_url) if spec.kind in {"meetingtrakr", "search"} else parse_legacy_detail(detail.content, record.detail_url)
            return _to_paper(record, listing, detail, fields, include_unlicensed_abstracts)

        with ThreadPoolExecutor(max_workers=max(1, workers)) as executor:
            future_records = {executor.submit(process, record): record for record in records}
            for future in tqdm(as_completed(future_records), total=len(future_records), desc=f"CCN {year}", unit="paper"):
                record = future_records[future]
                try:
                    paper = future.result()
                    if not re.match(r"^\[\s*GAC\s+update\s*\]", paper.title, re.I):
                        year_papers.append(paper)
                except Exception as exc:  # noqa: BLE001
                    failures += 1
                    warnings.append(f"{year}:{record.record_id}: {exc}")
                    if strict:
                        raise
                    year_papers.append(_to_paper(record, listing, None, {}, include_unlicensed_abstracts))
        year_papers.sort(key=lambda paper: (paper.poster_number or "", paper.title.casefold()))
        papers.extend(year_papers)
        coverage[str(year)] = {
            "discovered": len(records),
            "emitted": len(year_papers),
            "failed": failures,
            "missing_abstract": sum(not paper.abstract for paper in year_papers),
            "missing_authors": sum(not paper.authors for paper in year_papers),
        }
    return ScrapeReport(papers, coverage, warnings)


def coverage_totals(report: ScrapeReport) -> dict[str, int]:
    return dict(Counter({key: sum(row.get(key, 0) for row in report.coverage.values()) for key in ("discovered", "emitted", "failed", "missing_abstract", "missing_authors")}))
