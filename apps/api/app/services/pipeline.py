"""Reverse Engineering Run — the flagship pipeline.

DNA → markets → buyers → RFQ → feasibility → pricing → compliance → trust →
simulation → alliance (if needed) → package.

Each stage is isolated: if one fails, the run records the failure clearly and
continues with what is available. Every stage reports real elapsed time.
"""

from __future__ import annotations

import time
import traceback
from collections.abc import Callable, Iterator
from datetime import date
from decimal import Decimal
from typing import Any

from app import seeds
from app.services import compliance, discovery, trust
from app.services.rfq import RfqParse, parse
from engines import alliance as alliance_engine
from engines import feasibility, matching, reversequote, simulator

TRANSIT_DAYS = {"DE": 28, "NL": 27, "FR": 28, "SE": 32, "PL": 32, "ES": 25, "GB": 30, "US": 35, "AE": 6, "SA": 10, "AU": 25, "JP": 22}

STAGES = [
    ("dna", "Export DNA", "Reading what your factory can make"),
    ("markets", "Market discovery", "Ranking destination markets"),
    ("buyers", "Buyer Intent Radar", "Matching buyer signals to your capability"),
    ("rfq", "RFQ Translator", "Understanding the buyer's email"),
    ("feasibility", "Feasibility check", "Checking capacity, skills and lead time"),
    ("pricing", "ReverseQuote", "Working backwards from the target price"),
    ("compliance", "Compliance Radar", "Checking certificates and documents"),
    ("trust", "Buyer Trust Shield", "Looking for scam indicators"),
    ("simulation", "Deal Pre-Mortem", "Simulating 5,000 futures of this deal"),
    ("alliance", "Factory Alliance", "Finding partners if capacity is short"),
    ("package", "Export package", "Preparing your decision and documents"),
]


def quote_inputs(
    rfq: RfqParse, profile: dict | None = None, price: Decimal | None = None, overrides: dict | None = None
) -> reversequote.QuoteInputs:
    prof = profile or seeds.factory()
    c = prof["football_costs"]
    cap = prof["capability"]
    f = rfq.fields
    qty = int(f["quantity"].normalized) if "quantity" in f and f["quantity"].normalized else 5000
    target = Decimal(str(f["target_price"].normalized)) if "target_price" in f and f["target_price"].normalized else Decimal("9.00")
    inc = str(f["incoterm"].normalized) if "incoterm" in f and f["incoterm"].normalized in reversequote.Incoterm.__members__ else "FOB"
    adv = Decimal(str(f["advance_pct"].normalized)) if "advance_pct" in f and f["advance_pct"].normalized is not None else Decimal("0.30")
    bal = (
        str(f["balance_terms"].normalized)
        if "balance_terms" in f and f["balance_terms"].normalized in reversequote.BalanceTerms.__members__
        else "LC_AT_SIGHT"
    )
    dest = f["destination"].value if "destination" in f else None
    transit = TRANSIT_DAYS.get(compliance.market_code(dest), 28)
    free = max(cap["monthly_capacity_units"] - cap.get("committed_units_per_month", 0), 1)
    prod_days = max(cap.get("lead_time_days_min", 30), int(qty / free * 30))
    data: dict[str, Any] = dict(
        product=f["product"].value if "product" in f else "Product",
        quantity=qty,
        target_price=target,
        fx_pkr_per_unit_currency=Decimal(c["fx_pkr_per_usd"]),
        fx_source=c.get("fx_source", "User-entered"),
        incoterm=inc,
        bom=c["bom"],
        waste_pct=Decimal(c["waste_pct"]),
        labour=c["labour"],
        overhead_pct_of_direct=Decimal(c["overhead_pct_of_direct"]),
        packaging_pkr_per_unit=Decimal(c["packaging_pkr_per_unit"]),
        inland_freight_pkr_per_shipment=Decimal(c["inland_freight_pkr_per_shipment"]),
        export_docs_pkr_per_shipment=Decimal(c["export_docs_pkr_per_shipment"]),
        main_freight_per_unit=Decimal(c["main_freight_per_unit"]),
        advance_pct=adv,
        balance_terms=bal,
        production_days=prod_days,
        transit_days=transit,
        annual_finance_rate=Decimal(c["annual_finance_rate"]),
        tooling_setup_pkr_per_order=Decimal(c["tooling_setup_pkr_per_order"]),
        samples_pkr_per_order=Decimal(c["samples_pkr_per_order"]),
    )
    if overrides:
        data.update({k: v for k, v in overrides.items() if v is not None})
    return reversequote.QuoteInputs(**data)


def deal_inputs(
    qi: reversequote.QuoteInputs,
    deadline_days: int | None,
    missing_certs: bool,
    price: float | None = None,
    seed: int = 42,
    runs: int = 5000,
) -> simulator.DealInputs:
    bom = sum((b.qty_per_unit * b.unit_price_pkr for b in qi.bom), Decimal(0)) * (1 + qi.waste_pct)
    lab = sum((s.minutes_per_unit * s.wage_pkr_per_minute for s in qi.labour), Decimal(0))
    ovh = (bom + lab) * qi.overhead_pct_of_direct + qi.packaging_pkr_per_unit
    freight_pkr = (
        qi.main_freight_per_unit * qi.fx_pkr_per_unit_currency * qi.quantity if reversequote.INCOTERM_SCOPE[qi.incoterm]["main"] else 0
    )
    return simulator.DealInputs(
        quantity=qi.quantity,
        price_per_unit=float(price or qi.target_price),
        fx_pkr=float(qi.fx_pkr_per_unit_currency),
        materials_pkr_per_unit=float(bom),
        labour_pkr_per_unit=float(lab),
        overhead_pkr_per_unit=float(ovh),
        logistics_pkr_per_order=float(qi.inland_freight_pkr_per_shipment + qi.export_docs_pkr_per_shipment + Decimal(freight_pkr)),
        other_fixed_pkr_per_order=float(qi.tooling_setup_pkr_per_order + qi.samples_pkr_per_order),
        advance_pct=float(qi.advance_pct),
        balance_delay_days=reversequote.balance_delay_days(qi.balance_terms, qi.transit_days),
        production_days=qi.production_days,
        transit_days=qi.transit_days,
        deadline_days=deadline_days if deadline_days and deadline_days > 0 else qi.production_days + qi.transit_days + 20,
        missing_certifications=missing_certs,
        runs=runs,
        seed=seed,
        assumptions=simulator.Assumptions(missing_cert_rejection_prob=0.15 if missing_certs else 0.0),
    )


def alliance_request(
    rfq: RfqParse, qi: reversequote.QuoteInputs
) -> tuple[alliance_engine.AllianceRequest, list[alliance_engine.PartnerFactory]]:
    days = rfq.days_until_deadline or (qi.production_days + qi.transit_days + 20)
    prod_days = max(days - qi.transit_days, 1)
    stages = rfq.required_stages or ["panel cutting", "hand stitching", "inflation testing", "packing"]
    req = alliance_engine.AllianceRequest(
        quantity=qi.quantity,
        stages=stages,
        months_available=round(prod_days / 30, 2),
        deadline_days=prod_days,
        required_certifications={"packing": []},
    )
    partners = [alliance_engine.PartnerFactory(**p) for p in seeds.partners()]
    return req, partners


def _materials_usd(qi: reversequote.QuoteInputs) -> float:
    bom = sum((b.qty_per_unit * b.unit_price_pkr for b in qi.bom), Decimal(0)) * (1 + qi.waste_pct) + qi.packaging_pkr_per_unit
    return float(bom / qi.fx_pkr_per_unit_currency)


def run(
    rfq_text: str, sender: str | None = None, profile: dict | None = None, today: date | None = None, use_llm: bool = True
) -> Iterator[dict]:
    """Generator yielding stage events, then a final 'result' event."""
    today = today or date.today()
    prof = profile or seeds.factory()
    t_start = time.perf_counter()
    ctx: dict[str, Any] = {}
    results: dict[str, Any] = {}

    def stage(key: str, fn: Callable[[], tuple[Any, str]]) -> Iterator[dict]:
        label = next(s[1] for s in STAGES if s[0] == key)
        doing = next(s[2] for s in STAGES if s[0] == key)
        yield {"type": "stage", "key": key, "label": label, "status": "running", "message": doing}
        t0 = time.perf_counter()
        try:
            data, finding = fn()
            results[key] = data
            yield {
                "type": "stage",
                "key": key,
                "label": label,
                "status": "done",
                "finding": finding,
                "ms": round((time.perf_counter() - t0) * 1000),
            }
        except Exception as e:  # noqa: BLE001 — a failing stage must not stop the run
            traceback.print_exc()
            results[key] = None
            yield {
                "type": "stage",
                "key": key,
                "label": label,
                "status": "failed",
                "finding": f"This step could not complete ({type(e).__name__}). Continuing with the rest.",
                "ms": round((time.perf_counter() - t0) * 1000),
            }

    def s_dna():
        d = discovery.export_dna(prof)
        return d.model_dump(), d.summary

    def s_markets():
        m = discovery.rank_markets()
        top = m["markets"][:3]
        return m, "Top markets: " + ", ".join(f"{x['flag']} {x['name']} ({x['score']:.2f})" for x in top)

    def s_rfq():
        p = parse(rfq_text, today=today, use_llm=use_llm)
        ctx["rfq"] = p
        n = len(p.fields)
        finding = f"Extracted {n} fields with source highlights; {len(p.missing_questions)} clarifying questions ready."
        if p.suspicious:
            finding += f" Ignored {len(p.suspicious)} hidden instruction(s)."
        return p.model_dump(), finding

    def s_buyers():
        cap = prof["capability"]
        base_rfq: RfqParse = ctx["rfq"]
        qi = quote_inputs(base_rfq, prof)
        floor = float(reversequote.evaluate(qi).walk_away_price)
        maker = matching.MakerProfile(
            product_description=cap["product_description"],
            monthly_capacity_units=cap["monthly_capacity_units"],
            certifications=[c["code"] for c in cap["certifications"]],
            floor_price_usd=floor,
            served_regions=[],
        )
        bs = seeds.buyer_signals()
        needs = [
            matching.BuyerNeed(**{k: s.get(k) for k in matching.BuyerNeed.model_fields if k in s} | {"id": s["id"]}) for s in bs["signals"]
        ]
        ranked = matching.rank(maker, needs)
        by_id = {s["id"]: s for s in bs["signals"]}
        rows = [{"signal": by_id[r.buyer_id], "match": r.model_dump()} for r in ranked]
        best = rows[0]
        return {
            "provenance": bs["_meta"]["provenance"],
            "floor_price_usd": floor,
            "matches": rows,
        }, f"{len(rows)} buyer signals scored; best match {round(best['match']['score']*100)}%: {best['signal']['buyer_label']}."

    def s_feas():
        p: RfqParse = ctx["rfq"]
        cap = prof["capability"]
        fc = feasibility.FactoryCapability(
            monthly_capacity_units=cap["monthly_capacity_units"],
            committed_units_per_month=cap.get("committed_units_per_month", 0),
            process_stages=cap["process_stages"],
            materials_available=cap["materials_available"],
            certifications=[c["code"] for c in cap["certifications"]],
            lead_time_days_min=cap["lead_time_days_min"],
        )
        qty = int(p.fields["quantity"].normalized) if "quantity" in p.fields else 1000
        dest = p.fields["destination"].value if "destination" in p.fields else None
        req = feasibility.OrderRequirement(
            quantity=qty,
            days_until_deadline=p.days_until_deadline,
            required_stages=p.required_stages,
            required_certifications=p.required_certifications,
            transit_days=TRANSIT_DAYS.get(compliance.market_code(dest), 28),
        )
        r = feasibility.check(fc, req)
        ctx["feas"] = r
        return r.model_dump(), r.summary

    def s_pricing():
        p: RfqParse = ctx["rfq"]
        qi = quote_inputs(p, prof)
        ctx["qi"] = qi
        q = reversequote.evaluate(qi)
        ctx["quote"] = q
        assumed = "target_price" not in p.fields
        out = {"inputs": qi.model_dump(mode="json"), "result": q.model_dump(mode="json"), "target_assumed": assumed}
        return out, (
            ("No target price in the inquiry — using a USD 9.00 placeholder. " if assumed else "")
            + f"Target {q.currency} {q.evaluated_price} → margin {float(q.margin_pct)*100+1e-9:.1f}% ({q.verdict}). "
            f"Break-even {q.break_even_price}, walk-away {q.walk_away_price}, open at {q.anchor_price}."
        )

    def s_compliance():
        p: RfqParse = ctx["rfq"]
        dest = p.fields["destination"].value if "destination" in p.fields else None
        product_text = (p.fields["product"].value if "product" in p.fields else "") + " " + (p.product_family or "")
        r = compliance.analyse(
            p.product_family or prof["capability"]["product_families"][0],
            product_text,
            dest or "DE",
            prof["capability"]["certifications"],
            p.required_certifications,
            today=today,
        )
        ctx["comp"] = r
        return r.model_dump(), r.summary + f" HS suggestion: {r.hs_candidates[0].code} (verify)."

    def s_trust():
        p: RfqParse = ctx["rfq"]
        qty = int(p.fields["quantity"].normalized) if "quantity" in p.fields else None
        has_specs = "material" in p.fields or "size" in p.fields
        r = trust.assess(rfq_text, sender, qty, has_specs)
        ctx["trust"] = r
        return r.model_dump(), f"Risk level {r.risk_level}" + (
            f": {', '.join(f.label for f in r.flags)}." if r.flags else " — no red flags found."
        )

    def s_sim():
        p: RfqParse = ctx["rfq"]
        qi = ctx.get("qi") or quote_inputs(p, prof)
        comp = ctx.get("comp")
        missing = bool(comp and any(i.blocks_deal for i in comp.items))
        al = results.get("alliance")
        plan_note = ""
        if al and al.get("needed") and al["result"]["feasible"]:
            # Simulate the alliance plan: partners share production so it fits inside the window (with a 30% time buffer).
            qi = qi.model_copy(update={"production_days": max(int(al["request"]["deadline_days"] * 0.7), 20)})
            plan_note = " (with the Factory Alliance plan)"
        d = deal_inputs(qi, p.days_until_deadline, missing)
        base = simulator.simulate(d)
        mit = simulator.mitigations(d, base)
        ctx["sim"] = base
        best = min(mit, key=lambda m: (m.result.prob_loss, -m.result.p50)) if mit else None
        out = {"inputs": d.model_dump(), "result": base.model_dump(), "mitigations": [m.model_dump() for m in mit]}
        msg = (
            f"Loss probability {base.prob_loss*100:.1f}%, late-delivery {base.prob_late*100:.0f}%, "
            f"P50 profit PKR {base.p50:,.0f}{plan_note}."
        )
        out["plan"] = "alliance" if plan_note else "solo"
        if best:
            msg += f" Best fix: {best.label} → loss {best.result.prob_loss*100:.1f}%."
        return out, msg

    def s_alliance():
        p: RfqParse = ctx["rfq"]
        feas = ctx.get("feas")
        qi = ctx.get("qi") or quote_inputs(p, prof)
        if feas is not None and not feas.exceeds_capacity:
            return {"needed": False}, "Not needed — your factory can handle this order alone."
        req, partners = alliance_request(p, qi)
        res = alliance_engine.solve(req, partners)
        mat = _materials_usd(qi)
        q = ctx.get("quote")
        fixed_pu = float(q.fixed_costs_per_order) / qi.quantity if q is not None else 0.0
        # Joint cost = partner conversion cost (CP-SAT) + materials & packaging + per-order fixed costs spread per unit
        joint = round(res.cost_per_unit_usd + mat + fixed_pu, 2) if res.feasible else None
        out = {
            "needed": True,
            "request": req.model_dump(),
            "result": res.model_dump(),
            "materials_usd_per_unit": round(mat, 2),
            "joint_cost_per_unit_usd": joint,
            "partners": [pp.model_dump() for pp in partners],
        }
        if not res.feasible:
            return out, "No feasible consortium within the deadline — negotiate staged delivery."
        names = sorted({a.factory_name for a in res.allocations})
        return out, f"{len(names)} workshops can fill {qi.quantity:,} units together: {', '.join(names)}. Joint cost ≈ USD {joint}/unit."

    def s_package():
        q = ctx.get("quote")
        sim = ctx.get("sim")
        tr = ctx.get("trust")
        comp = ctx.get("comp")
        feas = ctx.get("feas")
        reasons, conditions = [], []
        decision = "GO"
        p = ctx.get("rfq")
        makes = prof["capability"]["product_families"]
        if p is not None and p.product_family and p.product_family not in makes:
            decision = "NO-GO"
            reasons.append(
                f"This inquiry is for {p.product_family}, but your profile makes {makes[0]}. "
                "The price figures use your costs for a different product, so do not quote from them."
            )
        elif feas is not None and any(c.key == "stages" and c.status == feasibility.Status.FAIL for c in feas.constraints):
            decision = "GO WITH CONDITIONS"
            conditions.append("Some process stages are not in-house — arrange a partner or subcontractor first.")
        if tr and tr.risk_level == "HIGH":
            decision = "NO-GO"
            reasons.append("High scam-risk indicators in the inquiry.")
        if q is not None:
            if q.verdict == "LOSS":
                decision = "NO-GO" if decision != "NO-GO" else decision
                reasons.append(f"Target price is below break-even ({q.break_even_price}).")
            elif q.verdict in ("THIN",):
                decision = "GO WITH CONDITIONS" if decision == "GO" else decision
                conditions.append(f"Counter-offer at {q.anchor_price}; do not go below {q.walk_away_price}.")
            elif q.verdict == "WORKABLE":
                decision = "GO WITH CONDITIONS" if decision == "GO" else decision
                conditions.append(f"Open at {q.currency} {q.anchor_price} and hold your walk-away of {q.walk_away_price}.")
        if feas is not None and feas.exceeds_capacity:
            decision = "GO WITH CONDITIONS" if decision == "GO" else decision
            conditions.append("Capacity is short — use the Factory Alliance plan or negotiate staged delivery.")
        if comp is not None:
            for i in comp.items:
                if i.blocks_deal:
                    decision = "GO WITH CONDITIONS" if decision == "GO" else decision
                    conditions.append(f"Close compliance gap: {i.requirement}.")
        if sim is not None and sim.prob_loss > 0.10:
            decision = "GO WITH CONDITIONS" if decision == "GO" else decision
            conditions.append(f"Loss risk is {sim.prob_loss*100:.0f}% — ask for a higher advance or L/C at sight.")
        elapsed = round(time.perf_counter() - t_start, 2)
        pkg = {
            "decision": decision,
            "reasons": reasons,
            "conditions": conditions,
            "documents": ["quotation", "spec_sheet", "outreach_email", "whatsapp_summary", "export_package"],
            "elapsed_seconds": elapsed,
        }
        ctx["package"] = pkg
        return pkg, f"Decision: {decision}. Prepared in {elapsed} s."

    order = [
        ("dna", s_dna),
        ("markets", s_markets),
        ("rfq", s_rfq),
        ("buyers", s_buyers),
        ("feasibility", s_feas),
        ("pricing", s_pricing),
        ("compliance", s_compliance),
        ("trust", s_trust),
        ("alliance", s_alliance),
        ("simulation", s_sim),
        ("package", s_package),
    ]
    yield {
        "type": "start",
        "stages": [{"key": k, "label": lbl} for k, lbl, _ in sorted(STAGES, key=lambda s: [o[0] for o in order].index(s[0]))],
    }
    for key, fn in order:
        yield from stage(key, fn)
    yield {
        "type": "result",
        "results": results,
        "elapsed_seconds": round(time.perf_counter() - t_start, 2),
        "llm_used": bool(ctx.get("rfq") and "llm" in ctx["rfq"].extractor_used),
    }
