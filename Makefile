.PHONY: test audit evaluate-tags data web-install web-dev web-build

test:
	python3 -m unittest discover -s pipeline/tests -v

audit:
	python3 -m pipeline.audit --input apps/web/src/data/papers.json

evaluate-tags:
	python3 -m pipeline.evaluate_tags --input apps/web/src/data/papers.json

data:
	./scripts/update-data.sh

web-install:
	cd apps/web && npm install

web-dev:
	cd apps/web && npm run dev

web-build:
	cd apps/web && npm run build
