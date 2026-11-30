"""Provisional researcher grouping across published name variants.

Credits are first grouped by a folded name form (case, accents, punctuation and
spacing removed), so "Joshua B. Tenenbaum" and "Joshua B Tenenbaum" match.
Distinct forms with the same surname are merged only when the names are
compatible ("Chris"/"Christopher", "M. Frank"/"Michael Frank", a missing middle
initial) AND there is supporting evidence: a shared coauthor, the same published
affiliation, or (for full first names only) similar paper text. Forms with
conflicting middle initials ("Michael J. Frank" vs "Michael C. Frank") are never
merged, including transitively through a less specific form.

Groups are provisional discovery aids: they are stored on
``Author.provisional_researcher_id``, never on the verified ``researcher_id``.
"""

from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from uuid import uuid5

from .models import Paper
from .normalize import NAMESPACE, clean

PARTICLES = {"van", "von", "der", "den", "de", "del", "della", "di", "da", "dos", "das", "du", "la", "le", "ten", "ter", "bin", "al", "el", "st"}
SUFFIXES = {"jr", "sr", "ii", "iii", "iv", "phd", "md"}
NICKNAMES = [
    {"michael", "mike", "mick"}, {"william", "will", "bill", "billy"}, {"robert", "rob", "bob", "robbie", "bobby"},
    {"james", "jim", "jimmy", "jamie"}, {"richard", "rick", "rich", "dick"}, {"katherine", "kate", "katie", "kathy", "catherine", "kathryn"},
    {"elizabeth", "liz", "beth", "lizzie", "eliza"}, {"anthony", "tony"}, {"andrew", "andy", "drew"}, {"steven", "stephen", "steve"},
    {"jennifer", "jen", "jenny"}, {"rebecca", "becky", "becca"}, {"edward", "ed", "ted", "eddie"}, {"john", "jack", "johnny"},
    {"joseph", "joe", "joey"}, {"charles", "charlie", "chuck"}, {"henry", "harry", "hank"}, {"margaret", "meg", "maggie", "peggy"},
    {"alexander", "alex", "sasha", "alexandre", "alejandro", "alessandro"}, {"alexandra", "alex", "sasha", "alexandria"},
    {"mikhail", "misha"}, {"dmitry", "dmitri", "dima"}, {"nathaniel", "nathan", "nate", "nat"}, {"matthew", "matt", "matthias"},
    {"daniel", "dan", "danny"}, {"benjamin", "ben"}, {"samuel", "sam"}, {"thomas", "tom", "tommy"}, {"nicholas", "nick", "nicolas", "nico"},
    {"jonathan", "jon", "jonny"}, {"christopher", "chris"}, {"christina", "chris", "tina", "christine"}, {"joshua", "josh"},
    {"zachary", "zach", "zack"}, {"timothy", "tim"}, {"gregory", "greg"}, {"peter", "pete"}, {"patrick", "pat"}, {"david", "dave"},
    {"kenneth", "ken"}, {"jacob", "jake"}, {"maximilian", "max"}, {"frederick", "fred", "frederik"}, {"susan", "sue", "susanne"},
]
NICKNAME_GROUPS: dict[str, list[int]] = defaultdict(list)
for _index, _group in enumerate(NICKNAMES):
    for _name in _group:
        NICKNAME_GROUPS[_name].append(_index)
STOPWORDS = {"the", "of", "and", "a", "an", "in", "on", "for", "to", "with", "we", "that", "this", "is", "are", "by", "from", "as", "at", "be",
             "our", "which", "these", "how", "can", "using", "into", "their", "it", "its", "or", "not", "both", "between", "was", "were"}
AFFILIATION_STOPWORDS = {"university", "of", "the", "institute", "for", "and", "department", "school", "college", "center", "centre", "de", "la"}
TEXT_SIMILARITY_MIN = 0.4  # text alone is weak evidence; common names need more


def fold(value: str) -> str:
    text = unicodedata.normalize("NFKD", clean(value))
    text = "".join(character for character in text if not unicodedata.combining(character)).casefold()
    return re.sub(r"[^\w\s-]", " ", text).replace("-", " ")


@dataclass(frozen=True)
class NameForm:
    key: str
    first: str
    middles: tuple[str, ...]
    last: str

    @property
    def first_is_initial(self) -> bool:
        return len(self.first) == 1


def parse_name(name: str) -> NameForm | None:
    tokens = [token for token in fold(name).split() if token not in SUFFIXES]
    if len(tokens) < 2:
        return None
    last_start = len(tokens) - 1
    while last_start > 1 and tokens[last_start - 1] in PARTICLES:
        last_start -= 1
    return NameForm(" ".join(tokens), tokens[0], tuple(tokens[1:last_start]), " ".join(tokens[last_start:]))


def _first_names_compatible(left: str, right: str) -> bool:
    if left == right:
        return True
    if len(left) == 1 or len(right) == 1:
        return left[0] == right[0]
    if set(NICKNAME_GROUPS.get(left, ())) & set(NICKNAME_GROUPS.get(right, ())):
        return True
    shorter, longer = sorted((left, right), key=len)
    return len(shorter) >= 3 and longer.startswith(shorter)


def compatible(left: NameForm, right: NameForm) -> bool:
    if left.last != right.last or not _first_names_compatible(left.first, right.first):
        return False
    # Middle names may be missing on one side, but present ones must agree by initial.
    return all(a[0] == b[0] for a, b in zip(left.middles, right.middles))


@dataclass
class _FormStats:
    form: NameForm
    names: Counter[str] = field(default_factory=Counter)
    papers: set[int] = field(default_factory=set)
    coauthors: set[str] = field(default_factory=set)
    affiliations: set[frozenset[str]] = field(default_factory=set)
    words: Counter[str] = field(default_factory=Counter)


def _affiliation_tokens(value: str | None) -> frozenset[str]:
    return frozenset(token for token in fold(value or "").split() if token not in AFFILIATION_STOPWORDS and len(token) > 1)


def _same_affiliation(left: set[frozenset[str]], right: set[frozenset[str]]) -> bool:
    return any(a and b and len(a & b) / len(a | b) >= 0.5 for a in left for b in right)


def _cosine(left: Counter[str], right: Counter[str]) -> float:
    dot = sum(count * right[word] for word, count in left.items() if word in right)
    norm = math.sqrt(sum(v * v for v in left.values())) * math.sqrt(sum(v * v for v in right.values()))
    return dot / norm if norm else 0.0


def _evidence(left: _FormStats, right: _FormStats) -> list[str]:
    reasons = []
    shared = (left.coauthors & right.coauthors) - {left.form.key, right.form.key}
    if shared:
        reasons.append(f"{len(shared)} shared coauthor{'s' if len(shared) > 1 else ''}")
    if _same_affiliation(left.affiliations, right.affiliations):
        reasons.append("same published affiliation")
    if not (left.form.first_is_initial or right.form.first_is_initial):
        similarity = _cosine(left.words, right.words)
        if similarity >= TEXT_SIMILARITY_MIN:
            reasons.append(f"similar paper text ({similarity:.2f})")
    return reasons


def _display_name(names: Counter[str]) -> str:
    # Most frequent published form; ties favour fuller names.
    return max(names, key=lambda name: (names[name], len(parse_name(name).first) if parse_name(name) else 0, len(name)))


def resolve_identities(papers: list[Paper]) -> dict[str, dict[str, object]]:
    """Assign Author.provisional_researcher_id; return {id: {name, name_variants, evidence}}."""
    stats: dict[str, _FormStats] = {}
    credit_forms: list[list[str | None]] = []
    for row, paper in enumerate(papers):
        words = Counter(word for word in fold(f"{paper.title} {paper.abstract or ''}").split() if len(word) > 2 and word not in STOPWORDS)
        keys = []
        for author in paper.authors:
            form = parse_name(author.name)
            key = form.key if form else fold(author.name).strip() or None
            keys.append(key)
            if not key:
                continue
            entry = stats.setdefault(key, _FormStats(form or NameForm(key, key, (), key)))
            entry.names[clean(author.name)] += 1
            entry.papers.add(row)
            entry.words.update(words)
            if author.affiliation:
                entry.affiliations.add(_affiliation_tokens(author.affiliation))
        for key in keys:
            if key:
                stats[key].coauthors.update(other for other in keys if other and other != key)
        credit_forms.append(keys)

    blocks: dict[tuple[str, str], list[str]] = defaultdict(list)
    for key, entry in stats.items():
        blocks[(entry.form.last, entry.form.first[0])].append(key)
    candidates: list[tuple[int, str, str, list[str]]] = []
    for keys in blocks.values():
        for i, left in enumerate(keys):
            for right in keys[i + 1:]:
                if compatible(stats[left].form, stats[right].form) and not stats[left].papers & stats[right].papers:
                    reasons = _evidence(stats[left], stats[right])
                    if reasons:
                        candidates.append((len(reasons), left, right, reasons))

    parent = {key: key for key in stats}
    members = {key: [key] for key in stats}
    group_papers = {key: set(entry.papers) for key, entry in stats.items()}
    evidence: dict[str, list[str]] = defaultdict(list)

    def find(key: str) -> str:
        while parent[key] != key:
            parent[key] = parent[parent[key]]
            key = parent[key]
        return key

    for _, left, right, reasons in sorted(candidates, key=lambda item: (-item[0], item[1], item[2])):
        a, b = find(left), find(right)
        if a == b or group_papers[a] & group_papers[b]:
            continue
        if not all(compatible(stats[x].form, stats[y].form) for x in members[a] for y in members[b]):
            continue
        parent[b] = a
        members[a].extend(members.pop(b))
        group_papers[a] |= group_papers.pop(b)
        evidence[a].extend([*evidence.pop(b, []), f"{stats[left].names.most_common(1)[0][0]} ~ {stats[right].names.most_common(1)[0][0]}: {', '.join(reasons)}"])

    groups: dict[str, dict[str, object]] = {}
    root_ids: dict[str, str] = {}
    for root, keys in members.items():
        names = Counter()
        for key in keys:
            names.update(stats[key].names)
        display = _display_name(names)
        researcher_id = str(uuid5(NAMESPACE, "provisional-researcher:" + "|".join(sorted(keys))))
        root_ids[root] = researcher_id
        groups[researcher_id] = {"name": display, "name_variants": sorted(names, key=lambda name: (-names[name], name)),
                                 "evidence": evidence.get(root, [])}
    for paper, keys in zip(papers, credit_forms, strict=True):
        for author, key in zip(paper.authors, keys, strict=True):
            author.provisional_researcher_id = root_ids[find(key)] if key else None
    return groups
