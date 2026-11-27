# Export Copilot

**Your factory is local. Your opportunities aren't.**
<br/>«آپ کی فیکٹری مقامی ہے، آپ کے مواقع نہیں۔» *(Urdu to be reviewed by a native speaker)*

Export Copilot is an AI-powered export intelligence and execution platform for small Pakistani manufacturers, starting with Sialkot (sports goods, surgical instruments, leather). It works **backwards from what a factory can actually make** to realistic, profitable export deals, and it prepares everything a maker needs to say "yes" or "no" with confidence: market, buyer, price, compliance, risk and paperwork.

> A Sialkot workshop owner with 40 families depending on him holds a world-class football in his hands, and a German buyer's email he can't confidently answer. Pakistan's makers don't lack talent. They lack access to intelligence.

- **Live demo:** _add the deployed URL here_ (Vercel frontend) · API health: `<api-url>/api/health`
- **Walkthrough video (≤ 2 min):** _add link_
- **Slide deck:** _add link_

---

## What it does (the flagship: Reverse Engineering Run)

One button runs the whole pipeline and streams each step live (Server-Sent Events). Judges can watch it think:

| # | Stage | What happens | Engine |
|---|---|---|---|
| 1 | **Export DNA** | Capability profile, radar, and an opportunity ladder (Ready now → One step away → Needs investment) | curated capability map |
| 2 | **Market discovery** | Markets ranked by transparent, adjustable weights, each with a "why" | weighted score |
| 3 | **RFQ Translator** | Buyer email → validated fields, each linked to its **exact source sentence**; missing info becomes ready-to-send questions; hidden prompt-injection is ignored | rule parser + optional Claude |
| 4 | **Buyer Intent Radar** | Buyer signals scored by product, quantity, capacity, certificate, price and terms fit, with per-factor bars | `engines/matching.py` |
| 5 | **Feasibility** | Capacity, process stages, materials, certificates, lead time: pass/fail plus the cheapest fix | `engines/feasibility.py` |
| 6 | **ReverseQuote** | Landed-cost waterfall, break-even, walk-away, anchor, minimum viable quantity, concession ladder | `engines/reversequote.py` (Decimal) |
| 7 | **Compliance Radar** | Top-3 HS suggestions ("verify"), requirement dependency graph with official sources and statuses | curated rule base |
| 8 | **Buyer Trust Shield** | Explainable scam indicators (overpayment, advance fees, free-mail + "big company", etc.) and safeguards | heuristics |
| 9 | **Factory Alliance** | If capacity is short, OR-Tools CP-SAT composes a consortium of small workshops and a joint cost | `engines/alliance.py` |
| 10 | **Deal Pre-Mortem** | 5,000-run seeded Monte-Carlo: P10/P50/P90 profit, loss and late probabilities, cash gap, tornado, mitigations | `engines/simulator.py` |
| 11 | **Export package** | GO / GO WITH CONDITIONS / NO-GO, quotation PDF, WhatsApp summary (EN/UR) | `app/documents` |

**Measured demo timing (honest):** on the demo scenario, server compute for all 11 stages is about **0.1–1.5 s** (the first run includes solver warm-up) (rule-based path; Claude adds its own latency when enabled). The UI deliberately paces the stage animation (~0.4 s per stage) so people can follow it, and it shows both the wall-clock timer and the real server time. **From a buyer's email to a priced, risk-checked, compliance-checked recommendation: under 10 seconds on screen, versus days by hand.**

Also included: an interactive **ReverseQuote** with sliders, a **Deal Simulator** with what-if sliders and re-simulated safer terms, the **Alliance Builder** (untick partners to re-optimise), the **Negotiation Dojo** (walk-away guardrail plus a deterministic scorecard), the **Export Passport** (signed, expiring, revocable share links, a server-side QR code and a public verify page), the **Certification ROI Planner** (CP-SAT, cross-checked against brute force), **voice intake** in Urdu/Roman Urdu with read-back confirmation, the **Documents Center**, and **Settings & Privacy** (export and delete my data).

## Principles we built in

- **Glass-Box AI.** Every number carries a provenance badge (Verified · Public source · You declared · AI suggested · Simulated). Tap any key figure to see its formula, inputs and source.
- **AI for understanding, code for money.** The LLM only extracts, explains and rewords. All pricing, scoring, allocation and simulation is deterministic, unit-tested Python. The model never computes a number that appears in a quote.
- **No fabrication.** Demo buyers, partners and market scores are **SIMULATED** and labelled on every screen. Compliance rules link to official sources and show **"Needs verification"** until they have been re-checked line by line.
- **Treat external text as untrusted.** RFQs are wrapped as data, injection patterns are detected and excluded, LLM fields are accepted only if their quoted source exists in the document, and numbers are always re-parsed by code. No model output can trigger actions.
- **Protect the maker.** Private by default, per-user row isolation, argon2 + short JWT, signed expiring revocable share links, an audit log, export and delete-my-account. No analytics or trackers. No training on user data.

## Run it locally

Prerequisites: Python 3.11+ (3.12 tested), Node 20+ (22 tested).

```bash
git clone https://github.com/ayna-khan/Export_Copilot.git && cd Export_Copilot
cp .env.example .env                       # ANTHROPIC_API_KEY is optional

# API
cd apps/api
python -m venv .venv && . .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000      # http://localhost:8000/api/docs

# Web (new terminal)
cd apps/web
npm ci
npm run dev                                    # http://localhost:5173
```

Or run everything with Docker: `docker compose up --build`.

**Tests**

```bash
cd apps/api && pytest -q            # 45 tests: engines (incl. property-based), extraction, injection, auth/isolation
cd apps/web && npx playwright install chromium && npm test   # e2e demo path (API + web must be running)
```

## Deploy

- **API → Render:** "New → Blueprint" on this repo uses `render.yaml` (FastAPI + free Postgres, secrets auto-generated). Set `CORS_ORIGINS` and `PUBLIC_BASE_URL` to the Vercel URL. `ANTHROPIC_API_KEY` is optional.
- **Web → Vercel:** import the repo with root directory `apps/web` and set `VITE_API_URL=https://<your-render-api>`. `vercel.json` handles SPA routing and security headers.
- Before the live demo, open `<api-url>/api/health` once to wake the free-tier instance.

## Repository layout

```
apps/api/            FastAPI backend
  engines/           pure, unit-tested engines: reversequote, feasibility, simulator, matching, alliance, cert_roi
  app/               routers (main.py), services (rfq, trust, compliance, discovery, pipeline, negotiation, voice),
                     ai/llm.py (Claude wrapper), documents/, security/, db.py
  seeds/             versioned JSON datasets, every record with provenance
  tests/             engine, extraction, injection, auth/isolation tests
apps/web/            React + TypeScript + Vite PWA (Tailwind, Recharts, Framer Motion)
docs/                ARCHITECTURE.md · SAFETY.md · DEMO_SCRIPT.md · DATA_SOURCES.md
DEPENDENCIES.md      every package, API, model, dataset and font, with licences
```

## What is real vs simulated (read this)

| Real / working | Simulated / demo |
|---|---|
| All engines (pricing, feasibility, Monte-Carlo, CP-SAT alliance, cert ROI, matching) | The factory "Noor Sports Works", its costs, and partner workshops (fictional) |
| RFQ extraction with source spans, injection defence, Trust Shield | Buyer-intent records (signal types mirror real public sources; records are invented) |
| Compliance rule base pointing to official sources (marked "Needs verification") | Market criterion scores (illustrate the method; to be replaced with ITC Trade Map / UN Comtrade figures) |
| PDF/WhatsApp documents, auth, isolation, share links, audit log | Certification costs and durations (labelled SIMULATED ASSUMPTION) |
| Claude extraction/rewording when `ANTHROPIC_API_KEY` is set | — |

**Known limits and roadmap:** OCR for scanned PDFs (we currently ask the user to paste text), Machine Eye photo analysis, a real buyer-signal ingestion adapter, real partner onboarding, full Urdu RTL on every screen, and a cluster dashboard for chambers of commerce. Decision support only. This is not legal or customs advice.

## Originality & disclosure

All application code was written during the hackathon window (Nov 16–28, 2026). Every external library, API, model, dataset and font is listed in [DEPENDENCIES.md](DEPENDENCIES.md). AI assistance (Claude) was used as a coding assistant during development.

Licence: MIT.
