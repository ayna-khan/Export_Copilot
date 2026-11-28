# Export Copilot

**Your factory is local. Your opportunities aren't.**
<br/>«آپ کی فیکٹری مقامی ہے، آپ کے مواقع نہیں۔» *(Urdu to be reviewed by a native speaker)*

Export Copilot is an AI-powered export intelligence and execution platform for small Pakistani manufacturers, starting with Sialkot (sports goods, surgical instruments, leather). It works **backwards from what a factory can actually make** to realistic, profitable export deals, and it prepares everything a maker needs to say "yes" or "no" with confidence: market, buyer, price, compliance, risk and paperwork.

> A Sialkot workshop owner with 40 families depending on him holds a world-class football in his hands, and a German buyer's email he can't confidently answer. Pakistan's makers don't lack talent. They lack access to intelligence.

- **Live demo:** https://export-copilot.vercel.app · health check: https://export-copilot.vercel.app/api/health
- **Walkthrough video (≤ 2 min):** _add link_
- **Slide deck:** [docs/Export_Copilot_Deck.pdf](docs/Export_Copilot_Deck.pdf)
- **Team:** Ayna and Adan
- **Demo access:** no sign-up needed (open the link and press *Try the Sialkot demo*)

---

## What it does (the flagship: Reverse Engineering Run)

One button runs the whole pipeline and streams each step live (Server-Sent Events). Judges can watch it think:

| # | Stage | What happens | Engine |
|---|---|---|---|
| 1 | **Export DNA** | Capability profile, radar, and an opportunity ladder (Ready now → One step away → Needs investment) | curated capability map |
| 2 | **Market discovery** | Markets ranked by transparent, adjustable weights, each with a "why" | weighted score |
| 3 | **RFQ Translator** | Buyer email → validated fields, each linked to its **exact source sentence**; missing info becomes ready-to-send questions; hidden prompt-injection is ignored | rule parser + optional LLM (Groq) |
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

## Voice assistant and three languages

- Tap the gold microphone (or **Ask by voice**) and speak or type a question in **English, Urdu or Roman Urdu**. The answer comes back in the same language and is read aloud. Say "price kholo" and it opens that screen.
- Facts come from the same tested engines as the Run. The AI only words the reply, and a reply containing a number that is not in those facts is discarded for a built-in answer. Screen changes are decided by code from your own words.
- The interface switches between **English, اردو and Roman Urdu**. Navigation, page titles, summaries and the assistant are translated; detailed tables and explanations are still mostly English.
- Speech recognition and spoken replies use the browser (Chrome works best). Devices without an Urdu voice read the Roman Urdu version.
- The home screen is a grid of large icons, one per part of the app.

## Use it for your own factory

- **Tell us about your factory** by voice (Urdu / Roman Urdu / English, with read-back), by photo (**Machine Eye**) or with a form. Every screen then uses your capacity, certificates and costs. The profile stays in your browser and is not stored on our server for guests.
- **Paste, upload or photograph your own buyer inquiry.** PDFs, scans and screenshots are accepted; AI-read text must be checked before use. ReverseQuote, the simulator, documents and the Run then work on it.
- If the inquiry is for a product you do not make, the answer is **NO-GO**, not a made-up price.
- **Cluster Intelligence** gives chambers an anonymised view of certification gaps and demand (simulated data).

## Principles we built in

- **Glass-Box AI.** Every number carries a provenance badge (Verified · Public source · You declared · AI suggested · Simulated). Tap any key figure to see its formula, inputs and source.
- **AI for understanding, code for money.** The LLM only extracts, explains and rewords. All pricing, scoring, allocation and simulation is deterministic, unit-tested Python. The model never computes a number that appears in a quote.
- **No fabrication.** Demo buyers, partners and market scores are **SIMULATED** and labelled on every screen. Compliance rules link to official sources and show **"Needs verification"** until they have been re-checked line by line.
- **Treat external text as untrusted.** RFQs are wrapped as data, injection patterns are detected and excluded, LLM fields are accepted only if their quoted source exists in the document, and numbers are always re-parsed by code. No model output can trigger actions.
- **Protect the maker.** Private by default, per-user row isolation, argon2 + short JWT, signed expiring revocable share links, an audit log, export and delete-my-account. No analytics or trackers. No training on user data.

## Run it locally

Prerequisites: Python 3.12, Node 20+ (22 tested).

```bash
git clone https://github.com/ayna-khan/Export_Copilot.git && cd Export_Copilot
cp .env.example .env                       # GROQ_API_KEY is optional (free: console.groq.com/keys)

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
cd apps/api && pytest -q            # 61 tests: engines (incl. property-based), extraction, injection, auth/isolation
cd apps/web && npx playwright install chromium && npm test   # e2e demo path (API + web must be running)
```

## Deploy (Vercel, free Hobby plan)

1. In Vercel, import this repository with root directory `./` and the **Other** preset. `vercel.json` builds the web app and serves the API from one Python function (`api/index.py`).
2. Optional: add the environment variable `GROQ_API_KEY` (free key from [console.groq.com/keys](https://console.groq.com/keys)), then redeploy.
3. Optional but recommended: add a Postgres database (for example Neon, from the project's Storage tab) so `DATABASE_URL` is set, then redeploy. Without it, accounts, share links and practice sessions use temporary storage and can be lost at any time.

Every push to `main` redeploys. Request bodies are limited to 4.5 MB on Vercel, so keep uploads small. A Docker setup (`Dockerfile`, `render.yaml`) is included as an alternative host.

## Repository layout

```
apps/api/            FastAPI backend
  engines/           pure, unit-tested engines: reversequote, feasibility, simulator, matching, alliance, cert_roi
  app/               routers (main.py), services (rfq, trust, compliance, discovery, pipeline, negotiation, voice),
                     ai/llm.py (Groq wrapper), documents/, security/, db.py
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
| LLM extraction/rewording, Machine Eye, scan reading and speech-to-text when `GROQ_API_KEY` is set | — |

**Known limits and roadmap:** AI features were checked on the live site with test inputs, but not with a real microphone or real shop-floor photos, and Groq's free tier has rate limits; buyer matching uses lexical (word-overlap) similarity rather than embeddings; no real buyer-signal ingestion or partner onboarding yet; Urdu and Roman Urdu cover navigation, page titles and summaries, the assistant, read-backs and share summaries, but not every label; database tables are created at start-up (no migration tool yet); no dark theme. Decision support only. This is not legal or customs advice.

## Originality & disclosure

All application code was written during the hackathon window (Nov 16–28, 2026). Every external library, API, model, dataset and font is listed in [DEPENDENCIES.md](DEPENDENCIES.md). AI assistance (Claude Code) was used as a coding assistant during development.

Licence: MIT.
