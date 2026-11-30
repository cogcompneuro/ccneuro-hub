from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from .deduplicate import merge_papers
from .enrich import enrich_discovery
from .http import CachedHttpClient
from .identity import resolve_identities
from .models import Paper
from .sources.ccn_direct import ARCHIVES, coverage_totals, scrape_archives


def write_json(papers: list[Paper], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps([p.to_dict() for p in papers], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def merge_existing_years(path: Path, incoming: list[Paper], years: set[int]) -> list[Paper]:
    if not path.exists():
        return incoming
    existing = [Paper.from_dict(value) for value in json.loads(path.read_text(encoding="utf-8"))]
    return [paper for paper in existing if paper.year not in years] + incoming


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect papers from the official CCN archives into normalized JSON")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--no-abstracts", action="store_true", help="Leave abstracts out (and skip the 2017 PDFs they come from)")
    parser.add_argument("--years", nargs="*", type=int, help="CCN archive years to update (default: every implemented year)")
    parser.add_argument("--cache-dir", type=Path, default=Path("data/cache/ccn"), help="Raw response cache (Git-ignored)")
    parser.add_argument("--coverage-report", type=Path, help="Write machine-readable per-year scrape coverage")
    parser.add_argument("--metadata-only", action="store_true", help="Skip paper detail/PDF requests")
    parser.add_argument("--refresh", action="store_true", help="Ignore cached HTTP responses")
    parser.add_argument("--strict", action="store_true", help="Fail instead of retaining listing metadata when a detail request fails")
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--delay", type=float, default=0.2, help="Minimum delay between requests in seconds")
    parser.add_argument("--enrich-discovery", action="store_true", help="Add transparent inferred topics and a deterministic 2D projection")
    parser.add_argument("--no-projection", action="store_true", help="With --enrich-discovery, assign topics without scikit-learn projection")
    parser.add_argument("--researcher-output", type=Path, help="With --enrich-discovery, write researcher embeddings/clusters JSON")
    parser.add_argument("--merge-existing", action="store_true", help="Keep years not selected from an existing output file")
    args = parser.parse_args()
    if args.researcher_output and not args.enrich_discovery:
        parser.error("--researcher-output requires --enrich-discovery")
    agent = os.getenv("CCN_HUB_USER_AGENT", "ccn-hub/0.1 (research metadata client)")
    years = args.years or list(ARCHIVES)
    unknown = sorted(set(years) - set(ARCHIVES))
    if unknown: parser.error(f"No archive adapter for: {', '.join(map(str, unknown))}")
    if args.merge_existing and not args.years:
        parser.error("--merge-existing requires explicit --years")
    client = CachedHttpClient(args.cache_dir, agent, delay_seconds=args.delay, refresh=args.refresh)
    report = scrape_archives(years, client, include_unlicensed_abstracts=not args.no_abstracts,
                             metadata_only=args.metadata_only, workers=args.workers, strict=args.strict)
    coverage = {"years": report.coverage, "totals": coverage_totals(report), "warnings": report.warnings}
    papers = merge_papers(report.papers)
    if args.merge_existing:
        papers = merge_existing_years(args.output, papers, set(args.years))
        papers = merge_papers(papers)
    identities = resolve_identities(papers)
    projection_method = None
    if args.enrich_discovery:
        projection_method = enrich_discovery(papers, projection=not args.no_projection)
    write_json(papers, args.output)
    researcher_method = None
    if args.researcher_output:
        from .researchers import build_researcher_profiles
        profiles = build_researcher_profiles(papers, identities)
        researcher_method = profiles["method"]
        args.researcher_output.parent.mkdir(parents=True, exist_ok=True)
        args.researcher_output.write_text(json.dumps(profiles, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    if args.coverage_report and coverage is not None:
        args.coverage_report.parent.mkdir(parents=True, exist_ok=True)
        args.coverage_report.write_text(json.dumps({**coverage, "projection_method": projection_method}, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"papers": len(papers), "output": str(args.output), "coverage": coverage, "projection_method": projection_method, "researcher_method": researcher_method}))


if __name__ == "__main__": main()

