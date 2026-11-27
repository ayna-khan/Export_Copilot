# Dependencies & External Resources

Every package, API, model, dataset and font used by Export Copilot. Updated as we build.

## Backend (Python 3.12) — `apps/api/requirements.txt`

| Name | Version | Purpose | Licence |
|---|---|---|---|
| FastAPI | 0.115.6 | HTTP API framework | MIT |
| Uvicorn | 0.32.1 | ASGI server | BSD-3 |
| Pydantic | 2.10.4 | Schemas & validation of every input / LLM output | MIT |
| NumPy | 2.2.1 | Seeded Monte-Carlo deal simulation | BSD-3 |
| Google OR-Tools | 9.11.4210 | CP-SAT solver: Factory Alliance Builder, Certification ROI | Apache-2.0 |
| ReportLab | 4.2.5 | PDF generation (quotation, export package) | BSD |
| PyMuPDF | 1.25.1 | PDF text extraction for uploaded RFQs | AGPL-3.0 |
| anthropic (Python SDK) | 2.14.0 | Claude API client (extraction, explanations, drafts) | MIT |
| SQLAlchemy | 2.0.36 | ORM (SQLite locally, Postgres in production) | MIT |
| argon2-cffi | 23.1.0 | Password hashing | MIT |
| PyJWT | 2.10.1 | JWT auth tokens | MIT |
| sse-starlette | 2.2.1 | Server-Sent Events for the Reverse Engineering Run | BSD-3 |
| python-multipart | 0.0.20 | File upload parsing | Apache-2.0 |
| arabic-reshaper / python-bidi | 3.0.0 / 0.6.3 | Urdu shaping & RTL in PDFs | MIT / LGPL-3.0 |
| qrcode | 8.0 | QR codes for Export Passport verification | BSD |
| pytest / hypothesis / httpx | 8.3.4 / 6.122.3 / 0.28.1 | Unit, property-based and API tests | MIT / MPL-2.0 / BSD |

## External APIs & models

| Name | Purpose | Notes |
|---|---|---|
| Anthropic Claude API — model `claude-opus-5-5` (configurable via `LLM_MODEL`) | RFQ field extraction, Roman-Urdu normalisation, plain-language explanations, outreach drafts | Optional. Never does arithmetic used in quotes. App works without it (rule-based fallback + replay cache). |
| Web Speech API (browser) | Voice intake (ur-PK / en-PK) | Built into the browser; no data sent to us beyond the transcript. |

## Datasets (all in `apps/api/seeds/`, every record carries provenance)

See `docs/DATA_SOURCES.md`. Demo buyers, partner factories and market scores are **SIMULATED** and labelled as such in the UI.

## Fonts

| Name | Purpose | Licence |
|---|---|---|
| Plus Jakarta Sans (Google Fonts) | Latin UI | OFL-1.1 |
| Noto Naskh Arabic (Google Fonts) | Urdu UI & PDFs | OFL-1.1 |

## Frontend — `apps/web/package.json`

(filled in below as packages are added)
