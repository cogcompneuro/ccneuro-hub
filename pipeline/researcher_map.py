"""Map of researchers: everyone with at least two CCN papers, in any author position.

The threshold keeps the map readable: most authors have a single CCN paper,
and one paper says little about where someone's work sits.

Each researcher is embedded with the same interdisciplinary blocks as
researcher profiles (text, themes, subtopics, disciplines; researchers.py),
weighting papers they were last author on above their other papers (last
authorship is counted from multi-author papers with a full author list; it is
a publishing pattern, never shown as a role such as PI). They are then laid out
in 2D with t-SNE (cosine), which keeps similar researchers next to each other.
Themes become map regions labelled at the densest point of their members.
"""

from __future__ import annotations

import argparse
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

from .models import Paper
from .researchers import BLOCK_WEIGHTS, _normalize_rows, _paper_blocks, _require_sklearn, researcher_key
from .taxonomy import THEMES

MIN_PAPERS = 2
SENIOR_WEIGHT, OTHER_WEIGHT = 1.0, 0.5  # papers they were last author on, and their other papers
NEIGHBOR_COUNT, COLLABORATOR_COUNT, PAPER_COUNT = 6, 8, 5
MIN_REGION_MEMBERS = 3
REGION_RADIUS = 0.3        # members within this distance of the label anchor count as the theme's territory
MIN_REGION_COHESION = 0.4  # label a theme only where this share of its members actually sits


def _key(author) -> str:
    return author.provisional_researcher_id or researcher_key(author.name)


def senior_papers(papers: list[Paper]) -> dict[str, list[int]]:
    """Researcher key -> indices of multi-author papers with a full author list where they are last author."""
    result: dict[str, list[int]] = defaultdict(list)
    for index, paper in enumerate(papers):
        scope = next((str(source.field_annotations.get("author_scope") or "full") for source in paper.sources), "full")
        if len(paper.authors) >= 2 and scope == "full":
            result[_key(paper.authors[-1])].append(index)
    return result


def _layout(np, vectors):
    count = len(vectors)
    if count < 4:
        return np.array([[math.cos(i * 2 * math.pi / max(count, 1)), math.sin(i * 2 * math.pi / max(count, 1))] for i in range(count)])
    from sklearn.manifold import TSNE
    perplexity = float(max(3, min(30, (count - 1) / 3)))
    layout = TSNE(n_components=2, metric="cosine", init="pca", perplexity=perplexity, learning_rate="auto", random_state=42).fit_transform(vectors)
    layout = layout - np.median(layout, axis=0)
    # Rotate so the long axis is horizontal (screens are wider than tall); distances are unchanged.
    _, _, axes = np.linalg.svd(layout - layout.mean(axis=0), full_matrices=False)
    layout = layout @ axes.T
    return layout / max(float(np.abs(layout).max()), 1e-9)


def theme_regions(np, items: list[dict]) -> list[dict]:
    """Label each theme where most of its items (dicts with x, y, primary_theme) actually sit."""
    regions = []
    for theme in THEMES:
        members = [item for item in items if item["primary_theme"] == theme]
        if len(members) < MIN_REGION_MEMBERS:
            continue
        points = np.array([[item["x"], item["y"]] for item in members])
        # Anchor at the densest member (Gaussian kernel), not the median, so scattered themes are not
        # labelled inside another theme's territory.
        distances = np.sqrt(((points[:, None] - points[None]) ** 2).sum(-1))
        anchor = points[int(np.exp(-(distances / (REGION_RADIUS / 2)) ** 2).sum(axis=1).argmax())]
        nearby = np.sqrt(((points - anchor) ** 2).sum(-1)) <= REGION_RADIUS
        cohesion = float(nearby.mean())
        if cohesion >= MIN_REGION_COHESION and nearby.sum() >= MIN_REGION_MEMBERS:
            centre = points[nearby].mean(axis=0)
            regions.append({"theme": theme, "count": len(members), "cohesion": round(cohesion, 2),
                            "x": round(float(centre[0]), 4), "y": round(float(centre[1]), 4)})
    return regions


def build_researcher_map(papers: list[Paper], min_papers: int = MIN_PAPERS) -> dict[str, object]:
    np, *_ = _require_sklearn()
    authored: dict[str, set[int]] = defaultdict(set)
    for index, paper in enumerate(papers):
        for author in paper.authors:
            authored[_key(author)].add(index)
    chosen = {key: rows for key, rows in authored.items() if len(rows) >= min_papers}
    if not chosen:
        return {"criteria": {"min_papers": min_papers}, "regions": [], "people": []}
    senior = senior_papers(papers)
    keys = sorted(chosen, key=lambda key: (-len(chosen[key]), key))
    involvement: dict[str, dict[int, float]] = {key: {} for key in keys}
    names: dict[str, Counter[str]] = defaultdict(Counter)
    for index, paper in enumerate(papers):
        for author in paper.authors:
            key = _key(author)
            if key in involvement:
                involvement[key][index] = SENIOR_WEIGHT if index in senior.get(key, ()) else max(involvement[key].get(index, 0.0), OTHER_WEIGHT)
                names[key][author.name] += 1

    blocks = _paper_blocks(np, papers)
    parts, profiles = [], {}
    for block, weight in BLOCK_WEIGHTS.items():
        matrix = blocks[block]
        rows = []
        for key in keys:
            indices = list(involvement[key])
            weights = np.array([involvement[key][index] for index in indices])[:, None]
            rows.append((matrix[indices] * weights).sum(axis=0) / weights.sum() if matrix.shape[1] else np.zeros(0))
        means = np.stack(rows) if matrix.shape[1] else np.zeros((len(keys), 0))
        profiles[block] = means
        parts.append(_normalize_rows(np, means) * math.sqrt(weight))
    vectors = _normalize_rows(np, np.hstack(parts)).astype("float32")
    layout = _layout(np, vectors)
    similarity = vectors @ vectors.T

    theme_labels = list(THEMES)
    position = {key: row for row, key in enumerate(keys)}
    coauthors: dict[str, Counter[str]] = defaultdict(Counter)
    for paper in papers:
        present = {_key(author) for author in paper.authors} & set(keys)
        for key in present:
            coauthors[key].update(other for other in present if other != key)

    people = []
    for row, key in enumerate(keys):
        themes = profiles["themes"][row]
        order = [int(i) for i in np.argsort(-themes) if themes[i] > 0]
        total = float(themes.sum()) or 1.0
        similarity[row, row] = -1
        neighbours = [keys[int(i)] for i in np.argsort(-similarity[row])[:NEIGHBOR_COUNT]]
        recent = sorted(involvement[key], key=lambda index: (-papers[index].year, papers[index].title))
        affiliations = [author.affiliation for index in recent for author in papers[index].authors if _key(author) == key and author.affiliation]
        years = sorted({papers[index].year for index in involvement[key]})
        people.append({
            "key": key,
            "name": names[key].most_common(1)[0][0],
            "affiliation": affiliations[0] if affiliations else None,
            "x": round(float(layout[row, 0]), 4),
            "y": round(float(layout[row, 1]), 4),
            "primary_theme": theme_labels[order[0]] if order else None,
            "themes": [{"label": theme_labels[i], "weight": round(float(themes[i]) / total, 3)} for i in order[:3]],
            "senior_papers": len(senior.get(key, ())),
            "total_papers": len(involvement[key]),
            "years": [years[0], years[-1]] if years else [],
            "neighbors": neighbours,
            "collaborators": [{"key": other, "papers": count} for other, count in coauthors[key].most_common(COLLABORATOR_COUNT)],
            "recent_papers": [papers[index].id for index in recent[:PAPER_COUNT]],
        })

    regions = theme_regions(np, people)
    return {
        "criteria": {"min_papers": min_papers, "rule": "researchers with at least this many CCN papers, in any author position"},
        "method": f"weighted blocks {BLOCK_WEIGHTS}; papers as last author x{SENIOR_WEIGHT}, others x{OTHER_WEIGHT}; t-SNE (cosine, PCA init, random_state=42)",
        "regions": regions,
        "people": people,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the researcher map")
    parser.add_argument("--papers", type=Path, required=True, help="Tagged papers JSON (ingest --enrich-discovery)")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--min-papers", type=int, default=MIN_PAPERS)
    args = parser.parse_args()
    papers = [Paper.from_dict(item) for item in json.loads(args.papers.read_text(encoding="utf-8"))]
    result = build_researcher_map(papers, args.min_papers)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps({"people": len(result["people"]), "regions": len(result["regions"]), "output": str(args.output)}))


if __name__ == "__main__": main()
