# Demo & screenshot checklist — Evidence Lens

Why this exists: in online-judged hackathons the recorded demo is usually the first thing a judge sees and can decide shortlisting (Colosseum, "Perfecting Your Hackathon Submission", 2025-05-08); ~88% of winning Colosseum submissions were recorded video rather than decks (Superteam Balkan count of 139 winning submissions). This portal requires only one link minimum — we submit all three: live demo, repo, video.

## Before recording

- [ ] Deploy first; record against the **live URL**, not localhost.
- [ ] Open the dashboard and let it fully load before pressing record (no loading spinners on camera).
- [ ] Pre-select the Swiss referendum market in the Evidence picker (the market with items, drafts and verdicts).
- [ ] Browser zoom 110–125% so table numbers are legible in a small player.
- [ ] Script read aloud once; target **≤2 minutes total** (portal pitch-video cap is 3 min; shorter wins attention).

## 90-second demo script (narrate before each click)

| Time | Screen | Say (approx.) |
|---|---|---|
| 0:00–0:10 | Dashboard already loaded, stats strip visible | "Evidence Lens is an evidence audit for prediction markets: for every market, the criteria, the sources, the evidence verdicts, and how the price held up." |
| 0:10–0:25 | Stats strip → Markets | "On the settled markets in this corpus, 8,927 evidence submissions were filed and only 20.4% were accepted. Today, a trader reading a price sees none of that filtering." |
| 0:25–0:45 | Tick "With evidence trail only", click the Swiss referendum market | "Here is one market end to end: its resolution criteria, its named sources, the evidence that was submitted — and the actual verdicts, accepted or rejected as duplicates." |
| 0:45–1:05 | Calibration section | "And here is how prices held up: the 8 settled markets, snapshot price against outcome. Brier 0.211 against a 0.250 coin-flip baseline — and we label it honestly: 8 markets, snapshot odds, an illustration of the method, not a track record." |
| 1:05–1:20 | About & provenance | "Everything on this page re-derives from one data file, with the hash of every source input recorded. What was built during the hackathon and what was reused is listed here, separately." |
| 1:20–1:30 | Back to header; live URL + repo URL on screen | "The same file is the adapter contract for a Solana venue feed — that's the next step. Evidence Lens: live demo and code at the links in the submission." |

Rules: product on screen within 10 seconds (no title slide); one happy path only; human narration preferred over AI voiceover (Colosseum-oriented guidance); captions on; cut all waiting time; record in segments if needed.

## Screenshots (for the portal page and README)

- [ ] Hero: full dashboard with stats strip and market table (annotated: callouts on "Distance from 50%" and the evidence-trail filter).
- [ ] Evidence panel open on the Swiss referendum market, verdict badges visible.
- [ ] Calibration dot plot with the honesty label visible in frame (do not crop it out — the label is part of the product).
- [ ] About/provenance section showing the built-vs-reused table.
- [ ] Optional 10–15 s GIF loop: filter tick → market click → verdict badges. Silent fallback for muted first-pass judging.

## Final link check (logged out / incognito — the most common fatal mistake is a link judges can't open)

- [ ] Live demo URL loads with no login.
- [ ] GitHub repo is public and the README renders (mermaid diagram included).
- [ ] Video plays while logged out (unlisted is fine, private is not).
- [ ] Every URL pasted into the portal form is one of these three, character-for-character.
- [ ] Submission states what was built during the hackathon (portal requirement for existing projects).
