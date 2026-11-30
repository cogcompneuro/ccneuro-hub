from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass, field
from functools import lru_cache

from .models import Paper, Tag
from .normalize import clean
from .taxonomy import (AI, CCN_DISCIPLINE_AREAS, CCN_TOPIC_AREAS, DISCIPLINES, SUBTOPICS, TAXONOMY_VERSION, THEMES,
                       UNCLASSIFIED)

# Evidence weights per field and the maximum counted repeats of one phrase.
TITLE_WEIGHT, KEYWORD_WEIGHT, ABSTRACT_WEIGHT = 3.0, 3.0, 1.0
TITLE_CAP, KEYWORD_CAP, ABSTRACT_CAP = 2, 2, 3
THEME_MIN_SCORE = 2.0       # one abstract mention is not enough for a theme
SUBTOPIC_MIN_SCORE = 2.0
SECONDARY_RELATIVE = 0.4    # secondary themes need this share of the strongest theme
MAX_SECONDARY, MAX_TERTIARY = 2, 4
DISCIPLINE_AREA_BONUS = 6.0
# In CCN work, deep networks are usually the modelling tool rather than the
# research domain, so the domain theme leads unless AI clearly dominates.
PRIMARY_RANK_FACTOR = {AI: 0.6}

# Papers without a topic area borrow themes from their most similar CCN-labeled papers.
NEIGHBOR_COUNT = 15
NEIGHBOR_WEIGHT = 1.0       # relative to the top-normalized rule score
NEIGHBOR_MIN_SHARE = 0.2    # a theme needs this share of the neighbour vote to qualify on votes alone
NEIGHBOR_SECONDARY_RELATIVE = 0.5

RANK_PRIMARY, RANK_SECONDARY, RANK_TERTIARY = "primary", "secondary", "tertiary"
SOURCE_TOPIC_AREA = "ccn_topic_area"
SOURCE_KEYWORDS, SOURCE_TEXT, SOURCE_SIMILAR = "author_keywords", "text_rules", "similar_papers"

# (theme -> vote share, number of contributing labeled neighbours)
NeighborVotes = tuple[dict[str, float], int]


def normalize_text(value: str) -> str:
    return re.sub(r"[\s\-_/]+", " ", clean(value).casefold())


def area_key(value: str) -> str:
    return re.sub(r"[^\w]+", " ", clean(value).casefold().replace("&", " and ")).strip()


@lru_cache(maxsize=None)
def _pattern(phrase: str) -> re.Pattern[str]:
    text = normalize_text(phrase)
    body = re.escape(text[:-1]) + r"\w*" if text.endswith("*") else re.escape(text) + r"(?:s|es)?"
    return re.compile(rf"(?<!\w){body}(?!\w)")


@dataclass
class Evidence:
    points: float = 0.0
    keyword_points: float = 0.0
    phrases: Counter[str] = field(default_factory=Counter)

    def phrase_list(self, limit: int = 5) -> list[str]:
        return [phrase for phrase, _ in self.phrases.most_common(limit)]


def _fields(paper: Paper, areas: set[str]) -> list[tuple[str, float, int, bool]]:
    # The CCN topic area is appended to keywords by the archive adapter; it is
    # handled structurally, so exclude it from free-text keyword evidence.
    keywords = [item for item in paper.keywords if area_key(item) not in areas]
    return [
        (normalize_text(paper.title), TITLE_WEIGHT, TITLE_CAP, False),
        (normalize_text(" | ".join(keywords)), KEYWORD_WEIGHT, KEYWORD_CAP, True),
        (normalize_text(paper.abstract or ""), ABSTRACT_WEIGHT, ABSTRACT_CAP, False),
    ]


def score_rules(rules: dict[str, tuple[str, ...]], fields: list[tuple[str, float, int, bool]]) -> dict[str, Evidence]:
    scores: dict[str, Evidence] = {}
    for label, phrases in rules.items():
        evidence = Evidence()
        for phrase in phrases:
            pattern, literal = _pattern(phrase), normalize_text(phrase).rstrip("*")
            for text, weight, cap, is_keyword in fields:
                hits = min(len(pattern.findall(text)), cap) if literal in text else 0
                if hits:
                    evidence.points += weight * hits
                    evidence.keyword_points += weight * hits if is_keyword else 0
                    evidence.phrases[phrase.rstrip("*")] += hits
        if evidence.points:
            scores[label] = evidence
    return scores


def _confidence(points: float, total: float) -> float:
    """Heuristic 0-1 ranking value: share of evidence, saturating with volume."""
    return round((points / total) * (1 - math.exp(-points / 4)), 3) if total else 0.0


def _text_source(evidence: Evidence) -> str:
    return SOURCE_KEYWORDS if evidence.keyword_points * 2 >= evidence.points else SOURCE_TEXT


def _topic_areas(paper: Paper) -> list[str]:
    areas = dict.fromkeys(clean(str(source.field_annotations.get("topic_area") or "")) for source in paper.sources)
    return [area for area in areas if area]


def _candidates(paper: Paper) -> tuple[list[str], str | None, str | None, list[str]]:
    """Return (candidate themes, candidate source, evidence note, discipline areas)."""
    disciplines: list[str] = []
    for area in _topic_areas(paper):
        key = area_key(area)
        if key in CCN_DISCIPLINE_AREAS:
            disciplines.append(CCN_DISCIPLINE_AREAS[key])
        elif key in CCN_TOPIC_AREAS:
            return list(CCN_TOPIC_AREAS[key]), SOURCE_TOPIC_AREA, f"CCN topic area: {area}", disciplines
        else:
            # Unmapped (e.g. a new year's) area: fall back to rules over its name.
            ranked = sorted(score_rules(THEMES, [(normalize_text(area), 1.0, 1, False)]).items(), key=lambda item: -item[1].points)
            if ranked:
                return [label for label, _ in ranked], SOURCE_TOPIC_AREA, f"CCN topic area (unmapped): {area}", disciplines
    return [], None, None, disciplines


def _discipline_mix(fields: list[tuple[str, float, int, bool]], disciplines: list[str]) -> dict[str, float]:
    points = {label: evidence.points for label, evidence in score_rules(DISCIPLINES, fields).items()}
    for discipline in disciplines:
        points[discipline] = points.get(discipline, 0.0) + DISCIPLINE_AREA_BONUS
    total = sum(points.values())
    return {label: round(points.get(label, 0.0) / total, 3) for label in DISCIPLINES} if total else {}


def _neighbor_tags(themes: dict[str, Evidence], votes: NeighborVotes, total: float, strongest: float) -> list[Tag]:
    shares, count = votes
    top_vote = max(shares.values(), default=0.0)
    rule_part = {label: evidence.points / strongest * PRIMARY_RANK_FACTOR.get(label, 1.0) for label, evidence in themes.items()} if strongest else {}
    vote_part = {label: NEIGHBOR_WEIGHT * share / top_vote for label, share in shares.items()} if top_vote else {}
    eligible = [label for label in set(rule_part) | set(vote_part)
                if (label in themes and themes[label].points >= THEME_MIN_SCORE) or shares.get(label, 0.0) >= NEIGHBOR_MIN_SHARE]
    combined = {label: rule_part.get(label, 0.0) + vote_part.get(label, 0.0) for label in eligible}
    order = sorted(combined, key=lambda label: (-combined[label], label))
    tags: list[Tag] = []
    for label in order:
        if tags and (len(tags) > MAX_SECONDARY or combined[label] < NEIGHBOR_SECONDARY_RELATIVE * combined[order[0]]):
            break
        evidence = themes.get(label, Evidence())
        source = SOURCE_SIMILAR if vote_part.get(label, 0.0) >= rule_part.get(label, 0.0) else _text_source(evidence)
        score = round(0.5 * shares.get(label, 0.0) + 0.5 * _confidence(evidence.points, total), 3)
        notes = [f"Similar to {count} CCN-labeled papers"] if source == SOURCE_SIMILAR else []
        tags.append(Tag(label, "theme", RANK_SECONDARY if tags else RANK_PRIMARY, source, score, evidence=[*notes, *evidence.phrase_list(4)]))
    return tags


def tag_paper(paper: Paper, votes: NeighborVotes | None = None) -> tuple[list[Tag], dict[str, float]]:
    areas = {area_key(area) for area in _topic_areas(paper)}
    fields = _fields(paper, areas)
    themes = score_rules(THEMES, fields)
    total = sum(evidence.points for evidence in themes.values())
    strongest = max((evidence.points for evidence in themes.values()), default=0.0)
    candidates, candidate_source, note, disciplines = _candidates(paper)

    def points(label: str) -> float:
        return themes[label].points if label in themes else 0.0

    tags: list[Tag] = []
    if candidates:
        # The area's core theme leads unless the text clearly favours another listed theme.
        primary = candidates[0]
        challenger = max(candidates[1:], key=points, default=None)
        if challenger and points(challenger) >= THEME_MIN_SCORE and points(challenger) >= 2 * max(points(primary), 1.0):
            primary = challenger
        base = 0.95 if candidate_source == SOURCE_TOPIC_AREA else 0.7
        tags.append(Tag(primary, "theme", RANK_PRIMARY, candidate_source, base, evidence=[note, *themes.get(primary, Evidence()).phrase_list(4)]))
        for label in candidates:
            if label != primary and points(label) >= THEME_MIN_SCORE and len(tags) <= MAX_SECONDARY:
                score = round(base * 0.6 + 0.3 * _confidence(points(label), total), 3)
                tags.append(Tag(label, "theme", RANK_SECONDARY, candidate_source, score, evidence=[note, *themes[label].phrase_list(4)]))
    elif votes and votes[0]:
        tags = _neighbor_tags(themes, votes, total, strongest)
    ranked = sorted(themes.items(), key=lambda item: (-item[1].points * PRIMARY_RANK_FACTOR.get(item[0], 1.0), item[0]))
    for label, evidence in ranked if not (votes and votes[0] and not candidates) else []:
        if any(tag.label == label for tag in tags) or evidence.points < THEME_MIN_SCORE:
            continue
        if not tags:
            tags.append(Tag(label, "theme", RANK_PRIMARY, _text_source(evidence), _confidence(evidence.points, total), evidence=evidence.phrase_list()))
        elif len(tags) <= MAX_SECONDARY and evidence.points >= SECONDARY_RELATIVE * strongest:
            tags.append(Tag(label, "theme", RANK_SECONDARY, _text_source(evidence), _confidence(evidence.points, total), evidence=evidence.phrase_list()))
    if not tags:
        tags.append(Tag(UNCLASSIFIED, "theme", RANK_PRIMARY, SOURCE_TEXT, 0.0))

    subtopic_rules = {label: phrases for label, (_, phrases) in SUBTOPICS.items()}
    subtopics = score_rules(subtopic_rules, fields)
    subtotal = sum(evidence.points for evidence in subtopics.values())
    assigned = {tag.label for tag in tags}
    # Subtopics under an assigned theme rank first; others still surface cross-cutting work.
    ordered = sorted(subtopics.items(), key=lambda item: (SUBTOPICS[item[0]][0] not in assigned, -item[1].points, item[0]))
    for label, evidence in [item for item in ordered if item[1].points >= SUBTOPIC_MIN_SCORE][:MAX_TERTIARY]:
        tags.append(Tag(label, "subtopic", RANK_TERTIARY, _text_source(evidence), _confidence(evidence.points, subtotal),
                        parent=SUBTOPICS[label][0], evidence=evidence.phrase_list()))
    return tags, _discipline_mix(fields, disciplines)


def labeled_themes(papers: list[Paper]) -> dict[int, tuple[str, ...]]:
    """Papers whose official CCN topic area maps to themes: index -> candidate themes (core first)."""
    labeled = {}
    for index, paper in enumerate(papers):
        candidates, source, _, _ = _candidates(paper)
        if candidates and source == SOURCE_TOPIC_AREA:
            labeled[index] = tuple(candidates)
    return labeled


def _text_matrix(papers: list[Paper]):
    """L2-normalized TF-IDF rows over title (x2), abstract and author keywords; None without scikit-learn."""
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer
    except ImportError:
        return None
    texts = []
    for paper in papers:
        areas = {area_key(area) for area in _topic_areas(paper)}
        keywords = [item for item in paper.keywords if area_key(item) not in areas]
        texts.append(" ".join([paper.title, paper.title, paper.abstract or "", " ".join(keywords)]))
    try:
        return TfidfVectorizer(max_features=20000, min_df=2 if len(papers) >= 50 else 1, max_df=0.8, ngram_range=(1, 2),
                               stop_words="english", sublinear_tf=True).fit_transform(texts)
    except ValueError:  # empty vocabulary
        return None


RELATED_COUNT, RELATED_MIN_SIMILARITY = 5, 0.08


def assign_related_papers(papers: list[Paper]) -> None:
    """Nearest papers by text similarity, for "related papers" on paper pages."""
    matrix = _text_matrix(papers)
    if matrix is None:
        return
    import numpy as np
    for start in range(0, len(papers), 512):
        similarity = (matrix[start:start + 512] @ matrix.T).toarray()
        for offset, row in enumerate(similarity):
            row[start + offset] = 0.0
            nearest = np.argsort(-row)[:RELATED_COUNT]
            papers[start + offset].related_papers = [{"id": papers[i].id, "score": round(float(row[i]), 3)}
                                                     for i in nearest if row[i] >= RELATED_MIN_SIMILARITY]


def neighbor_votes(papers: list[Paper], targets: list[int], labeled: dict[int, tuple[str, ...]]) -> dict[int, NeighborVotes]:
    """Similarity-weighted theme votes from the nearest labeled papers (a target never votes for itself)."""
    if not targets or len(labeled) < NEIGHBOR_COUNT:
        return {}
    matrix = _text_matrix(papers)
    if matrix is None:
        return {}
    import numpy as np
    labeled_rows = sorted(labeled)
    position = {row: index for index, row in enumerate(labeled_rows)}
    result: dict[int, NeighborVotes] = {}
    for start in range(0, len(targets), 512):
        chunk = targets[start:start + 512]
        similarity = (matrix[chunk] @ matrix[labeled_rows].T).toarray()
        for offset, target in enumerate(chunk):
            row = similarity[offset]
            if target in position:
                row[position[target]] = 0.0
            shares: dict[str, float] = {}
            nearest = [index for index in np.argsort(-row)[:NEIGHBOR_COUNT] if row[index] > 0]
            for index in nearest:
                for rank, label in enumerate(labeled[labeled_rows[index]]):
                    shares[label] = shares.get(label, 0.0) + float(row[index]) * (1.0 if rank == 0 else 0.5)
            total = sum(shares.values())
            if total:
                result[target] = ({label: round(value / total, 3) for label, value in shares.items()}, len(nearest))
    return result


def assign_tags(papers: list[Paper], *, propagate: bool = True) -> None:
    labeled = labeled_themes(papers) if propagate else {}
    targets = [index for index, paper in enumerate(papers) if index not in labeled and not _candidates(paper)[0]]
    votes = neighbor_votes(papers, targets, labeled)
    for index, paper in enumerate(papers):
        paper.tags, paper.discipline_mix = tag_paper(paper, votes.get(index))
        paper.inferred_topics = [tag.label for tag in paper.tags if tag.level == "theme" and tag.label != UNCLASSIFIED]


assign_inferred_topics = assign_tags


def project_papers(papers: list[Paper]) -> str:
    """Deterministic TF-IDF/SVD projection. Returns the method label."""
    if len(papers) < 3:
        for index, paper in enumerate(papers):
            angle = index * (2 * math.pi / max(1, len(papers)))
            paper.projection_x, paper.projection_y = math.cos(angle), math.sin(angle)
        return "circular fallback"
    try:
        from sklearn.decomposition import TruncatedSVD
        from sklearn.feature_extraction.text import TfidfVectorizer
    except ImportError as exc:
        raise RuntimeError("Discovery projection requires: pip install -e './pipeline[discovery]'") from exc
    texts = [" ".join([paper.title, paper.title, paper.abstract or "", " ".join(paper.keywords), " ".join(paper.inferred_topics)]) for paper in papers]
    matrix = TfidfVectorizer(max_features=8000, min_df=2, max_df=0.96, ngram_range=(1, 2), stop_words="english", sublinear_tf=True).fit_transform(texts)
    component_count = 3 if min(matrix.shape) > 3 else 2
    raw_coordinates = TruncatedSVD(n_components=component_count, random_state=42).fit_transform(matrix)
    # The first latent component mostly tracks corpus-wide vocabulary/document
    # length; use the next two when available so topical separation dominates.
    coordinates = raw_coordinates[:, 1:3] if component_count == 3 else raw_coordinates[:, :2]
    coordinates = coordinates - coordinates.mean(axis=0)
    scales = [max(float(abs(coordinates[:, axis]).max()), 1e-9) for axis in range(2)]
    for paper, point in zip(papers, coordinates, strict=True):
        paper.projection_x = float(point[0]) / scales[0]
        paper.projection_y = float(point[1]) / scales[1]
    return "weighted title/abstract/keyword TF-IDF + centered deterministic TruncatedSVD topical components (random_state=42)"


def enrich_discovery(papers: list[Paper], *, projection: bool = True) -> str:
    assign_tags(papers)
    assign_related_papers(papers)
    method = f"{TAXONOMY_VERSION} tags"
    return f"{method}; {project_papers(papers)}" if projection else method
