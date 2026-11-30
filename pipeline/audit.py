from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

from .normalize import normalize_doi, normalized


def audit(records: list[dict]) -> dict:
    sources = Counter(s["name"] for p in records for s in p.get("sources", []))
    years = Counter(str(p.get("year")) for p in records)
    dois = Counter(normalize_doi(p.get("doi")) for p in records if normalize_doi(p.get("doi")))
    title_year = Counter((p.get("year"), normalized(p.get("title"))) for p in records if normalized(p.get("title")))
    source_ids = Counter((s.get("name"), s.get("record_id")) for p in records for s in p.get("sources", []))
    source_rows = [source for paper in records for source in paper.get("sources", [])]
    return {
        "paper_count": len(records),
        "researcher_credit_count": sum(len(p.get("authors", [])) for p in records),
        "by_year": dict(sorted(years.items())),
        "by_source": dict(sorted(sources.items())),
        "missing_abstract": sum(not p.get("abstract") for p in records),
        "missing_doi": sum(not p.get("doi") for p in records),
        "missing_authors": sum(not p.get("authors") for p in records),
        "missing_source": sum(not p.get("sources") for p in records),
        "duplicate_doi_groups": sum(count > 1 for count in dois.values()),
        "duplicate_title_year_groups": sum(count > 1 for count in title_year.values()),
        "duplicate_source_identity_groups": sum(count > 1 for count in source_ids.values()),
        "invalid_source_urls": sum(urlparse(str(source.get("url") or "")).scheme not in {"http", "https"} for source in source_rows),
        "missing_source_checksums": sum(not source.get("raw_checksum") for source in source_rows),
        "rights_unverified_abstracts": sum(bool(p.get("abstract")) and p.get("abstract_reuse_status") in {"unknown", "source-public-rights-unverified", "local-preview-rights-unverified"} for p in records),
        "unresolved_author_credits": sum(not a.get("researcher_id") for p in records for a in p.get("authors", [])),
    }


def main() -> None:
    parser = argparse.ArgumentParser(); parser.add_argument("--input", type=Path, required=True)
    args = parser.parse_args(); report = audit(json.loads(args.input.read_text(encoding="utf-8")))
    print(json.dumps(report, indent=2))


if __name__ == "__main__": main()

