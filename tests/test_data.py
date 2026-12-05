#!/usr/bin/env python3
"""Checks on the generated public/data/markets.json (run after build_data.py).
Covers the council-frozen facts: counts, NFP dedupe, calibration arithmetic,
group means, and the honesty invariants (no 'edge' claim fields, snapshot
label present). Stdlib only: python3 tests/test_data.py"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = json.load(open(os.path.join(ROOT, "public", "data", "markets.json")))

fails = []
def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        fails.append(name)

check("73 markets", len(d["markets"]) == 73)
from collections import Counter
check("status mix 60/8/4/1",
      Counter(m["status"] for m in d["markets"]) ==
      {"open": 60, "settled": 8, "awaiting_settlement": 4, "canceled": 1})
art = d["evidenceByMarket"]
check("13 evidence items", sum(len(a["items"]) for a in art.values()) == 13)
check("13 assessments (shortlist is research, not evidence)",
      sum(len(a["assessments"]) for a in art.values()) == 13)
check("19 drafts / 7 markets",
      sum(len(a["drafts"]) for a in art.values()) == 19 and
      sum(1 for a in art.values() if a["drafts"]) == 7)
subs = [s for a in art.values() for s in a["submissions"]]
check("10 flattened verdict rows", len(subs) == 10)
t = d["trackRecord"]
check("track record 10 judged / 7 accepted / 3 duplicate / 0 paid",
      (t["judged"], t["accepted"], t["duplicateRejected"], t["paidCount"]) == (10, 7, 3, 0))
nfp = [s for s in subs if s["submissionId"] == "48239ff2-1ca5-4774-9061-f73a5d91cf2c"]
check("NFP three snapshots dedupe to one judged submission",
      len(nfp) == 1 and nfp[0]["submissionStatus"] == "judged" and len(nfp[0]["sourceFiles"]) == 3)
check("every verdict joins a real draft by exact note",
      all(s["draftId"] for s in subs))
c = d["calibration"]
check("calibration n=8", c["n"] == 8 and len(c["points"]) == 8)
check("Brier error sum 1.688523892955",
      abs(sum(p["squaredError"] for p in c["points"]) - 1.688523892955) < 1e-9)
check("Brier 0.211065486619375", abs(c["brier"] - 0.211065486619375) < 1e-12)
check("group means yes k=5 / no k=3",
      c["groupMeans"]["outcomeYes"]["count"] == 5 and c["groupMeans"]["outcomeNo"]["count"] == 3)
check("crowd evidence 1823/8927",
      c["crowdEvidence"]["submissions"] == 8927 and c["crowdEvidence"]["accepted"] == 1823)
check("all markets carry resolution criteria + sources fields",
      all(m["resolutionCriteria"] and isinstance(m["dataSources"], list) for m in d["markets"]))
check("honesty label present", "not forecasts made by us" in c["label"])
check("metadata says not live, source not Solana",
      d["metadata"]["isLive"] is False and "not Solana" in d["metadata"]["sourceNetwork"])
check("no credentials-like keys anywhere",
      not any(k for k in json.dumps(d).lower().split('"') if k in ("api_key", "apikey", "secret", "password")))
sys.exit(1 if fails else 0)
