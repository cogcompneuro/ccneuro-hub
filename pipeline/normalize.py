from __future__ import annotations

import re
import unicodedata
from hashlib import sha256
from uuid import UUID, uuid5

NAMESPACE = UUID("fd3118f1-22ab-4ab4-a721-b8b44406a3e5")


def clean(value: str | None) -> str:
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", value or "")).strip()


def normalized(value: str | None) -> str:
    text = clean(value).casefold()
    return re.sub(r"[^\w]+", " ", text, flags=re.UNICODE).strip()


def normalize_doi(value: str | None) -> str | None:
    if not value:
        return None
    doi = clean(value).lower()
    doi = re.sub(r"^(https?://(dx\.)?doi\.org/|doi:\s*)", "", doi)
    return doi or None


def stable_id(source: str, record_id: str) -> str:
    return str(uuid5(NAMESPACE, f"{source}:{record_id}"))


def checksum(raw: bytes) -> str:
    return sha256(raw).hexdigest()

