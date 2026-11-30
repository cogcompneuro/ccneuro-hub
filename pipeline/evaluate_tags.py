"""Measure tag quality.

Holdout check: papers with a mapped official CCN topic area are re-tagged with
the area hidden, and the text-only themes are compared with the themes the area
names. This estimates how well rules tag years without topic areas (2018-2024).
The cross-year variant only lets a paper borrow labels from other meeting years,
which avoids same-year vocabulary overlap and is the more conservative number.
"""

from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

from .enrich import area_key, assign_tags, labeled_themes, neighbor_votes, tag_paper
from .models import Paper
from .taxonomy import CCN_TOPIC_AREAS, TAXONOMY_VERSION, UNCLASSIFIED


def _without_topic_area(paper: Paper) -> Paper:
    copy = Paper.from_dict(paper.to_dict())
    areas = {area_key(str(source.field_annotations.get("topic_area") or "")) for source in copy.sources}
    copy.keywords = [item for item in copy.keywords if area_key(item) not in areas]
    for source in copy.sources:
        source.field_annotations = {key: value for key, value in source.field_annotations.items() if key != "topic_area"}
    return copy


def holdout(papers: list[Paper], *, propagate: bool = True) -> dict[str, object]:
    """Leave-one-out: each labeled paper is tagged with its own area hidden, using the other papers' labels."""
    labeled = labeled_themes(papers)
    votes = neighbor_votes(papers, sorted(labeled), labeled) if propagate else {}
    total = core = top1 = any_hit = unclassified = 0
    for index, paper in enumerate(papers):
        candidates = next((CCN_TOPIC_AREAS[key] for key in (area_key(str(s.field_annotations.get("topic_area") or "")) for s in paper.sources)
                           if key in CCN_TOPIC_AREAS), None)
        if not candidates:
            continue
        tags, _ = tag_paper(_without_topic_area(paper), votes.get(index))
        themes = [tag.label for tag in tags if tag.level == "theme"]
        total += 1
        core += themes[0] == candidates[0]
        top1 += themes[0] in candidates
        any_hit += any(theme in candidates for theme in themes)
        unclassified += themes[0] == UNCLASSIFIED
    rate = lambda value: round(value / total, 3) if total else None
    return {"papers": total, "primary_is_core_theme": rate(core), "primary_in_area_themes": rate(top1),
            "any_theme_in_area_themes": rate(any_hit), "unclassified": rate(unclassified)}


def cross_year(papers: list[Paper]) -> dict[str, object]:
    """Each labeled year is tagged using only the other years' labels: a closer proxy for 2018-2024."""
    labeled = labeled_themes(papers)
    years = sorted({papers[index].year for index in labeled})
    total = top1 = any_hit = 0
    for year in years:
        targets = [index for index in labeled if papers[index].year == year]
        votes = neighbor_votes(papers, targets, {i: c for i, c in labeled.items() if papers[i].year != year})
        for index in targets:
            themes = [tag.label for tag in tag_paper(_without_topic_area(papers[index]), votes.get(index))[0] if tag.level == "theme"]
            total += 1
            top1 += themes[0] in labeled[index]
            any_hit += any(theme in labeled[index] for theme in themes)
    rate = lambda value: round(value / total, 3) if total else None
    return {"papers": total, "years": years, "primary_in_area_themes": rate(top1), "any_theme_in_area_themes": rate(any_hit)}


def coverage(papers: list[Paper]) -> dict[str, object]:
    primary = Counter(next(tag for tag in paper.tags if tag.rank == "primary").label for paper in papers if paper.tags)
    sources = Counter(next(tag for tag in paper.tags if tag.rank == "primary").source for paper in papers if paper.tags)
    subtopics = Counter(sum(tag.level == "subtopic" for tag in paper.tags) for paper in papers)
    count = len(papers) or 1
    return {
        "papers": len(papers),
        "primary_source": dict(sources.most_common()),
        "unclassified_share": round(primary[UNCLASSIFIED] / count, 3),
        "largest_primary_theme_share": round(max(primary.values(), default=0) / count, 3),
        "primary_themes": dict(primary.most_common()),
        "mean_themes_per_paper": round(sum(sum(tag.level == "theme" for tag in p.tags) for p in papers) / count, 2),
        "papers_with_subtopics": round(1 - subtopics[0] / count, 3),
        "papers_with_discipline_mix": round(sum(bool(p.discipline_mix) for p in papers) / count, 3),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate discovery tags against held-out CCN topic areas")
    parser.add_argument("--input", type=Path, required=True)
    args = parser.parse_args()
    papers = [Paper.from_dict(value) for value in json.loads(args.input.read_text(encoding="utf-8"))]
    assign_tags(papers)
    report = {"taxonomy": TAXONOMY_VERSION, "holdout_rules_only": holdout(papers, propagate=False),
              "holdout_rules_plus_similar_papers": holdout(papers), "cross_year_rules_plus_similar_papers": cross_year(papers),
              "coverage": coverage(papers)}
    print(json.dumps(report, indent=2))


if __name__ == "__main__": main()
