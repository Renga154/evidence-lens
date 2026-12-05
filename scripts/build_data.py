#!/usr/bin/env python3
"""Evidence Lens data pipeline.

Converts the Agent Arena (Delphi evidence-mining) assets into ONE canonical
dashboard JSON at public/data/markets.json. Offline, stdlib only.

Design (Council #1, 2026-12-04, Codex camp contract v1):
- Authoritative markets: logs/market_scan_2026-12-04/markets_raw.json only.
- Evidence claims come from an explicit manifest (below); the wave-2 shortlist
  is RESEARCH ASSESSMENTS, never evidence claims.
- Verdicts dedupe by submission id (terminal 'judged' beats 'queued').
- Verdict -> draft join is by exact note text (trimmed). No fuzzy matching.
- Allowlisted public fields only; provenance uses relative paths + sha256.
- Validation assertions are frozen snapshot facts, not adapter limits.
"""
import argparse
import glob
import hashlib
import json
import os
import sys
import tempfile

SNAPSHOT_DATE = "2026-12-04"

# Explicit evidence manifest: file -> market address it belongs to.
# Filename-stem files map to their own stem; the two named files map by hand.
EVIDENCE_MANIFEST = {
    "0x94dbba7c9b44b788a701602ab6d919ff7b7fc38a.json": "0x94dbba7c9b44b788a701602ab6d919ff7b7fc38a",
    "0x55224cfb33522244ac64f969e5a38a5d4413fc23.json": "0x55224cfb33522244ac64f969e5a38a5d4413fc23",
    "swiss_round2_candidates.json": "0x94dbba7c9b44b788a701602ab6d919ff7b7fc38a",
    "japan_gdp_mof_update.json": "0x55224cfb33522244ac64f969e5a38a5d4413fc23",
}
SHORTLIST_FILE = "wave2_market_shortlist.json"


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--assets-root", required=True,
                    help="Path to the agent-arena assets directory")
    ap.add_argument("--out", default=None,
                    help="Output path (default: <project>/public/data/markets.json)")
    args = ap.parse_args()
    A = os.path.abspath(args.assets_root)
    project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_path = args.out or os.path.join(project_root, "public", "data", "markets.json")

    inputs = []  # provenance: relative path + sha256

    def track(rel):
        inputs.append({"path": rel, "sha256": sha256_of(os.path.join(A, rel))})

    # ---- 1. Markets (authoritative scan) -----------------------------------
    scan_rel = "logs/market_scan_2026-12-04/markets_raw.json"
    track(scan_rel)
    raw_markets = load_json(os.path.join(A, scan_rel))
    markets = {}
    for m in raw_markets:
        addr = m["address"].lower()
        assert addr not in markets, f"duplicate market address {addr}"
        yes = float(m["odds"]["yes"])
        settled = None
        if m.get("settled"):
            s = m["settled"]
            settled = {
                "outcome": s["outcome"],
                "submissions": int(s["submissions"]),
                "accepted": int(s["accepted"]),
                "judgementPaid": str(s["judgementPaid"]),
                "settlementPaid": str(s["settlementPaid"]),
            }
        markets[addr] = {
            "address": addr,
            "question": m["question"],
            "delphiUrl": m.get("delphiUrl"),
            "category": m.get("category"),
            "categoryLabel": m.get("categoryLabel"),
            "marketTier": m.get("marketTier"),
            "wave": m.get("wave"),
            "status": m["status"],
            "odds": {"yes": yes, "no": float(m["odds"]["no"])},
            "closesAt": m.get("closesAt"),
            "evidenceCutoffAt": m.get("evidenceCutoffAt"),
            "listedAt": m.get("listedAt"),
            "pots": {"judgement": str(m["pots"]["judgement"]),
                     "settlement": str(m["pots"]["settlement"])},
            "potsRemaining": ({"judgement": str(m["potsRemaining"]["judgement"]),
                               "settlement": str(m["potsRemaining"]["settlement"])}
                              if m.get("potsRemaining") else None),
            "evidenceOpen": bool(m.get("evidenceOpen")),
            "resolutionCriteria": m.get("resolutionCriteria"),
            "dataSources": m.get("dataSources") or [],
            "settled": settled,
            "distanceFrom50": abs(yes - 0.5),
            "oddsInContestableBand": 0.20 <= yes <= 0.80,
            "contestableOpenMarket": m["status"] == "open" and 0.20 <= yes <= 0.80,
        }

    # ---- 2. Evidence claims + assessments ----------------------------------
    artifacts = {addr: {"items": [], "assessments": [], "drafts": [], "submissions": []}
                 for addr in markets}
    for fname, addr in sorted(EVIDENCE_MANIFEST.items()):
        rel = f"evidence/{fname}"
        track(rel)
        rows = load_json(os.path.join(A, rel))
        assert addr in artifacts, f"manifest market not in scan: {addr}"
        for i, r in enumerate(rows):
            artifacts[addr]["items"].append({
                "id": f"{rel}#{i + 1}",
                "marketAddress": addr,
                "sourceFile": rel,
                "sourceIndex": i,
                "claim": r.get("claim"),
                "direction": r.get("direction"),
                "publisher": r.get("publisher"),
                "sourceDate": r.get("source_date"),
                "url": r.get("url"),
                "why": r.get("why"),
                "verification": r.get("verification"),
            })
    rel = f"evidence/{SHORTLIST_FILE}"
    track(rel)
    for i, r in enumerate(load_json(os.path.join(A, rel))):
        addr = r["market"].lower()
        assert addr in artifacts, f"shortlist market not in scan: {addr}"
        artifacts[addr]["assessments"].append({
            "id": f"{rel}#{i + 1}",
            "marketAddress": addr,
            "sourceFile": rel,
            "sourceIndex": i,
            "question": r.get("question"),
            "yesPriceAtResearch": r.get("yes_price"),
            "evidenceCutoffUtc": r.get("evidence_cutoff_utc"),
            "evidenceCutoffJst": r.get("evidence_cutoff_jst"),
            "closesAtUtc": r.get("closes_at_utc"),
            "wave2Status": r.get("wave2_status"),
            "assessment": r.get("assessment"),
        })

    # ---- 3. Drafts ----------------------------------------------------------
    drafts_by_note = {}
    draft_files = sorted(glob.glob(os.path.join(A, "drafts", "*.json")))
    for path in draft_files:
        rel = os.path.relpath(path, A)
        track(rel)
        d = load_json(path)
        addr = d["market"].lower()
        assert addr in artifacts, f"draft market not in scan: {addr}"
        draft = {
            "id": os.path.basename(path),
            "marketAddress": addr,
            "marketQuestion": d.get("market_question"),
            "note": d.get("note"),
            "links": d.get("links") or [],
            "files": d.get("files") or [],
            "evidenceCutoffAt": d.get("evidence_cutoff_at"),
            "draftedAt": d.get("drafted_at"),
            "mode": d.get("mode"),
            "supersedes": d.get("supersedes"),
            "submissionIds": [],
        }
        artifacts[addr]["drafts"].append(draft)
        drafts_by_note.setdefault((addr, (d.get("note") or "").strip()), draft)
    for addr in artifacts:
        artifacts[addr]["drafts"].sort(key=lambda x: (x["draftedAt"] or "", x["id"]))

    # ---- 4. Verdicts (dedupe by submission id) ------------------------------
    by_id = {}
    verdict_files = sorted(glob.glob(os.path.join(A, "logs", "submit_*", "verdict*.json")))
    for path in verdict_files:
        rel = os.path.relpath(path, A)
        track(rel)
        rec = load_json(path)
        sid = rec["id"]
        cur = by_id.get(sid)
        rank = 1 if rec.get("status") == "judged" else 0
        if cur is None or rank > cur["_rank"]:
            by_id[sid] = {"_rank": rank, "rec": rec, "sourceFiles": [rel]}
        else:
            cur["sourceFiles"].append(rel)

    judged = accepted = duplicate = other_rej = pending = paid = below_min = 0
    zero_pay_counts = {}
    bounty_total = 0
    for sid, entry in sorted(by_id.items()):
        rec = entry["rec"]
        is_judged = rec.get("status") == "judged"
        if not is_judged:
            pending += 1
        for m in rec.get("markets", []):
            addr = m["marketAddress"].lower()
            assert addr in artifacts, f"verdict market not in scan: {addr}"
            draft = drafts_by_note.get((addr, (rec.get("note") or "").strip()))
            sub = {
                "submissionId": sid,
                "marketAddress": addr,
                "createdAt": rec.get("createdAt"),
                "submissionStatus": rec.get("status"),
                "status": m.get("status"),
                "verdict": m.get("verdict"),
                "reason": m.get("reason"),
                "note": rec.get("note"),
                "links": rec.get("links") or [],
                "bounty": m.get("bounty"),
                "settlementUpTo": m.get("settlementUpTo"),
                "zeroPayReason": m.get("zeroPayReason"),
                "draftId": draft["id"] if draft else None,
                "sourceFiles": entry["sourceFiles"],
            }
            artifacts[addr]["submissions"].append(sub)
            if draft:
                draft["submissionIds"].append(sid)
            if is_judged:
                if m.get("status") == "accepted":
                    accepted += 1
                    amt = (m.get("bounty") or {}).get("amount")
                    if amt not in (None, "0", 0):
                        paid += 1
                        bounty_total += int(amt)
                    if m.get("zeroPayReason") == "below_minimum":
                        below_min += 1
                elif m.get("verdict") == "duplicate":
                    duplicate += 1
                else:
                    other_rej += 1
                if m.get("zeroPayReason"):
                    z = m["zeroPayReason"]
                    zero_pay_counts[z] = zero_pay_counts.get(z, 0) + 1
        if is_judged:
            judged += 1

    # Evidence <-> draft shared-URL references (a reference relation only).
    for addr, art in artifacts.items():
        for draft in art["drafts"]:
            refs = []
            urls = set(draft["links"])
            for item in art["items"]:
                if item["url"] and item["url"] in urls:
                    refs.append({"evidenceId": item["id"], "association": "shared_url"})
            draft["evidenceReferences"] = refs

    # ---- 5. Calibration ------------------------------------------------------
    points = []
    for addr, m in sorted(markets.items()):
        if m["settled"]:
            p = m["odds"]["yes"]
            o = 1 if m["settled"]["outcome"] == "yes" else 0
            points.append({
                "marketAddress": addr,
                "question": m["question"],
                "probabilityYes": p,
                "outcome": m["settled"]["outcome"],
                "outcomeValue": o,
                "squaredError": (p - o) ** 2,
                "probabilityObservedAt": None,  # scan gives a date, not a time
            })
    err_sum = sum(pt["squaredError"] for pt in points)
    brier = err_sum / len(points) if points else None
    yes_group = [pt["probabilityYes"] for pt in points if pt["outcomeValue"] == 1]
    no_group = [pt["probabilityYes"] for pt in points if pt["outcomeValue"] == 0]
    crowd_sub = sum(m["settled"]["submissions"] for m in markets.values() if m["settled"])
    crowd_acc = sum(m["settled"]["accepted"] for m in markets.values() if m["settled"])

    dashboard = {
        "schemaVersion": 1,
        "metadata": {
            "source": "delphi",
            "sourceNetwork": "Gensyn (not Solana)",
            "snapshotDate": SNAPSHOT_DATE,
            "snapshotAt": None,
            "evaluationDate": SNAPSHOT_DATE,
            "isLive": False,
            "inputs": inputs,
            "limitations": [
                "Static snapshot of 2026-12-04; not live data.",
                "Calibration uses market-implied snapshot odds on 8 settled markets (n=8); illustrative only.",
                "The agent track record measures evidence acceptance, not forecasting accuracy.",
                "'Distance from 50%' is price distance, not a model-vs-market edge; no independent forecast model exists in the source data.",
            ],
        },
        "markets": [markets[a] for a in sorted(markets)],
        "evidenceByMarket": artifacts,
        "calibration": {
            "n": len(points),
            "brier": brier,
            "baselineCoinflip": 0.25,
            "label": ("Market-implied calibration - 8 settled markets, snapshot of 2026-12-04. "
                      "Brier score 0.211 (lower is better; a constant 50% guess scores 0.250). "
                      "Each point is a market's Yes price at the time of our Dec 4 snapshot, not its "
                      "final price, scored against how it resolved. With only 8 markets this is an "
                      "illustration of the method, not evidence that these markets are well or poorly "
                      "calibrated. These are the market's odds, not forecasts made by us."),
            "points": points,
            "groupMeans": {
                "outcomeYes": {"count": len(yes_group),
                               "meanProbabilityYes": sum(yes_group) / len(yes_group) if yes_group else None},
                "outcomeNo": {"count": len(no_group),
                              "meanProbabilityYes": sum(no_group) / len(no_group) if no_group else None},
            },
            "crowdEvidence": {"submissions": crowd_sub, "accepted": crowd_acc,
                              "acceptanceRate": crowd_acc / crowd_sub if crowd_sub else None},
        },
        "trackRecord": {
            "label": "Evidence submission outcomes",
            "aggregationUnit": "unique submission id",
            "uniqueSubmissions": len(by_id),
            "judged": judged,
            "accepted": accepted,
            "duplicateRejected": duplicate,
            "otherRejected": other_rej,
            "pending": pending,
            "acceptanceRate": accepted / judged if judged else None,
            "paidCount": paid,
            "acceptedBelowMinimum": below_min,
            "bountyAmountTotal": str(bounty_total),
            "zeroPayReasonCounts": zero_pay_counts,
        },
    }

    # ---- Validation gates (frozen snapshot facts) ----------------------------
    from collections import Counter
    statuses = Counter(m["status"] for m in markets.values())
    n_items = sum(len(a["items"]) for a in artifacts.values())
    n_assess = sum(len(a["assessments"]) for a in artifacts.values())
    n_drafts = sum(len(a["drafts"]) for a in artifacts.values())
    n_draft_markets = sum(1 for a in artifacts.values() if a["drafts"])
    assert len(markets) == 73, len(markets)
    assert statuses == {"open": 60, "settled": 8, "awaiting_settlement": 4, "canceled": 1}, statuses
    assert n_items == 13, n_items
    assert n_assess == 13, n_assess
    assert n_drafts == 19 and n_draft_markets == 7, (n_drafts, n_draft_markets)
    assert judged == 10 and accepted == 7 and duplicate == 3, (judged, accepted, duplicate)
    assert other_rej == 0 and pending == 0 and paid == 0 and below_min == 7
    assert len(points) == 8 and abs(err_sum - 1.688523892955) < 1e-9, err_sum
    assert crowd_sub == 8927 and crowd_acc == 1823, (crowd_sub, crowd_acc)
    for m in markets.values():
        assert abs(m["odds"]["yes"] + m["odds"]["no"] - 1.0) < 1e-6

    # ---- Atomic write ---------------------------------------------------------
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(out_path), suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(dashboard, f, ensure_ascii=False, indent=1)
    os.replace(tmp, out_path)
    print(f"OK: wrote {out_path}")
    print(f"markets=73 items={n_items} assessments={n_assess} drafts={n_drafts} "
          f"judged={judged} accepted={accepted} duplicate={duplicate} paid={paid} "
          f"brier={brier:.6f} crowd={crowd_acc}/{crowd_sub}")


if __name__ == "__main__":
    sys.exit(main())
