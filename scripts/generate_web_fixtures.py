"""Generate browser regression data from the existing Python scoring engine."""
from __future__ import annotations

import argparse
import json
import random
from dataclasses import asdict
from pathlib import Path

from core.config import DEFAULT_WEIGHTS
from core.models import ReferencePaper
from core.ranking import rank_papers
from graph.local_citation_graph import build_local_graph

DESTINATION = Path(__file__).resolve().parents[1] / "web/tests/fixtures/python-ranking.json"


def fixtures():
    rng = random.Random(90210)
    cases = []
    for case in range(12):
        papers = []
        for i in range(1 if case == 0 else 12):
            def optional(value):
                return None if rng.random() < .3 else value
            papers.append(ReferencePaper(
                title=f"Paper {case}-{i}",
                openalex_id=optional(f"W{i}"),
                referenced_works=[f"W{j}" for j in range(12) if rng.random() < .17],
                citation_count=optional(rng.choice([0, 5, 5, 100])),
                fwci=optional(rng.choice([0., .5, .5, 2.])),
                citation_percentile=optional(rng.random()),
                semantic_similarity=optional(rng.uniform(-1,1)),
                is_influential_citation=rng.choice([None, False, True]),
                author_h_index_median=optional(rng.randrange(25)),
                author_h_index_max=optional(rng.randrange(50)),
                source_h_index=optional(rng.randrange(70)),
                source_2yr_mean_citedness=optional(rng.random()*10),
            ))
        before = [{key: value for key, value in asdict(p).items() if value is not None and value != [] and value != {} and value != ""} for p in papers]
        build_local_graph(papers)
        rank_papers(papers, DEFAULT_WEIGHTS)
        result_fields = {
            "title", "priority_score", "evidence_coverage", "local_pagerank", "local_in_degree", "local_connectivity",
            "field_impact_score", "local_network_score", "semantic_relevance_score", "influential_citation_score",
            "author_impact_score", "source_impact_score",
        }
        cases.append({"input":before,"expected":[{key:value for key,value in asdict(p).items() if key in result_fields} for p in papers]})
    return cases


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    # Stabilize insignificant platform-dependent floating point differences.
    def stable(value):
        if isinstance(value, float):
            return round(value, 12)
        if isinstance(value, list):
            return [stable(item) for item in value]
        if isinstance(value, dict):
            return {key:stable(item) for key,item in value.items()}
        return value
    data = json.dumps(stable(fixtures()), ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if json.loads(DESTINATION.read_text(encoding="utf-8")) != json.loads(data):
            raise SystemExit("Python ranking fixtures changed. Regenerate and review browser parity.")
        print("Python/browser scoring fixtures are current.")
    else:
        DESTINATION.parent.mkdir(parents=True, exist_ok=True)
        DESTINATION.write_text(data,encoding="utf-8")
        print(f"Wrote {DESTINATION}")


if __name__ == "__main__":
    main()
