# Phase 0 risk spikes

> Update: the AI layer now uses Groq's free tier instead of the Anthropic API (see DEPENDENCIES.md). Spike 1 below records the original Phase 0 run; re-run `python spikes/spike_llm.py [photo.jpg]` with `GROQ_API_KEY` set.

Run date: 2026-11-28, Windows 11, Python 3.12.10. Scripts are in `apps/api/spikes/` and are re-runnable (`python spikes/<name>.py`).

| # | Spike | Result | Timing | Fallback |
|---|---|---|---|---|
| 1a | LLM structured extraction (RFQ → Pydantic, JSON-schema output) | **BLOCKED**: no `ANTHROPIC_API_KEY` on the build machine | rule parser: 17 fields in **6.5 ms** | Deterministic rule-based parser (in production, tested). Claude enriches only when a key is set. |
| 1b | Vision call on a factory photo | **BLOCKED** (same reason). Harness ready; uses a generated test image or `spikes/assets/factory.jpg` | — | Machine Eye stays "AI suggested, confirm before saving". Without a key, photo upload is disabled and the guided form is used. |
| 2 | OR-Tools CP-SAT, 3 toy factories (capacity, MOQ, coordination cost) | **PASS**: OPTIMAL, constraints verified | **23 ms** (incl. model build) | Greedy allocator (`engines/alliance.py::solve_greedy`) when CP-SAT times out |
| 3 | One-page quotation PDF with an Urdu line (RTL shaping) | **PASS** (visual check done): glyphs joined, RTL order correct, font embedded | **14 ms**, 12.9 KB | — |

## Findings

**Spike 1 (LLM).** The code path uses the official `anthropic` SDK (v2.14.0): `messages.create(..., output_config={"format": {"type": "json_schema", ...}})`, validated by Pydantic with one retry. To finish the spike, set the key and run `python spikes/spike_llm.py [photo.jpg]`. It prints latency, token usage and the validated objects. Pass criteria: quantity 12000, target price 8.9, Incoterm FOB, and a schema-valid vision response.

**Spike 2 (CP-SAT).** It solved 10,000 units: A 4,000 / B 5,000 / C 1,000, which respects the MOQs. The production alliance model (5 factories × 5 stages) also solves to OPTIMAL in well under 1 s.

**Spike 3 (PDF/Urdu).** ReportLab doesn't shape Arabic script itself. The pipeline `arabic-reshaper` (contextual forms + lam-alef) → `python-bidi` (visual order) → right-aligned `drawRightString` with embedded **Noto Naskh Arabic** renders Urdu correctly. See `spikes/out/quotation_urdu.png`.
- ⚠ **Glyph coverage:** characters the Naskh font lacks (e.g. the em dash "—") render as blanks, because there is no automatic font fallback. Rule: keep Urdu runs to Arabic-script characters, digits and basic punctuation, or split mixed runs across two fonts.
- ⚠ **Nastaliq** (the preferred Urdu display style) needs a full OpenType shaping engine such as HarfBuzz. Use Naskh in PDFs. Nastaliq is only for web display headings, where the browser shapes it.
- The Urdu line should still be reviewed by a native speaker.

## Single-URL mode
Set `WEB_DIST=<path to apps/web/dist>` and build the web app with `VITE_API_URL=""`. FastAPI then serves the SPA and the API on one origin, which suits a single host or tunnel. Verified locally: all 17 Playwright tests pass against it.

## Live URL
Not yet. The build machine has no Vercel/Render credentials. The deploy skeleton is ready: `render.yaml` (API + Postgres, health check at `/api/health`) and `apps/web/vercel.json` (SPA + security headers). See README → Deploy.
