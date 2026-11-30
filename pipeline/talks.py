from __future__ import annotations

import argparse
import json
import os
import re
from pathlib import Path

from .http import CachedHttpClient
from .identity import NameForm, compatible, fold, parse_name
from .models import Paper, Talk
from .sources.ccn_talks import TALK_SOURCES, scrape_talks


def _title_key(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", fold(title)).strip()


def link_papers(talks: list[Talk], papers: list[Paper]) -> int:
    """Give each contributed talk the paper it presents: by the paper number the official session page
    links (2022-2023), else by an identical title at the same meeting (or one title starting with the other)."""
    by_ref = {source.record_id: paper for paper in papers for source in paper.sources if source.record_id}
    by_year: dict[int, list[tuple[str, Paper]]] = {}
    for paper in papers:
        by_year.setdefault(paper.year, []).append((_title_key(paper.title), paper))
    linked = 0
    for talk in talks:
        if talk.kind != "contributed" or not talk.title:
            continue
        paper = by_ref.get(talk.paper_ref or "")
        if not paper:
            key = _title_key(talk.title)
            candidates = [item for title, item in by_year.get(talk.year, []) if title == key
                          or (min(len(title), len(key)) >= 30 and (title.startswith(key) or key.startswith(title)))]
            paper = candidates[0] if len(candidates) == 1 else None
        if paper:
            talk.paper_id = paper.id
            linked += 1
    return linked


def drop_gac_sessions(talks: list[Talk], gac_titles: list[str]) -> list[Talk]:
    """Recorded GAC workshops (the 2021 videos page lists them beside talks) belong on the GACs page."""
    keys = [_title_key(title)[:48] for title in gac_titles if title]
    return [talk for talk in talks if not (talk.title and (re.search(r"\bGAC\b", talk.title)
            or any(key and _title_key(talk.title).startswith(key) for key in keys)))]


def link_speakers(talks: list[Talk], papers: list[Paper]) -> int:
    """Give speakers the provisional researcher id of an identical folded name form on a paper.

    Failing that, a compatible form with full first names on both sides ("Nicole Rust" / "Nicole C. Rust")
    links too, but only when exactly one researcher has such a form.
    """
    ids: dict[str, set[str]] = {}
    by_last: dict[str, set[NameForm]] = {}
    for paper in papers:
        for author in paper.authors:
            form = parse_name(author.name)
            if form and author.provisional_researcher_id:
                ids.setdefault(form.key, set()).add(author.provisional_researcher_id)
                by_last.setdefault(form.last, set()).add(form)
    linked = 0
    for talk in talks:
        for speaker in talk.speakers:
            form = parse_name(speaker.name)
            candidates = ids.get(form.key, set()) if form else set()
            if form and not candidates and not form.first_is_initial:
                candidates = {id for other in by_last.get(form.last, ()) if not other.first_is_initial and compatible(form, other) for id in ids[other.key]}
            if len(candidates) == 1:
                speaker.provisional_researcher_id = next(iter(candidates))
                linked += 1
    return linked


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect keynotes, tutorials and talks from official CCN meeting pages")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--papers", type=Path, help="Normalized papers JSON whose researcher ids speakers should link to")
    parser.add_argument("--gacs", type=Path, help="GACs JSON; their recorded workshops are left out of talks")
    parser.add_argument("--years", nargs="*", type=int, help="Meeting years (default: every supported year)")
    parser.add_argument("--cache-dir", type=Path, default=Path("data/cache/ccn"))
    parser.add_argument("--refresh", action="store_true", help="Ignore cached HTTP responses")
    args = parser.parse_args()
    years = args.years or sorted(TALK_SOURCES)
    unknown = sorted(set(years) - set(TALK_SOURCES))
    if unknown:
        parser.error(f"No talk adapter for: {', '.join(map(str, unknown))}")
    client = CachedHttpClient(args.cache_dir, os.getenv("CCN_HUB_USER_AGENT", "ccn-hub/0.1 (research metadata client)"), refresh=args.refresh)
    talks, warnings = scrape_talks(years, client, youtube_api_key=os.getenv("YOUTUBE_API_KEY"))
    if args.gacs:
        talks = drop_gac_sessions(talks, [item.get("title", "") for item in json.loads(args.gacs.read_text(encoding="utf-8"))])
    papers = [Paper.from_dict(item) for item in json.loads(args.papers.read_text(encoding="utf-8"))] if args.papers else []
    linked = link_speakers(talks, papers)
    with_papers = link_papers(talks, papers)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps([talk.to_dict() for talk in talks], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    by_year = {year: sum(talk.year == year for talk in talks) for year in years}
    print(json.dumps({"talks": len(talks), "by_year": by_year, "with_recording": sum(bool(talk.recording_url) for talk in talks),
                      "with_playlist_only": sum(bool(talk.playlist_url and not talk.recording_url) for talk in talks),
                      "contributed": sum(talk.kind == "contributed" for talk in talks),
                      "contributed_with_paper": with_papers, "linked_speakers": linked, "warnings": warnings}, indent=2))


if __name__ == "__main__": main()
