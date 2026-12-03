from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class Author:
    name: str
    researcher_id: str | None = None
    affiliation: str | None = None
    # Evidence-based grouping of name variants; never a verified identity.
    provisional_researcher_id: str | None = None


@dataclass
class Source:
    name: str
    record_id: str
    url: str
    retrieved_at: str
    raw_checksum: str
    parser_version: str
    license_notes: str = "unknown"
    raw_payload_path: str | None = None
    field_annotations: dict[str, Any] = field(default_factory=dict)


@dataclass
class Tag:
    """A discovery tag. rank is primary|secondary|tertiary, level is theme|subtopic."""
    label: str
    level: str
    rank: str
    source: str
    score: float
    parent: str | None = None
    evidence: list[str] = field(default_factory=list)


@dataclass
class Paper:
    id: str
    title: str
    year: int
    track: str = "unknown"
    abstract: str | None = None
    doi: str | None = None
    canonical_url: str | None = None
    pdf_url: str | None = None
    abstract_reuse_status: str = "unknown"
    authors: list[Author] = field(default_factory=list)
    sources: list[Source] = field(default_factory=list)
    keywords: list[str] = field(default_factory=list)
    inferred_topics: list[str] = field(default_factory=list)
    tags: list[Tag] = field(default_factory=list)
    discipline_mix: dict[str, float] = field(default_factory=dict)
    related_papers: list[dict[str, Any]] = field(default_factory=list)
    poster_number: str | None = None
    paper_format: str | None = None   # proceedings | extended_abstract, where the official page says (2025 on)
    full_text_url: str | None = None  # a proceedings paper's full text (OpenReview), as the official page links it
    projection_x: float | None = None
    projection_y: float | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, value: dict[str, Any]) -> "Paper":
        fields = {key: item for key, item in value.items() if key not in {"authors", "sources", "tags"}}
        return cls(
            **fields,
            authors=[Author(**author) for author in value.get("authors", [])],
            sources=[Source(**source) for source in value.get("sources", [])],
            tags=[Tag(**tag) for tag in value.get("tags", [])],
        )


@dataclass
class Talk:
    """A keynote, tutorial or talk from an official CCN meeting page."""
    id: str
    year: int
    kind: str  # keynote | tutorial | event | contributed: which section of a meeting's talks it belongs to
    title: str | None
    speakers: list[Author] = field(default_factory=list)
    format: str | None = None            # the format's name as CCN gave it that year ("Keynote & Fireside Chat", "Community Event")
    session: str | None = None
    page_url: str | None = None          # official CCN page describing the talk
    recording_url: str | None = None     # direct recording link published by CCN (or matched via the YouTube API)
    recording_host: str | None = None    # youtube | panopto | ccn (the event's own CCN page, which shows the recording)
    video_url: str | None = None         # the video a CCN page shows, where recording_url is that page (for its thumbnail)
    recording_source: str | None = None  # ccn_site | youtube_api
    playlist_url: str | None = None      # official recordings playlist for the meeting
    recording_scope: str | None = None   # talk | session (one recording of a whole contributed-talk session)
    paper_ref: str | None = None         # archive record id of the talk's paper, where the official page links it ("2022:1297")
    paper_id: str | None = None          # the matching paper in the normalized dataset
    source_url: str = ""
    retrieved_at: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, value: dict[str, Any]) -> "Talk":
        fields = {key: item for key, item in value.items() if key != "speakers"}
        return cls(**fields, speakers=[Author(**author) for author in value.get("speakers", [])])



@dataclass
class Gac:
    """A Generative Adversarial Collaboration, as listed on the official CCN GAC site."""
    id: str
    year: int
    title: str
    team: list[Author] = field(default_factory=list)
    summary: str | None = None             # abstract or short description published on the GAC site
    kickoff: str | None = None             # when and where the kickoff workshop ran, as the site states it
    page_url: str | None = None            # the GAC's own page on the official site
    proposal_url: str | None = None
    recording_url: str | None = None
    recording_host: str | None = None      # youtube | panopto
    paper_url: str | None = None           # position paper
    paper_status: str = "awaiting"         # published | preprint | awaiting
    commentary_url: str | None = None
    tags: list[Tag] = field(default_factory=list)
    source_url: str = ""
    retrieved_at: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)
