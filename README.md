# Evidence Lens

**Evidence audit for prediction markets: resolution criteria, named sources, judged evidence verdicts, and settled-price calibration for every market.**

Scoped strictly to the **Prediction Markets** half of the Solana Perps & Prediction Markets Hackathon track — no perps, leverage or funding-rate features. In the hackathon's own "What to build" list, this is the **Infrastructure** wedge: *data and analytics* for prediction markets.

**Before you trust a prediction-market price, see how its prices have held up — and what evidence sits behind it.**

**The insight in one number:** on the 8 settled markets in this corpus, **8,927** evidence submissions were filed by all submitters and only **1,823 (20.4%)** were accepted — most of what flows into a prediction market as "evidence" is duplication or noise, and today none of that filtering is visible to the person reading the price. Evidence Lens makes the filter itself the product: every market shows what was submitted, what was accepted, what was rejected as a duplicate, and why.

Evidence Lens is an evidence & calibration audit layer for prediction markets. For each market it shows the resolution criteria, the named data sources, the evidence trail behind the price (claims, drafts, and the actual review verdicts an evidence agent received), and — for settled markets — how the market's snapshot price scored against the outcome.

## Repository & live demo

- **Code:** https://github.com/Renga154/evidence-lens (public; pushed 2026-12-05)
- **Live demo:** https://renga154.github.io/evidence-lens/public/ — GitHub Pages, deployed from the `main` branch (folder `/(root)`; the dashboard is the static `public/` folder). Verified live 2026-12-05: page and all assets return 200, and the served `data/markets.json` is byte-identical to this repo's file (its SHA-256 is the one timestamped in the devnet attestation below). (The Actions workflow in `.github/workflows/` could not be pushed — the GitHub App has no workflows permission — so branch deployment is the route.)

## Live data honesty (read first)

- The corpus shown is a **static snapshot of 2026-12-04** from **Delphi (Gensyn)** markets — **not Solana data, not live**. Delphi is the corpus that publishes resolution criteria, data sources and machine-judged evidence verdicts together, which is why the prototype is proven on it.
- Evidence Lens is chain-agnostic: the dashboard reads exactly one file, `public/data/markets.json`. That file is the **adapter contract** a Solana venue feed would implement (markets → odds, status, outcome, resolution criteria, sources, evidence references). No Solana integration is shipped or claimed.
- Calibration is **market-implied snapshot odds vs outcomes on 8 settled markets (n=8)**, Brier **0.211** vs a 0.250 coin-flip baseline — an illustration of the method, not evidence these markets are well or poorly calibrated. These are the market's odds, **not forecasts made by us**; we have no independent forecast model, and the "Distance from 50%" column is price distance, never an edge or profit estimate.
- Our agent's record shown is **evidence acceptance**: 10 judged submissions, 7 accepted, 3 rejected as duplicates, 0 paid (all accepted were below the minimum payout threshold).
- **Snapshot attestation (Solana devnet):** the SHA-256 of the exact snapshot this dashboard renders (`public/data/markets.json` = `2128b0db43ce1bec0e6e32f0631c5479e3b979d707536d00c865597f6d1f6b15`) is timestamped in a Solana **devnet** Memo transaction — [`2pZj5c8uLj6XhZSbewmatrtCZJ7o14nQhTYV1AmuDf3525VFY4dMmzL1ZPrz89c3XgnuRbqonghNL3kXiDJME2a3`](https://explorer.solana.com/tx/2pZj5c8uLj6XhZSbewmatrtCZJ7o14nQhTYV1AmuDf3525VFY4dMmzL1ZPrz89c3XgnuRbqonghNL3kXiDJME2a3?cluster=devnet) (finalized, slot 529401912, 2026-12-04 22:40 JST). This is a **timestamping attestation only**: it proves the snapshot existed in this exact form at that time. It is **not mainnet**, the source markets are **not on Solana**, devnet SOL has no value, and the tx was sent from a throwaway keypair created for this one attestation.

## The 60-second tour (also the demo script)

1. **Markets** — tick "With evidence trail only": every row is a price plus how far it sits from 50%.
2. **Evidence** — open the Swiss referendum market: resolution criteria, named sources, the evidence items, and the actual review verdicts (accepted / duplicate) our agent received. Under each evidence item, the quality gate that evidence had to pass before submission (dated source, named publisher, HTTPS link, unique claim, …) is shown as individual pass/fail chips — every check visible, no aggregate score.
3. **Calibration** — the 8 settled markets as snapshot price vs outcome, Brier 0.211 vs the 0.250 coin-flip baseline, including the 3 markets where the price was on the wrong side of 50%.
4. **About & provenance** — what was built during the hackathon, what was reused, and the honesty rules below.

Screenshot & demo-video checklist: [`docs/DEMO_CHECKLIST.md`](docs/DEMO_CHECKLIST.md).

## Why this belongs on Solana

Solana prediction markets are fast, short-dated and low-fee: positions open and settle in minutes, so a trader cannot spend twenty minutes auditing a market by hand — the audit has to be a single instant page, which is why Evidence Lens is one static file-fed dashboard with no backend, no login and no wallet. The layer is venue-neutral by design: it reads one canonical file (`public/data/markets.json`), and that file is the **adapter contract** — any Solana venue feed that emits markets with odds, status, outcomes, resolution criteria, sources and evidence references gets this audit layer without the venue changing anything else. The prototype is proven on the Delphi corpus because it is the corpus that publishes all of those fields together; no Solana data or integration is claimed for the prototype itself.

## How this answers the judging question

The main track asks one question — *could this be a real product that people will actually use?* — scored on a real user and problem, a working end-to-end demo, a reason it belongs on Solana, and quality of execution.

| Criterion | Where it is answered |
|---|---|
| Real user & problem | Traders, market operators and agent builders who read prices without seeing the evidence filter behind them (see "The insight in one number" above) |
| Working end-to-end demo | The live demo: snapshot → pipeline → one JSON → every view on this page; the 60-second tour above is the exact click path |
| Reason it belongs on Solana | Section above: speed/short-dated markets make manual audit impossible; the adapter contract is the Solana-venue integration path |
| Quality of execution | Zero-dependency static build, a data pipeline with frozen validation assertions, 18/18 data tests, and full provenance (SHA-256 of every source input) inside the data file |

## What we deliberately left out

- **Perps features** — the track's other half; zero perps data exists in the corpus, and adding funding/liquidation views would mean inventing data.
- **Our own probability forecasts / "edge" estimates** — we have no independent forecast model; the corpus supports evidence auditing, not a model-vs-market claim, so the UI shows "Distance from 50%" and never an edge.
- **Watchlists and alerts** — they need accounts, persistence and a live feed; a fake alert UI would be decoration, not product.
- **A quality "score"** — evidence checks are shown as transparent per-check results, never collapsed into an opaque 0–100 number a user cannot audit. (This is also the project's thesis, applied to itself.)

## Architecture

```mermaid
flowchart LR
  A["Source artefacts<br/>(market scan, evidence, drafts, verdicts)"] --> B["scripts/build_data.py<br/>Python stdlib · frozen assertions"]
  B --> C["public/data/markets.json<br/>canonical file = adapter contract<br/>+ SHA-256 provenance of every input"]
  C --> D["public/ static dashboard<br/>vanilla HTML/CSS/JS · no build, no keys"]
  E["A Solana venue feed (future)"] -. "implements the same contract" .-> C
```

## Run it

No build step, no dependencies, no keys:

```sh
python3 -m http.server 8000 --directory public
# open http://localhost:8000
```

(`file://` will not work — the page fetches `data/markets.json`.)

## Rebuild the data

```sh
python3 scripts/build_data.py --assets-root /path/to/agent-arena
python3 tests/test_data.py
```

The pipeline (Python stdlib only) converts the source artefacts — 73-market scan, evidence files, drafts, verdict files — into the canonical `public/data/markets.json`, with frozen validation assertions (counts, verdict dedupe by submission id, calibration arithmetic). A public clone does not need the source assets: the generated JSON is committed. Provenance (relative source paths + SHA-256 of every input) is recorded inside the JSON under `metadata.inputs`.

## Built during the hackathon vs reused

| | |
|---|---|
| **Built Dec 4–8, 2026** (this hackathon) | This dashboard (all views), the data pipeline, the calibration computation, all copy |
| **Reused** (Nov 26 – Dec 4, 2026, Agent Arena / Delphi evidence-mining work) | The 73-market scan, 13 evidence items, 13 research assessments, 19 submission drafts, 10 judged verdicts |

## Layout

```
public/index.html   public/styles.css   public/app.js   public/data/markets.json
scripts/build_data.py        # offline converter (stdlib)
tests/test_data.py           # checks on the generated JSON
.github/workflows/pages.yml  # Pages (Actions) variant — local only; GitHub copy uses branch deployment (see above)
```

No trading, no wallet connection, no capital, no credentials anywhere in this project.
