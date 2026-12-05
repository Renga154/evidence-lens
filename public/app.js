"use strict";
/* Evidence Lens — vanilla JS, renders only from data/markets.json.
   All stored text is inserted with textContent (no innerHTML for data). */
const $ = (s, r) => (r || document).querySelector(s);
let DATA = null;
let selected = null;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}
function pct(x, digits) { return (x * 100).toFixed(digits === undefined ? 1 : digits) + "%"; }
function fmtDate(s) { return s ? s.slice(0, 10) : "—"; }
function artefactCount(addr) {
  const a = DATA.evidenceByMarket[addr];
  return a.items.length + a.assessments.length + a.drafts.length + a.submissions.length;
}

/* Tier 2.1 — evidence-quality checks, ported from the pre-submission review
   gate (agent-arena/src/review.py). Computed client-side from the same
   fields the gate reads, so the frozen data file — and its devnet
   attestation — stay untouched. Every check renders as its own chip
   (pass / warn / fail); there is deliberately no aggregate score
   (council #1 amendment: transparent chips, never an opaque 0–100). */
let CLAIM_FREQ = null;
function claimFreq() {
  if (CLAIM_FREQ) return CLAIM_FREQ;
  CLAIM_FREQ = new Map();
  for (const a of Object.values(DATA.evidenceByMarket))
    for (const it of a.items) {
      const k = (it.claim || "").trim().toLowerCase();
      CLAIM_FREQ.set(k, (CLAIM_FREQ.get(k) || 0) + 1);
    }
  return CLAIM_FREQ;
}
function evidenceChecks(it) {
  const snap = DATA.metadata.snapshotDate; /* frozen reference date, not "today" */
  const parsed = it.sourceDate ? Date.parse(it.sourceDate) : NaN;
  return [
    ["Dated source", it.sourceDate ? "pass" : "fail"],
    ["Date valid, not after the " + snap + " snapshot",
      it.sourceDate && !isNaN(parsed) && it.sourceDate <= snap ? "pass" : "fail"],
    ["Publisher named", it.publisher ? "pass" : "fail"],
    ["HTTPS source link", it.url && it.url.startsWith("https://") ? "pass" : "fail"],
    ["Claim detail (≥30 chars)", (it.claim || "").length >= 30 ? "pass" : "warn"],
    ["Unique claim (not a duplicate)",
      claimFreq().get((it.claim || "").trim().toLowerCase()) <= 1 ? "pass" : "fail"],
    ["Direction stated", it.direction ? "pass" : "fail"],
    ["Rationale recorded", it.why ? "pass" : "fail"],
  ];
}

async function main() {
  const res = await fetch("data/markets.json");
  DATA = await res.json();
  renderStats(); renderFilters(); renderMarkets(); renderTrackStrip();
  buildEvidencePicker(); renderCalibration(); renderAbout();
  const first = DATA.markets.find(m => artefactCount(m.address) > 0) || DATA.markets[0];
  selectMarket(first.address, false);
}

function renderStats() {
  const c = DATA.calibration, t = DATA.trackRecord;
  const settled = DATA.markets.filter(m => m.status === "settled").length;
  const stats = [
    [String(DATA.markets.length), "markets in the Dec 4 snapshot"],
    [String(settled), "settled markets with real outcomes"],
    [c.brier.toFixed(3), "market-implied Brier (n=8, snapshot odds)"],
    [t.accepted + " / " + t.judged, "our evidence submissions accepted"],
    [pct(c.crowdEvidence.acceptanceRate), "crowd evidence acceptance on settled markets"],
  ];
  const box = $("#stats");
  for (const [num, lbl] of stats) {
    const d = el("div", "stat");
    d.append(el("div", "num", num), el("div", "lbl", lbl));
    box.append(d);
  }
}

function renderFilters() {
  const cats = [...new Set(DATA.markets.map(m => m.categoryLabel || m.category))].sort();
  const sel = $("#f-category");
  for (const c of cats) { const o = el("option", null, c); o.value = c; sel.append(o); }
  for (const id of ["#q", "#f-category", "#f-status", "#f-trail"])
    $(id).addEventListener("input", renderMarkets);
}

function renderMarkets() {
  const q = $("#q").value.trim().toLowerCase();
  const cat = $("#f-category").value, st = $("#f-status").value, trail = $("#f-trail").checked;
  const rows = DATA.markets.filter(m =>
    (!q || m.question.toLowerCase().includes(q)) &&
    (!cat || (m.categoryLabel || m.category) === cat) &&
    (!st || m.status === st) &&
    (!trail || artefactCount(m.address) > 0));
  $("#market-count").textContent = "— showing " + rows.length + " of " + DATA.markets.length;
  const tbody = $("#market-table tbody");
  tbody.textContent = "";
  for (const m of rows) {
    const tr = document.createElement("tr");
    if (m.address === selected) tr.className = "selected";
    tr.addEventListener("click", () => selectMarket(m.address, true));
    const qd = el("td"); qd.append(el("span", null, m.question));
    if (m.delphiUrl) { const a = el("a", null, " ↗"); a.href = m.delphiUrl; a.target = "_blank"; a.rel = "noopener"; qd.append(a); }
    tr.append(qd);
    tr.append(el("td", null, m.categoryLabel || m.category || "—"));
    tr.append(el("td", null, pct(m.odds.yes)));
    const dist = el("td");
    dist.append(el("span", null, pct(m.distanceFrom50) + " away"));
    const bar = el("div", "distbar"); const fill = document.createElement("i");
    const w = Math.min(50, m.distanceFrom50 * 100);
    if (m.odds.yes >= 0.5) { fill.style.left = "50%"; fill.style.width = w + "%"; }
    else { fill.style.left = (50 - w) + "%"; fill.style.width = w + "%"; }
    bar.append(fill); dist.append(bar); tr.append(dist);
    const stb = el("td"); const b = el("span", "badge " + m.status, m.status.replace(/_/g, " "));
    stb.append(b); tr.append(stb);
    tr.append(el("td", null, fmtDate(m.evidenceCutoffAt)));
    tr.append(el("td", null, artefactCount(m.address) ? String(artefactCount(m.address)) : "—"));
    tbody.append(tr);
  }
}

function renderTrackStrip() {
  const t = DATA.trackRecord;
  const box = $("#track-strip");
  box.append(el("div", "big",
    "Evidence submission outcomes: " + t.judged + " judged · " + t.accepted +
    " accepted · " + t.duplicateRejected + " rejected as duplicates · " + t.paidCount + " paid"));
  box.append(el("div", "note",
    "All accepted submissions were below the minimum payout threshold (below_minimum). " +
    "This measures how often our evidence was accepted as new information — not forecasting accuracy. " +
    "For scale: across the 8 settled markets, all submitters together had " +
    DATA.calibration.crowdEvidence.accepted.toLocaleString() + " of " +
    DATA.calibration.crowdEvidence.submissions.toLocaleString() + " evidence submissions accepted (" +
    pct(DATA.calibration.crowdEvidence.acceptanceRate) + "). Standing lesson: headline official " +
    "releases get duplicated within hours — primary-source nuance is what gets accepted."));
}

function buildEvidencePicker() {
  const sel = $("#evidence-market");
  const withArt = DATA.markets.filter(m => artefactCount(m.address) > 0);
  const rest = DATA.markets.filter(m => artefactCount(m.address) === 0);
  for (const m of [...withArt, ...rest]) {
    const o = el("option", null, (artefactCount(m.address) ? "★ " : "") + m.question);
    o.value = m.address; sel.append(o);
  }
  sel.addEventListener("change", () => selectMarket(sel.value, false));
}

function selectMarket(addr, scroll) {
  selected = addr;
  $("#evidence-market").value = addr;
  renderMarketsSelectionOnly();
  const m = DATA.markets.find(x => x.address === addr);
  const a = DATA.evidenceByMarket[addr];
  const box = $("#evidence-detail");
  box.textContent = "";
  const card = el("div", "card");
  card.append(el("h3", null, m.question));
  const kv = el("p", "kv",
    "Status: " + m.status + " · Yes " + pct(m.odds.yes) + " / No " + pct(m.odds.no) +
    " · Closes " + fmtDate(m.closesAt) + " · Evidence cutoff " + fmtDate(m.evidenceCutoffAt) +
    (m.settled ? " · Outcome: " + m.settled.outcome.toUpperCase() : ""));
  card.append(kv);
  card.append(el("h3", null, "How this market resolves"));
  card.append(el("p", null, m.resolutionCriteria || "No resolution criteria in the snapshot."));
  card.append(el("h3", null, "Named data sources"));
  if (m.dataSources.length) {
    const ul = document.createElement("ul");
    for (const s of m.dataSources) ul.append(el("li", null, s));
    card.append(ul);
  } else card.append(el("p", "note", "None listed in the snapshot."));

  if (a.items.length) {
    card.append(el("h3", null, "Evidence items (" + a.items.length + ")"));
    card.append(el("p", "note",
      "Quality gate: the chips under each item are the same checks our agent's own review gate " +
      "(review.py) ran before any of this evidence was submitted — shown one by one, exactly as " +
      "they come out. There is no total score; a check that fails would stay red here."));
    for (const it of a.items) {
      const d = el("div", "item");
      d.append(el("div", null, it.claim));
      const meta = el("div", "meta",
        [it.publisher, it.sourceDate, it.direction].filter(Boolean).join(" · "));
      if (it.url) { const link = el("a", null, " source"); link.href = it.url; link.target = "_blank"; link.rel = "noopener"; meta.append(link); }
      d.append(meta);
      if (it.why) d.append(el("div", "meta", "Why it matters: " + it.why));
      const checks = el("div", "checks");
      for (const [label, state] of evidenceChecks(it))
        checks.append(el("span", "chk " + state,
          (state === "pass" ? "✓ " : state === "warn" ? "! " : "✗ ") + label));
      d.append(checks);
      card.append(d);
    }
  }
  if (a.assessments.length) {
    card.append(el("h3", null, "Research assessments (" + a.assessments.length + ")"));
    card.append(el("p", "note", "Internal shortlist notes from market selection — research, not submitted evidence."));
    for (const r of a.assessments) {
      const d = el("div", "item");
      d.append(el("div", null, r.assessment));
      d.append(el("div", "meta", "Researched at Yes " + (r.yesPriceAtResearch != null ? pct(r.yesPriceAtResearch) : "—") + " · " + (r.wave2Status || "")));
      card.append(d);
    }
  }
  if (a.drafts.length) {
    card.append(el("h3", null, "Submission drafts (" + a.drafts.length + " versions)"));
    for (const dr of a.drafts) {
      const det = document.createElement("details");
      const sum = el("summary", null, dr.id + " · " + fmtDate(dr.draftedAt) + " · mode: " + (dr.mode || "—") +
        (dr.submissionIds.length ? " · submitted" : ""));
      det.append(sum);
      const pre = el("pre", "note-text", dr.note || "");
      det.append(pre);
      if (dr.links.length) {
        const p = el("p", "meta");
        dr.links.forEach((u, i) => { const link = el("a", null, "link " + (i + 1)); link.href = u; link.target = "_blank"; link.rel = "noopener"; p.append(link, document.createTextNode(" ")); });
        det.append(p);
      }
      card.append(det);
    }
  }
  if (a.submissions.length) {
    card.append(el("h3", null, "Review verdicts (" + a.submissions.length + ")"));
    for (const s of a.submissions) {
      const d = el("div", "item");
      const v = el("span", s.verdict === "accepted" ? "verdict-accepted" : "verdict-duplicate",
        (s.verdict || s.status || "").toUpperCase());
      d.append(v);
      d.append(el("span", null, " — " + (s.reason || "")));
      d.append(el("div", "meta",
        "Submitted " + fmtDate(s.createdAt) +
        (s.zeroPayReason ? " · payout: none (" + s.zeroPayReason + ")" : " · payout: none") +
        (s.draftId ? " · draft: " + s.draftId : "")));
      card.append(d);
    }
  }
  if (!a.items.length && !a.drafts.length && !a.submissions.length && !a.assessments.length)
    card.append(el("p", "note", "No local evidence artefacts for this market in the Dec 4 snapshot. (That means our agent did not work on it — not that no evidence exists.)"));
  box.append(card);
  if (scroll) $("#evidence").scrollIntoView({ behavior: "smooth" });
}
function renderMarketsSelectionOnly() {
  document.querySelectorAll("#market-table tbody tr").forEach(tr => tr.classList.remove("selected"));
}

function renderCalibration() {
  const c = DATA.calibration;
  const box = $("#calibration-body");
  const label = el("div", "cal-label");
  const strong = el("strong", null, "Read this first: ");
  label.append(strong, document.createTextNode(c.label));
  box.append(label);

  // Dot/strip plot: x = snapshot Yes probability, two rows by outcome.
  const W = 720, H = 170, L = 50, R = 690, midY = 60, noY = 120;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("width", "100%");
  const NS = "http://www.w3.org/2000/svg";
  function line(x1, y1, x2, y2, stroke) {
    const l = document.createElementNS(NS, "line");
    l.setAttribute("x1", x1); l.setAttribute("y1", y1); l.setAttribute("x2", x2); l.setAttribute("y2", y2);
    l.setAttribute("stroke", stroke || "#2b3442"); svg.append(l);
  }
  function text(x, y, s) { const t = document.createElementNS(NS, "text"); t.setAttribute("x", x); t.setAttribute("y", y); t.textContent = s; svg.append(t); }
  function dot(x, y, fill) { const d = document.createElementNS(NS, "circle"); d.setAttribute("cx", x); d.setAttribute("cy", y); d.setAttribute("r", 6); d.setAttribute("fill", fill); svg.append(d); }
  for (const gx of [0, 0.25, 0.5, 0.75, 1]) {
    const x = L + gx * (R - L);
    line(x, 30, x, 140, gx === 0.5 ? "#f0b35e" : "#2b3442");
    text(x - 8, 158, gx.toFixed(2));
  }
  text(4, midY + 4, "YES"); text(4, noY + 4, "NO");
  line(L, midY, R, midY); line(L, noY, R, noY);
  for (const p of c.points) dot(L + p.probabilityYes * (R - L), p.outcomeValue ? midY : noY, p.outcomeValue ? "#7ee0b8" : "#f08a7e");
  box.append(svg);
  box.append(el("p", "note", "Each dot is one settled market: its Yes price at the Dec 4 snapshot (x-axis) against how it actually resolved (row). No binned reliability curve is drawn — with 8 points, bins would hold 1–2 markets each and would invent a shape the data does not have."));

  const tbl = document.createElement("table");
  const thead = document.createElement("thead");
  const htr = document.createElement("tr");
  for (const h of ["Market", "Yes price (snapshot)", "Outcome", "(p − outcome)²"]) htr.append(el("th", null, h));
  thead.append(htr); tbl.append(thead);
  const tb = document.createElement("tbody");
  for (const p of c.points) {
    const tr = document.createElement("tr");
    tr.append(el("td", null, p.question), el("td", null, pct(p.probabilityYes, 1)),
      el("td", null, p.outcome.toUpperCase()), el("td", null, p.squaredError.toFixed(4)));
    tb.append(tr);
  }
  tbl.append(tb);
  const scroll = el("div", "table-scroll"); scroll.append(tbl); box.append(scroll);
  const gm = c.groupMeans;
  box.append(el("p", null,
    "Group means (numbers, not a chart — the groups are tiny): markets that resolved YES (" +
    gm.outcomeYes.count + ") averaged a " + pct(gm.outcomeYes.meanProbabilityYes) +
    " Yes price; markets that resolved NO (" + gm.outcomeNo.count + ") averaged " +
    pct(gm.outcomeNo.meanProbabilityYes) + ". In 3 of the 8, the snapshot price was on the wrong side of 50%."));
}

function renderAbout() {
  const box = $("#about-body");
  const mk = (h, paras) => {
    box.append(el("h3", null, h));
    for (const p of paras) box.append(el("p", null, p));
  };
  mk("What this is", [
    "Evidence Lens is an evidence & calibration audit layer for prediction markets: for each market it shows the resolution criteria, the named data sources, the evidence trail behind the price, and — for markets that have settled — how the snapshot price scored against the outcome.",
    "It is chain-agnostic by design and is prototyped on the Dec 4, 2026 Delphi (Gensyn) corpus, because that is the corpus that publishes resolution criteria, data sources and machine-judged evidence verdicts together. It is designed for Solana prediction-market users and builders: the single canonical data file this page reads (data/markets.json) is the adapter contract a Solana venue feed would implement — markets with odds, status, outcomes and evidence references in, the same dashboard out. The source markets shown here are NOT on Solana, and nothing on this page is live Solana data.",
  ]);
  mk("Who it's for", [
    "Prediction-market traders deciding whether a price deserves trust before they trade on it; market creators and operators who need their resolution criteria and sources to be inspectable; and agent builders whose bots consume market prices and need to know what evidence sits behind them. On fast, short-dated, low-fee Solana venues, positions turn over in minutes — the audit has to be one page and instant, which is why this is a single static page with no backend and no wallet.",
  ]);
  mk("The 60-second tour", [
    "1) Markets: filter to “With evidence trail only” — every row shows the price and how far it sits from 50%. 2) Evidence: open the Swiss referendum market and read the actual verdict our agent received (accepted / duplicate) next to the evidence that earned it. 3) Calibration: the 8 settled markets, plotted as snapshot price vs outcome — including the 3 where the price was on the wrong side of 50%. 4) This section: what was built during the hackathon, what was reused, and the rules this page follows.",
  ]);
  mk("Where this goes next", [
    "The dashboard reads exactly one file, data/markets.json. That file is the adapter contract: any venue feed that emits markets with odds, status, outcomes, resolution criteria, sources and evidence references gets this audit layer for free. The next step is one adapter for a live Solana prediction-market feed (public, keyless reads only — the same rule the rest of this project follows). Per-item evidence-quality checks already render as transparent chips in the Evidence view — every check visible, no aggregate score. Nothing here depends on a token, a wallet integration or trading volume.",
  ]);
  mk("Built during the hackathon vs reused", [
    "Built Dec 4–8, 2026 for this hackathon: this dashboard (all views), the data pipeline that converts the source artefacts into data/markets.json, the calibration computation, and all copy on this page.",
    "Reused (Nov 26 – Dec 4, 2026, from our Agent Arena / Delphi evidence-mining work): the 73-market scan, the 13 evidence items and 13 research assessments, the 19 submission drafts, and the 10 judged submission verdicts. Provenance (relative source paths and SHA-256 hashes) is recorded inside data/markets.json.",
  ]);
  mk("Data snapshot attestation (Solana devnet)", [
    "The SHA-256 hash of the exact data snapshot this page renders (data/markets.json, sha256: 2128b0db43ce1bec0e6e32f0631c5479e3b979d707536d00c865597f6d1f6b15) is timestamped in a Solana devnet Memo transaction: 2pZj5c8uLj6XhZSbewmatrtCZJ7o14nQhTYV1AmuDf3525VFY4dMmzL1ZPrz89c3XgnuRbqonghNL3kXiDJME2a3 (finalized, slot 529401912, Dec 4, 2026 22:40 JST). Verify it at https://explorer.solana.com/tx/2pZj5c8uLj6XhZSbewmatrtCZJ7o14nQhTYV1AmuDf3525VFY4dMmzL1ZPrz89c3XgnuRbqonghNL3kXiDJME2a3?cluster=devnet",
    "What this is — and is not: it is a timestamping attestation on devnet only. It proves this snapshot existed in exactly this form at that time. It is not mainnet, the source markets are not on Solana, and devnet SOL has no value; the transaction was sent from a throwaway keypair created for this one attestation.",
  ]);
  mk("Honesty rules this page follows", DATA.metadata.limitations);
  mk("Scope", [
    "Scoped strictly to the Prediction Markets half of the hackathon track: no perps, leverage or funding-rate features. No trading, no wallet connection, no capital, no credentials anywhere in this project.",
  ]);
}

main().catch(err => {
  document.body.append(el("p", null, "Failed to load data/markets.json — serve this folder over HTTP (e.g. python3 -m http.server). " + err));
});
