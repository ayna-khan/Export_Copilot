# Data sources

All seed data lives in `apps/api/seeds/` (versioned JSON). Each file has a `_meta.provenance` block.

| File | Kind | Notes |
|---|---|---|
| `demo_factory.json` | SIMULATED | Fictional "Noor Sports Works (demo)", Sialkot. Costs are realistic-looking placeholders, not market data. |
| `demo_rfqs.json` | SIMULATED | Four invented inquiries: a surgical-instrument order, a genuine-looking German retailer RFQ, a scam-indicator sample, and a prompt-injection sample. |
| `partner_factories.json` | SIMULATED | Five fictional partner workshops for the Alliance Builder. |
| `buyer_signals.json` | SIMULATED | Twelve invented buyer-intent records. Signal *types* mirror real public sources (procurement notices, trade-fair exhibitor lists, sourcing pages). No website is scraped. |
| `markets.json` | SIMULATED scores + PUBLIC_SOURCE notes | Criterion scores illustrate the ranking method. Trade-preference notes cite the European Commission (GSP+ / Access2Markets), GOV.UK (DCTS) and USTR (US GSP), each marked "verify". |
| `hs_subset.json` | PUBLIC_SOURCE | Curated 6-digit HS headings with descriptions paraphrased from the WCO HS nomenclature (2022). For verification only. |
| `compliance_rules.json` | PUBLIC_SOURCE links, team-curated text | Official sources: EU GPSR (Reg. 2023/988), EU MDR (Reg. 2017/745), REACH Cr(VI) (Reg. 301/2014), US FDA registration & listing, MHRA (GOV.UK), amfori BSCI, ISO 9001/13485, EU REX, Pakistan Single Window, Sialkot Chamber of Commerce. `last_verified` is null (shown as "Needs verification") except the FDA page, checked 2026-11-28. |
| `cert_candidates.json` | SIMULATED | Certification costs and durations are assumptions. Get quotes from accredited bodies. |

## How to replace demo data with real data
1. Market scores: import product-level import values and growth (ITC Trade Map or UN Comtrade), store `source_url` and `retrieved_at`, and normalise to 0–1.
2. Buyer signals: add an adapter per public source (terms-compliant), keeping `source_url`, `retrieved_at`, `signal_type` and `confidence`.
3. Compliance: re-verify each rule against its source and set `last_verified`. Stale rules are flagged automatically after 180 days.
