"""Map of papers: every CCN paper placed by research similarity.

Papers are embedded with the same interdisciplinary blocks as researcher
profiles and the researcher map (text, themes, subtopics, disciplines;
researchers.py) and laid out in 2D with the same t-SNE settings, so the two
maps read alike. Each paper links to the papers it shares authors with and to
its most similar papers.
"""

from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

from .models import Paper
from .researchers import BLOCK_WEIGHTS, _normalize_rows, _paper_blocks, _require_sklearn
from .researcher_map import _key, _layout, theme_regions
from .taxonomy import THEMES

NEIGHBOR_COUNT, SHARED_COUNT = 6, 8


def build_paper_map(papers: list[Paper]) -> dict[str, object]:
    np, *_ = _require_sklearn()
    if not papers:
        return {"regions": [], "papers": []}
    blocks = _paper_blocks(np, papers)
    parts = [_normalize_rows(np, blocks[block]) * math.sqrt(weight) for block, weight in BLOCK_WEIGHTS.items() if blocks[block].shape[1]]
    vectors = _normalize_rows(np, np.hstack(parts)).astype("float32")
    layout = _layout(np, vectors)
    similarity = vectors @ vectors.T
    np.fill_diagonal(similarity, -1)

    by_author: dict[str, set[int]] = defaultdict(set)
    for index, paper in enumerate(papers):
        for author in paper.authors:
            by_author[_key(author)].add(index)

    theme_labels = list(THEMES)
    items = []
    for row, paper in enumerate(papers):
        shared: dict[int, int] = defaultdict(int)
        for key in {_key(author) for author in paper.authors}:
            for other in by_author[key]:
                if other != row:
                    shared[other] += 1
        # Most shared authors first; among equals, the most similar work.
        linked = sorted(shared, key=lambda other: (-shared[other], -float(similarity[row, other]), papers[other].id))[:SHARED_COUNT]
        themes = blocks["themes"][row]
        items.append({
            "id": paper.id,
            "x": round(float(layout[row, 0]), 4),
            "y": round(float(layout[row, 1]), 4),
            "primary_theme": theme_labels[int(themes.argmax())] if themes.any() else None,
            "neighbors": [papers[int(i)].id for i in np.argsort(-similarity[row]) if int(i) != row][:NEIGHBOR_COUNT],
            "shared": [{"id": papers[other].id, "authors": shared[other]} for other in linked],
        })
    return {
        "method": f"weighted blocks {BLOCK_WEIGHTS}; t-SNE (cosine, PCA init, random_state=42)",
        "regions": theme_regions(np, items),
        "papers": items,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the paper research map")
    parser.add_argument("--papers", type=Path, required=True, help="Tagged papers JSON (ingest --enrich-discovery)")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    papers = [Paper.from_dict(item) for item in json.loads(args.papers.read_text(encoding="utf-8"))]
    result = build_paper_map(papers)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps({"papers": len(result["papers"]), "regions": len(result["regions"]), "output": str(args.output)}))


if __name__ == "__main__": main()
