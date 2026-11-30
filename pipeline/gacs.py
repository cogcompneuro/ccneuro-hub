from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from .enrich import tag_paper
from .http import CachedHttpClient
from .models import Gac, Paper, Tag
from .sources.ccn_gacs import scrape_gacs
from .talks import link_speakers


def tag_gacs(gacs: list[Gac]) -> None:
    """Themes and topics from the GAC's question and summary, with the same rules as papers."""
    for gac in gacs:
        tags, _ = tag_paper(Paper(id=gac.id, title=gac.title, year=gac.year, abstract=gac.summary))
        tags = [tag for tag in tags if tag.label != "Unclassified"]
        themes = {tag.label for tag in tags if tag.level == "theme"}
        # A topic implies its theme, so a GAC tagged only with a topic still shows under that theme.
        for tag in [tag for tag in tags if tag.level == "subtopic" and tag.parent and tag.parent not in themes]:
            themes.add(tag.parent)
            tags.insert(len(themes) - 1, Tag(tag.parent, "theme", "secondary" if themes - {tag.parent} else "primary", tag.source, tag.score, evidence=[f"Via topic {tag.label}"]))
        gac.tags = tags


class _Linkable:
    def __init__(self, gac: Gac): self.speakers = gac.team


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect Generative Adversarial Collaborations from the official CCN GAC site")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--papers", type=Path, help="Normalized papers JSON whose researcher ids team members should link to")
    parser.add_argument("--cache-dir", type=Path, default=Path("data/cache/ccn"))
    parser.add_argument("--refresh", action="store_true", help="Ignore cached HTTP responses")
    args = parser.parse_args()
    client = CachedHttpClient(args.cache_dir, os.getenv("CCN_HUB_USER_AGENT", "ccn-hub/0.1 (research metadata client)"), refresh=args.refresh)
    gacs, warnings = scrape_gacs(client)
    tag_gacs(gacs)
    papers = [Paper.from_dict(item) for item in json.loads(args.papers.read_text(encoding="utf-8"))] if args.papers else []
    linked = link_speakers([_Linkable(gac) for gac in gacs], papers) if papers else 0  # type: ignore[list-item]
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps([gac.to_dict() for gac in gacs], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    years = sorted({gac.year for gac in gacs})
    print(json.dumps({"gacs": len(gacs), "by_year": {year: sum(gac.year == year for gac in gacs) for year in years},
                      "with_summary": sum(bool(gac.summary) for gac in gacs), "with_recording": sum(bool(gac.recording_url) for gac in gacs),
                      "position_papers": sum(gac.paper_status != "awaiting" for gac in gacs), "linked_members": linked,
                      "warnings": warnings}, indent=2))


if __name__ == "__main__": main()
