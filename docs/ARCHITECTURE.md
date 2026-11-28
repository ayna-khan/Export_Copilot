# Architecture

```
 Browser (React PWA)  ── sends X-Factory-Profile (own factory, never stored for guests)
   │  REST + Server-Sent Events (/api/run/stream)
   ▼
 FastAPI (one Vercel Python function; same origin as the static web app) ── app/main.py  routers, validation, rate limiting, friendly errors
   ├── app/services/        orchestration & domain services
   │     pipeline.py        Reverse Engineering Run (11 isolated stages, generator → SSE)
   │     rfq.py             RFQ translator: rule parser + optional LLM; source spans; injection guard
   │     trust.py           Buyer Trust Shield heuristics
   │     compliance.py      HS top-3 retrieval, rule base, statuses, dependency graph
   │     discovery.py       Export DNA ladder, market ranking
   │     negotiation.py     Dojo: deterministic buyer moves, LLM only rephrases
   │     voice.py           Roman-Urdu fallback parser
   │     assistant.py       voice agent: engine facts → worded reply (EN/UR/Roman), number guard
   │     vision.py          Machine Eye, scan OCR, upload type sniffing
   │     cluster.py         anonymised aggregates for chambers
   ├── app/profile.py       validated per-request factory profile
   ├── app/ai/llm.py        Groq wrapper (structured JSON output → Pydantic validation, retry ≤2, timeouts, None ⇒ fallback)
   ├── app/documents/       ReportLab quotation PDF, WhatsApp summaries, outreach email
   ├── app/security/        argon2, JWT, signed share links (HMAC), rate limiter
   ├── app/db.py            SQLAlchemy: users, profiles, share packages, audit log (SQLite local / Postgres prod)
   └── engines/             PURE deterministic modules — no web, no LLM
         reversequote.py    Decimal cost model, exact break-even / walk-away / anchor, MOQ, concessions
         feasibility.py     constraint checks with cheapest fix
         simulator.py       seeded NumPy Monte-Carlo, tornado, cash timeline, mitigation playbook
         matching.py        weighted buyer score with number-generated explanations
         alliance.py        OR-Tools CP-SAT allocation + greedy fallback
         cert_roi.py        CP-SAT subset selection (verified against brute force)
```

## Key design decisions

- **Engines are pure functions over Pydantic models.** They return inputs, formula steps (`TraceStep`) and outputs, so the UI's Glass-Box drawer can render any figure's derivation.
- **Price-linked costs are modelled as rates of price** (FX buffer, commission, insurance, duty), so break-even has an exact closed form: `P = C / (1 − r)`. Walk-away and anchor use the same algebra with margin targets.
- **Financing** scales both variable and per-order fixed costs by `(1 − advance%) × rate × days/365`, so minimum viable quantity and break-even stay consistent.
- **Simulation profit is in PKR.** Costs are paid in PKR and revenue is converted at the FX rate on the day of receipt, which is how a maker actually experiences the deal.
- **The pipeline is resilient.** Each stage is wrapped; a failure emits a `failed` event with a plain message and the run continues.
- **Honest timing.** The server reports real elapsed time, and the UI paces the animation separately and shows both.
- **Without an LLM, everything still works.** The LLM path enriches extraction and wording only.

## Data model

`User · FactoryProfile (JSON, per user) · SharePackage (signed id, expiry, revoked) · AuditLog`. Seed datasets are in `apps/api/seeds/*.json`, versioned, with provenance metadata. A fuller relational model (Capability, Product, Certificate, RFQ, Quote, Simulation, …) is on the roadmap. The demo stores profiles as validated JSON documents to keep the schema flexible during the hackathon.
