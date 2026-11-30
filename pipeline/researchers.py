"""Researcher embeddings, overlapping clusters and similar-researcher lists.

Each researcher vector concatenates L2-normalized blocks, so cosine similarity
is a weighted sum of per-block similarities:

- text: mean TF-IDF/SVD embedding of their papers' titles, abstracts, keywords
- themes: rank-weighted theme profile from structured tags
- subtopics: tertiary (fine-grained) tag profile
- disciplines: mean cognitive science / neuroscience / AI mix

Researchers whose work spans themes or disciplines therefore sit between
clusters and receive several soft memberships. Identity is the exact
normalized published name, matching the web app; groupings stay provisional.
"""

from __future__ import annotations

import math
import re
import unicodedata
from collections import defaultdict

from .models import Paper
from .taxonomy import DISCIPLINES, SUBTOPICS, THEMES, UNCLASSIFIED

BLOCK_WEIGHTS = {"text": 0.45, "themes": 0.3, "subtopics": 0.15, "disciplines": 0.1}
RANK_WEIGHTS = {"primary": 1.0, "secondary": 0.6, "tertiary": 1.0}
TEXT_DIMENSIONS = 64
# Researcher interests form a continuum (cosine silhouette is ~0.15-0.19 for any k
# from 6 to 20), so k is a granularity choice: enough communities to be useful for discovery.
CLUSTER_COUNT = 12
MIN_CLUSTER_SIZE = 20  # caps k on small datasets
MEMBERSHIP_TEMPERATURE = 0.05
MIN_MEMBERSHIP, MAX_MEMBERSHIPS = 0.2, 3
SIMILAR_COUNT = 6


def researcher_key(name: str) -> str:
    """Mirror apps/web/src/lib/data.ts normalizeName."""
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", name).lower()).strip()


def _require_sklearn():
    try:
        import numpy as np
        from sklearn.cluster import KMeans
        from sklearn.decomposition import PCA, TruncatedSVD
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics import silhouette_score
    except ImportError as exc:
        raise RuntimeError("Researcher clustering requires: pip install -e './pipeline[discovery]'") from exc
    return np, KMeans, PCA, TruncatedSVD, TfidfVectorizer, silhouette_score


def _normalize_rows(np, matrix):
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    return matrix / np.where(norms == 0, 1, norms)


def _paper_blocks(np, papers: list[Paper]):
    _, _, _, TruncatedSVD, TfidfVectorizer, _ = _require_sklearn()
    theme_index = {label: i for i, label in enumerate(THEMES)}
    subtopic_index = {label: i for i, label in enumerate(SUBTOPICS)}
    discipline_index = {label: i for i, label in enumerate(DISCIPLINES)}
    themes = np.zeros((len(papers), len(theme_index)))
    subtopics = np.zeros((len(papers), len(subtopic_index)))
    disciplines = np.zeros((len(papers), len(discipline_index)))
    for row, paper in enumerate(papers):
        for tag in paper.tags:
            if tag.level == "theme" and tag.label in theme_index:
                themes[row, theme_index[tag.label]] += RANK_WEIGHTS[tag.rank]
            elif tag.level == "subtopic" and tag.label in subtopic_index:
                subtopics[row, subtopic_index[tag.label]] += RANK_WEIGHTS[tag.rank]
                themes[row, theme_index[tag.parent]] += 0.2
        if not paper.tags:
            for label in paper.inferred_topics:
                if label in theme_index:
                    themes[row, theme_index[label]] += 1.0
        for label, share in paper.discipline_mix.items():
            disciplines[row, discipline_index[label]] = share
    texts = [" ".join([paper.title, paper.title, paper.abstract or "", " ".join(paper.keywords)]) for paper in papers]
    text = np.zeros((len(papers), 0))
    try:
        matrix = TfidfVectorizer(max_features=12000, min_df=2 if len(papers) >= 50 else 1, max_df=0.9, ngram_range=(1, 2),
                                 stop_words="english", sublinear_tf=True).fit_transform(texts)
        dimensions = min(TEXT_DIMENSIONS, matrix.shape[1] - 1, len(papers) - 1)
        if dimensions >= 2:
            text = TruncatedSVD(n_components=dimensions, random_state=42).fit_transform(matrix)
    except ValueError:  # empty vocabulary
        pass
    return {"text": _normalize_rows(np, text), "themes": themes, "subtopics": subtopics, "disciplines": disciplines}


def _entropy(values) -> float:
    total = float(sum(values))
    shares = [value / total for value in values if value > 0] if total else []
    return -sum(share * math.log(share) for share in shares) / math.log(len(values)) if len(shares) > 1 else 0.0


def _top(labels: list[str], weights, limit: int) -> list[dict[str, object]]:
    total = float(weights.sum())
    order = sorted(range(len(labels)), key=lambda i: (-weights[i], labels[i]))
    return [{"label": labels[i], "weight": round(float(weights[i]) / total, 3)} for i in order[:limit] if weights[i] > 0] if total else []


def _cluster_count(count: int) -> int:
    return max(1, min(CLUSTER_COUNT, count // MIN_CLUSTER_SIZE))


def _cluster_label(themes: list[dict[str, object]], subtopics: list[dict[str, object]], used: set[str]) -> str:
    label = str(themes[0]["label"]) if themes else UNCLASSIFIED
    if len(themes) > 1 and float(themes[1]["weight"]) >= 0.5 * float(themes[0]["weight"]):
        label = f"{label} + {themes[1]['label']}"
    if label in used and subtopics:
        label = f"{label} ({subtopics[0]['label']})"
    suffix, base = 2, label
    while label in used:
        label, suffix = f"{base} {suffix}", suffix + 1
    used.add(label)
    return label


def build_researcher_profiles(papers: list[Paper], identities: dict[str, dict[str, object]] | None = None) -> dict[str, object]:
    """Group by Author.provisional_researcher_id (see identity.py), else exact normalized name."""
    np, KMeans, PCA, _, _, silhouette_score = _require_sklearn()
    identities = identities or {}
    groups: dict[str, list[int]] = defaultdict(list)
    names: dict[str, str] = {}
    affiliations: dict[str, dict[str, set[int]]] = defaultdict(lambda: defaultdict(set))
    for row, paper in enumerate(papers):
        for author in paper.authors:
            key = author.provisional_researcher_id or researcher_key(author.name)
            if not key:
                continue
            if row not in groups[key]:
                groups[key].append(row)
            names.setdefault(key, str(identities.get(key, {}).get("name") or author.name))
            if author.affiliation:
                affiliations[key][author.affiliation].add(paper.year)
    keys = sorted(groups)
    if not keys:
        return {"method": "none", "clusters": [], "researchers": []}
    blocks = _paper_blocks(np, papers)
    raw: dict[str, object] = {}
    parts = []
    for block, weight in BLOCK_WEIGHTS.items():
        matrix = blocks[block]
        means = np.stack([matrix[groups[key]].mean(axis=0) for key in keys]) if matrix.shape[1] else np.zeros((len(keys), 0))
        raw[block] = means
        parts.append(_normalize_rows(np, means) * math.sqrt(weight))
    vectors = _normalize_rows(np, np.hstack(parts)).astype("float32")

    k = _cluster_count(len(vectors))
    silhouette = None
    if k > 1:
        model = KMeans(n_clusters=k, n_init=10, random_state=42).fit(vectors)
        centroids = _normalize_rows(np, model.cluster_centers_).astype("float32")
        silhouette = float(silhouette_score(vectors, model.labels_, metric="cosine", sample_size=min(2000, len(vectors)), random_state=42))
    else:
        centroids = _normalize_rows(np, vectors.mean(axis=0, keepdims=True))
    logits = (vectors @ centroids.T) / MEMBERSHIP_TEMPERATURE
    logits -= logits.max(axis=1, keepdims=True)
    memberships = np.exp(logits)
    memberships /= memberships.sum(axis=1, keepdims=True)

    theme_labels, subtopic_labels, discipline_labels = list(THEMES), list(SUBTOPICS), list(DISCIPLINES)
    used: set[str] = set()
    clusters = []
    for cluster in range(len(centroids)):
        weights = memberships[:, cluster:cluster + 1]
        themes = _top(theme_labels, (raw["themes"] * weights).sum(axis=0), 4)
        subtopics = _top(subtopic_labels, (raw["subtopics"] * weights).sum(axis=0), 5)
        clusters.append({
            "id": f"c{cluster + 1:02d}",
            "label": _cluster_label(themes, subtopics, used),
            "size": int((memberships.argmax(axis=1) == cluster).sum()),
            "members_with_overlap": int((memberships[:, cluster] >= MIN_MEMBERSHIP).sum()),
            "top_themes": themes,
            "top_subtopics": subtopics,
            "discipline_mix": {item["label"]: item["weight"] for item in _top(discipline_labels, (raw["disciplines"] * weights).sum(axis=0), 3)},
        })

    if len(keys) >= 3:
        layout = PCA(n_components=2, svd_solver="full").fit_transform(vectors)
        layout = layout / np.maximum(np.abs(layout).max(axis=0), 1e-9)
    else:
        layout = np.array([[math.cos(i * 2 * math.pi / len(keys)), math.sin(i * 2 * math.pi / len(keys))] for i in range(len(keys))])

    # Similar researchers exclude coauthors: they are already linked from shared papers.
    paper_sets = [set(groups[key]) for key in keys]
    neighbours: list[list[tuple[int, float]]] = []
    for start in range(0, len(keys), 1024):
        similarity = vectors[start:start + 1024] @ vectors.T
        for offset, row in enumerate(similarity):
            index = start + offset
            count = min(SIMILAR_COUNT * 8, len(keys) - 1)
            top = np.argpartition(-row, count)[:count] if count < len(keys) - 1 else np.arange(len(keys))
            ranked = sorted(((int(i), float(row[i])) for i in top if i != index and not paper_sets[index] & paper_sets[i]), key=lambda item: -item[1])
            neighbours.append(ranked[:SIMILAR_COUNT])

    researchers = []
    for row, key in enumerate(keys):
        order = np.argsort(-memberships[row])
        chosen = [int(i) for i in order[:MAX_MEMBERSHIPS] if memberships[row, i] >= MIN_MEMBERSHIP] or [int(order[0])]
        theme_weights, discipline_weights = raw["themes"][row], raw["disciplines"][row]
        researchers.append({
            "key": key,
            "name": names[key],
            "name_variants": identities.get(key, {}).get("name_variants") or [names[key]],
            "grouping_evidence": identities.get(key, {}).get("evidence") or [],
            "affiliations": [{"affiliation": name, "years": sorted(years)} for name, years in
                             sorted(affiliations[key].items(), key=lambda item: (-max(item[1]), -len(item[1]), item[0]))][:4],
            "paper_count": len(groups[key]),
            "clusters": [{"id": clusters[i]["id"], "membership": round(float(memberships[row, i]), 3)} for i in chosen],
            "interdisciplinarity": round(0.6 * _entropy(theme_weights) + 0.4 * _entropy(discipline_weights), 3),
            "themes": _top(theme_labels, theme_weights, 5),
            "subtopics": _top(subtopic_labels, raw["subtopics"][row], 5),
            "discipline_mix": {label: round(float(value), 3) for label, value in zip(discipline_labels, discipline_weights, strict=True)},
            "x": round(float(layout[row, 0]), 4),
            "y": round(float(layout[row, 1]), 4),
            "similar": [{"key": keys[i], "similarity": round(score, 3)} for i, score in neighbours[row]],
        })
    method = (f"researcher embedding = weighted blocks {BLOCK_WEIGHTS} (text: TF-IDF + TruncatedSVD {TEXT_DIMENSIONS}d); "
              f"spherical KMeans k={len(centroids)} (cosine silhouette {silhouette if silhouette is None else round(silhouette, 3)}); soft memberships via "
              f"softmax(cos/{MEMBERSHIP_TEMPERATURE}) >= {MIN_MEMBERSHIP}; random_state=42")
    return {"method": method, "clusters": clusters, "researchers": researchers}
