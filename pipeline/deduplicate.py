from __future__ import annotations

from .models import Paper
from .normalize import normalize_doi, normalized


def is_same_paper(left: Paper, right: Paper) -> bool:
    if {(s.name, s.record_id) for s in left.sources} & {(s.name, s.record_id) for s in right.sources}:
        return True
    if left.doi and right.doi:
        return normalize_doi(left.doi) == normalize_doi(right.doi)
    if left.year != right.year or normalized(left.title) != normalized(right.title):
        return False
    a = {normalized(x.name) for x in left.authors}
    b = {normalized(x.name) for x in right.authors}
    return bool(a & b)


def merge_papers(papers: list[Paper]) -> list[Paper]:
    result: list[Paper] = []
    for paper in papers:
        match = next((item for item in result if is_same_paper(item, paper)), None)
        if not match:
            result.append(paper)
            continue
        known = {(s.name, s.record_id) for s in match.sources}
        match.sources.extend(s for s in paper.sources if (s.name, s.record_id) not in known)
        if not match.abstract and paper.abstract and paper.abstract_reuse_status != "unknown":
            match.abstract = paper.abstract
            match.abstract_reuse_status = paper.abstract_reuse_status
        match.doi = match.doi or paper.doi
        match.pdf_url = match.pdf_url or paper.pdf_url
        match.canonical_url = match.canonical_url or paper.canonical_url
        match.track = paper.track if match.track == "unknown" and paper.track != "unknown" else match.track
        match.authors = match.authors or paper.authors
        match.keywords = list(dict.fromkeys([*match.keywords, *paper.keywords]))
        match.inferred_topics = list(dict.fromkeys([*match.inferred_topics, *paper.inferred_topics]))
        match.tags = match.tags or paper.tags
        match.discipline_mix = match.discipline_mix or paper.discipline_mix
        match.poster_number = match.poster_number or paper.poster_number
        match.projection_x = match.projection_x if match.projection_x is not None else paper.projection_x
        match.projection_y = match.projection_y if match.projection_y is not None else paper.projection_y
    return result

