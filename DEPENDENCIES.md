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
| httpx | 0.28.1 | HTTP client for the Groq API | BSD-3 |
| SQLAlchemy | 2.0.36 | ORM (SQLite locally, Postgres in production) | MIT |
| argon2-cffi | 23.1.0 | Password hashing | MIT |
| PyJWT | 2.10.1 | JWT auth tokens | MIT |
| sse-starlette | 2.2.1 | Server-Sent Events for the Reverse Engineering Run | BSD-3 |
| python-multipart | 0.0.20 | File upload parsing | Apache-2.0 |
| arabic-reshaper / python-bidi | 3.0.0 / 0.6.3 | Urdu shaping & RTL in PDFs | MIT / LGPL-3.0 |
| qrcode | 8.0 | QR codes for Export Passport verification (generated server-side) | BSD |
| pytest / hypothesis / httpx | 8.3.4 / 6.122.3 / 0.28.1 | Unit, property-based and API tests | MIT / MPL-2.0 / BSD |
| Ruff | 0.8.4 | Python linter + formatter (CI) | MIT |
| Pillow | (ReportLab dependency) | Generates the spike test image | HPND |

## External APIs & models

| Name | Purpose | Notes |
|---|---|---|
| Groq API (free tier), model `openai/gpt-oss-120b` (`LLM_MODEL`) | RFQ field extraction, Roman-Urdu intake, rewording | Optional. Never does arithmetic used in quotes. Rule-based fallback without it. |
| Groq API, model `qwen/qwen3.8-27b` (`VISION_MODEL`, preview model) | Machine Eye photos, reading scanned RFQs | Optional. Results are AI suggested until confirmed. |
| Groq API, model `whisper-large-v3-turbo` (`STT_MODEL`) | Speech-to-text when the browser has none | Optional. Audio is not stored by us. |
| Web Speech Synthesis API (browser) | Reads the assistant's answers aloud | Built into the browser; voices depend on the device. |
| Web Speech API (browser) | Voice intake (ur-PK / en-PK) | Built into the browser; no data sent to us beyond the transcript. |

## Datasets (all in `apps/api/seeds/`, every record carries provenance)

See `docs/DATA_SOURCES.md`. Demo buyers, partner factories and market scores are **SIMULATED** and labelled as such in the UI.

## Fonts

| Name | Purpose | Licence |
|---|---|---|
| Plus Jakarta Sans (self-hosted via `@fontsource` 5.1.0) | Latin UI | OFL-1.1 |
| Noto Naskh Arabic (self-hosted via `@fontsource` 5.1.0 for web; TTF from github.com/notofonts embedded in PDFs at `apps/api/assets/fonts`, licence file included) | Urdu UI & PDFs | OFL-1.1 |

## Frontend — `apps/web/package.json` (exact versions pinned)

| Name | Version | Purpose | Licence |
|---|---|---|---|
| React / React DOM | 18.3.1 | UI | MIT |
| React Router | 6.28.0 | Routing | MIT |
| Recharts | 2.13.3 | Waterfall, histogram, tornado, cash timeline, radar charts | MIT |
| Framer Motion | 11.11.17 | Pipeline & drawer animations (respects reduced motion) | MIT |
| Zustand | 5.0.1 | UI state (language, font size, explain drawer) | MIT |
| lucide-react | 0.460.0 | Icons | ISC |
| Vite / @vitejs/plugin-react | 5.4.x / 4.3.x | Build tooling | MIT |
| TypeScript | 5.6.3 | Strict typing | Apache-2.0 |
| Tailwind CSS / PostCSS / Autoprefixer | 3.4.15 / 8.4.49 / 10.4.20 | Styling with design tokens | MIT |
| @fontsource/plus-jakarta-sans, @fontsource/noto-naskh-arabic | 5.1.0 | Self-hosted fonts | OFL-1.1 |
| Playwright | 1.49.0 | End-to-end test of the demo path | Apache-2.0 |
| psycopg (binary) | 3.2.3 | Postgres driver (production) | LGPL-3.0 |
| email-validator | 2.2.0 | Email validation for sign-up | Unlicense |

## CI
GitHub Actions (`.github/workflows/ci.yml`): actions/checkout@v4, actions/setup-python@v5, actions/setup-node@v4. It runs ruff, pytest, ESLint, the TypeScript build and Playwright e2e.

## Hosting (planned)
Vercel Hobby (static web app + one Python function); optional Neon Postgres. A Render/Docker setup is also included. No analytics or tracking scripts are included.

## Development assistance
Claude Code (Anthropic) was used as an AI coding assistant during the hackathon.

Container base images: `node:22-slim`, `python:3.12-slim`.
