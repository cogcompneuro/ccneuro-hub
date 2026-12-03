#!/usr/bin/env bash
# Rebuilds every data file the site reads (apps/web/src/data) from the official CCN sites.
# Extra arguments go to the paper collector, e.g. `--years 2026 --merge-existing` or `--refresh`.
set -euo pipefail

repository_root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repository_root"

data=apps/web/src/data
cache=data/cache/ccn

python3 -m pipeline.ingest \
  --output "$data/papers.json" \
  --coverage-report data/coverage.json \
  --cache-dir "$cache" \
  --enrich-discovery \
  --researcher-output "$data/researchers.json" \
  "$@"

python3 -m pipeline.researcher_map --papers "$data/papers.json" --output "$data/researcher-map.json"
python3 -m pipeline.paper_map --papers "$data/papers.json" --output "$data/paper-map.json"

# GACs first: their recorded workshops are left out of talks.
python3 -m pipeline.gacs --output "$data/gacs.json" --papers "$data/papers.json" --cache-dir "$cache"
python3 -m pipeline.talks --output "$data/talks.json" --papers "$data/papers.json" --gacs "$data/gacs.json" --cache-dir "$cache"

python3 -m pipeline.audit --input "$data/papers.json"
python3 -m pipeline.evaluate_tags --input "$data/papers.json"
