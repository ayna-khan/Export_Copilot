"""ReverseQuote — deterministic export pricing engine.

Works backwards from the buyer's target price to tell the maker:
landed cost per unit, break-even price, minimum viable quantity, margin at
target, walk-away price, anchor price and a concession ladder.

All money is ``Decimal``. Factory costs are entered in PKR, the buyer price in
the quote currency (USD by default); the FX rate is an explicit, user-editable
input with its own source label. The LLM never touches these numbers.

Price-dependent costs (FX buffer, commission, insurance, financing on the
balance) are modelled as rates of price so break-even can be solved exactly:

    price = C_fixed_per_unit + price * r   =>   price = C / (1 - r)
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
from enum import Enum

from pydantic import BaseModel, Field, field_validator, model_validator

from engines.provenance import TraceStep

D0 = Decimal("0")
D1 = Decimal("1")
CENT = Decimal("0.01")
DAYS_PER_YEAR = Decimal("365")


def q2(x: Decimal) -> Decimal:
    return x.quantize(CENT, rounding=ROUND_HALF_UP)


def q4(x: Decimal) -> Decimal:
    return x.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)


class Incoterm(str, Enum):
    EXW = "EXW"
    FCA = "FCA"
    FOB = "FOB"
    CFR = "CFR"
    CIF = "CIF"
    DAP = "DAP"
    DDP = "DDP"


# Which cost blocks the SELLER pays under each Incoterm (Incoterms 2020 summary).
# inland = factory -> port/handover; docs = export clearance; main = international
# freight; ins = cargo insurance; dest = destination delivery; duty = import duties.
INCOTERM_SCOPE: dict[Incoterm, dict[str, bool]] = {
    Incoterm.EXW: dict(inland=False, docs=False, main=False, ins=False, dest=False, duty=False),
    Incoterm.FCA: dict(inland=True, docs=True, main=False, ins=False, dest=False, duty=False),
    Incoterm.FOB: dict(inland=True, docs=True, main=False, ins=False, dest=False, duty=False),
    Incoterm.CFR: dict(inland=True, docs=True, main=True, ins=False, dest=False, duty=False),
    Incoterm.CIF: dict(inland=True, docs=True, main=True, ins=True, dest=False, duty=False),
    Incoterm.DAP: dict(inland=True, docs=True, main=True, ins=True, dest=True, duty=False),
    Incoterm.DDP: dict(inland=True, docs=True, main=True, ins=True, dest=True, duty=True),
}


class BalanceTerms(str, Enum):
    """How the non-advance part of the price is paid."""

    LC_AT_SIGHT = "LC_AT_SIGHT"  # paid on presentation of compliant documents
    CAD = "CAD"  # cash against documents (after arrival)
    NET_30 = "NET_30"
    NET_60 = "NET_60"
    NET_90 = "NET_90"


def balance_delay_days(terms: BalanceTerms, transit_days: int) -> int:
    """Days after shipment until the balance arrives (documented assumption)."""
    return {
        BalanceTerms.LC_AT_SIGHT: 10,  # document presentation + bank checking
        BalanceTerms.CAD: transit_days + 5,
        BalanceTerms.NET_30: 30,
        BalanceTerms.NET_60: 60,
        BalanceTerms.NET_90: 90,
    }[terms]


class BomLine(BaseModel):
    name: str
    qty_per_unit: Decimal = Field(gt=0)
    unit: str = "pcs"
    unit_price_pkr: Decimal = Field(ge=0)


class LabourStage(BaseModel):
    name: str
    minutes_per_unit: Decimal = Field(ge=0)
    wage_pkr_per_minute: Decimal = Field(ge=0)


class QuoteInputs(BaseModel):
    product: str
    quantity: int = Field(gt=0)
    currency: str = "USD"
    target_price: Decimal = Field(gt=0, description="Buyer's target price per unit, quote currency")
    fx_pkr_per_unit_currency: Decimal = Field(gt=0, description="PKR per 1 unit of quote currency")
    fx_source: str = "User-entered"
    incoterm: Incoterm = Incoterm.FOB

    bom: list[BomLine]
    waste_pct: Decimal = Field(default=Decimal("0.05"), ge=0, lt=1)
    labour: list[LabourStage]
    overhead_pct_of_direct: Decimal = Field(default=Decimal("0.15"), ge=0)
    packaging_pkr_per_unit: Decimal = Field(default=D0, ge=0)

    # Per-shipment logistics (PKR), spread over the quantity
    inland_freight_pkr_per_shipment: Decimal = Field(default=D0, ge=0)
    export_docs_pkr_per_shipment: Decimal = Field(default=D0, ge=0)
    # International freight (quote currency per unit) and insurance rate on invoice value
    main_freight_per_unit: Decimal = Field(default=D0, ge=0)
    insurance_pct_of_price: Decimal = Field(default=Decimal("0.005"), ge=0, lt=1)
    destination_delivery_per_unit: Decimal = Field(default=D0, ge=0)
    import_duty_pct_of_price: Decimal = Field(default=D0, ge=0, lt=1)

    # Payment & financing
    advance_pct: Decimal = Field(default=Decimal("0.30"), ge=0, le=1)
    balance_terms: BalanceTerms = BalanceTerms.LC_AT_SIGHT
    production_days: int = Field(default=30, ge=0)
    transit_days: int = Field(default=25, ge=0)
    annual_finance_rate: Decimal = Field(default=Decimal("0.20"), ge=0, lt=1)

    fx_volatility_buffer_pct: Decimal = Field(default=Decimal("0.02"), ge=0, lt=1)
    commission_pct: Decimal = Field(default=D0, ge=0, lt=1)

    certification_cost_pkr: Decimal = Field(default=D0, ge=0)
    cert_expected_units_over_validity: int = Field(default=1, gt=0)

    # Fixed per-order costs (PKR): tooling, setup, samples
    tooling_setup_pkr_per_order: Decimal = Field(default=D0, ge=0)
    samples_pkr_per_order: Decimal = Field(default=D0, ge=0)

    min_margin_pct: Decimal = Field(default=Decimal("0.08"), ge=0, lt=1, description="Walk-away margin")
    target_margin_pct: Decimal = Field(default=Decimal("0.18"), ge=0, lt=1)
    negotiation_headroom_pct: Decimal = Field(default=Decimal("0.05"), ge=0, lt=1)

    @field_validator("bom")
    @classmethod
    def _bom_not_empty(cls, v: list[BomLine]) -> list[BomLine]:
        if not v:
            raise ValueError("Bill of materials is missing — add at least one material line.")
        return v

    @model_validator(mode="after")
    def _margins_order(self) -> QuoteInputs:
        if self.min_margin_pct > self.target_margin_pct:
            raise ValueError("Walk-away margin cannot be higher than target margin.")
        return self


class WaterfallLine(BaseModel):
    key: str
    label: str
    amount: Decimal  # quote currency per unit, at the evaluated price
    kind: str  # "variable" | "price_rate" | "fixed_per_order"
    formula: str


class Concession(BaseModel):
    key: str
    label: str
    cost_to_maker_per_unit: Decimal
    value_to_buyer: str  # high / medium / low (rule-based estimate)
    value_score: int
    ratio: Decimal
    explanation: str


class QuoteResult(BaseModel):
    currency: str
    evaluated_price: Decimal
    quantity: int
    waterfall: list[WaterfallLine]
    variable_cost_per_unit: Decimal  # excl. price-rate costs and per-order fixed
    price_rate_total: Decimal  # sum of costs expressed as fraction of price
    fixed_costs_per_order: Decimal
    landed_cost_per_unit: Decimal
    break_even_price: Decimal
    margin_per_unit: Decimal
    margin_pct: Decimal
    walk_away_price: Decimal
    anchor_price: Decimal
    min_viable_quantity: int | None
    min_viable_quantity_note: str
    verdict: str
    concessions: list[Concession]
    strategies: list[str]
    trace: list[TraceStep]
    warnings: list[str]


def _cost_structure(inp: QuoteInputs) -> tuple[list[WaterfallLine], Decimal, Decimal, Decimal, list[TraceStep]]:
    """Return (lines, variable per unit incl. financing, price rate, fixed per order incl. financing, trace).

    Price-rate lines carry their *rate* in ``amount`` here; amounts are filled at a price later.
    """
    fx = inp.fx_pkr_per_unit_currency
    qty = Decimal(inp.quantity)
    scope = INCOTERM_SCOPE[inp.incoterm]
    trace: list[TraceStep] = []
    lines: list[WaterfallLine] = []

    bom_pkr = sum((b.qty_per_unit * b.unit_price_pkr for b in inp.bom), D0)
    materials_pkr = bom_pkr * (D1 + inp.waste_pct)
    labour_pkr = sum((s.minutes_per_unit * s.wage_pkr_per_minute for s in inp.labour), D0)
    overhead_pkr = (materials_pkr + labour_pkr) * inp.overhead_pct_of_direct
    trace.append(
        TraceStep(
            key="materials",
            label="Materials",
            formula="Σ(BOM qty × unit price) × (1 + waste%)",
            inputs={"bom_pkr": str(q2(bom_pkr)), "waste_pct": str(inp.waste_pct)},
            value=str(q2(materials_pkr)),
            unit="PKR/unit",
        )
    )
    trace.append(
        TraceStep(
            key="labour",
            label="Labour",
            formula="Σ(stage minutes × wage per minute)",
            inputs={s.name: f"{s.minutes_per_unit} min × {s.wage_pkr_per_minute}" for s in inp.labour},
            value=str(q2(labour_pkr)),
            unit="PKR/unit",
        )
    )
    trace.append(
        TraceStep(
            key="overhead",
            label="Overhead",
            formula="(materials + labour) × overhead%",
            inputs={"overhead_pct": str(inp.overhead_pct_of_direct)},
            value=str(q2(overhead_pkr)),
            unit="PKR/unit",
        )
    )

    def add(key: str, label: str, pkr_per_unit: Decimal, formula: str) -> Decimal:
        amt = pkr_per_unit / fx
        lines.append(WaterfallLine(key=key, label=label, amount=amt, kind="variable", formula=formula))
        return amt

    variable = D0
    variable += add("materials", "Materials (incl. waste)", materials_pkr, "Σ(BOM qty × price) × (1+waste%) ÷ FX")
    variable += add("labour", "Labour", labour_pkr, "Σ(minutes × wage/min) ÷ FX")
    variable += add("overhead", "Overhead", overhead_pkr, "(materials + labour) × overhead% ÷ FX")
    variable += add("packaging", "Packaging", inp.packaging_pkr_per_unit, "packaging PKR/unit ÷ FX")
    cert_pu = inp.certification_cost_pkr / Decimal(inp.cert_expected_units_over_validity)
    if cert_pu > 0:
        variable += add("cert", "Certification (amortised)", cert_pu, "cert cost ÷ expected units over validity ÷ FX")
    if scope["main"] and inp.main_freight_per_unit > 0:
        lines.append(
            WaterfallLine(
                key="main_freight",
                label="International freight",
                amount=inp.main_freight_per_unit,
                kind="variable",
                formula=f"freight/unit (seller pays under {inp.incoterm.value})",
            )
        )
        variable += inp.main_freight_per_unit
    if scope["dest"] and inp.destination_delivery_per_unit > 0:
        lines.append(
            WaterfallLine(
                key="dest",
                label="Destination delivery",
                amount=inp.destination_delivery_per_unit,
                kind="variable",
                formula=f"delivery/unit (seller pays under {inp.incoterm.value})",
            )
        )
        variable += inp.destination_delivery_per_unit

    # Per-order fixed costs (quote currency)
    fixed_pkr = inp.tooling_setup_pkr_per_order + inp.samples_pkr_per_order
    if scope["inland"]:
        fixed_pkr += inp.inland_freight_pkr_per_shipment
    if scope["docs"]:
        fixed_pkr += inp.export_docs_pkr_per_shipment
    fixed = fixed_pkr / fx
    lines.append(
        WaterfallLine(
            key="fixed",
            label="Setup, samples, inland freight & export docs (per order ÷ qty)",
            amount=fixed / qty,
            kind="fixed_per_order",
            formula="(tooling + samples + inland freight + export docs) ÷ FX ÷ quantity",
        )
    )
    trace.append(
        TraceStep(
            key="fixed_per_order",
            label="Fixed costs per order",
            formula="tooling + samples + inland + docs (by Incoterm)",
            inputs={"incoterm": inp.incoterm.value, "fixed_pkr": str(q2(fixed_pkr))},
            value=str(q2(fixed)),
            unit=f"{inp.currency}/order",
        )
    )

    # Price-rate costs
    rates: list[tuple[str, str, Decimal, str]] = [
        ("fx_buffer", "FX volatility buffer", inp.fx_volatility_buffer_pct, "price × FX buffer%"),
        ("commission", "Agent / buyer commission", inp.commission_pct, "price × commission%"),
    ]
    if scope["ins"]:
        rates.append(("insurance", "Cargo insurance", inp.insurance_pct_of_price, "price × insurance%"))
    if scope["duty"]:
        rates.append(("duty", "Import duty (DDP)", inp.import_duty_pct_of_price, "price × duty%"))
    # Financing: cash tied up for the non-advance share of cost. Modelled on the
    # direct cost (variable + fixed/qty), days = production + balance delay.
    days = Decimal(inp.production_days + balance_delay_days(inp.balance_terms, inp.transit_days))
    finance_factor = (D1 - inp.advance_pct) * inp.annual_finance_rate * days / DAYS_PER_YEAR
    finance_pu = (variable + fixed / qty) * finance_factor
    # Financing scales both parts: variable cost and per-order fixed cost.
    fixed_financed = fixed * (D1 + finance_factor)
    lines.append(
        WaterfallLine(
            key="financing",
            label="Financing (cash tied up)",
            amount=finance_pu,
            kind="variable",
            formula="direct cost × (1 − advance%) × annual rate × days ÷ 365",
        )
    )
    trace.append(
        TraceStep(
            key="financing",
            label="Financing cost",
            formula="direct cost × (1 − advance%) × rate × days/365",
            inputs={
                "advance_pct": str(inp.advance_pct),
                "annual_rate": str(inp.annual_finance_rate),
                "days_cash_tied": int(days),
                "balance_terms": inp.balance_terms.value,
            },
            value=str(q4(finance_pu)),
            unit=f"{inp.currency}/unit",
        )
    )
    variable_financed = variable * (D1 + finance_factor)

    price_rate = D0
    for key, label, rate, formula in rates:
        if rate > 0:
            lines.append(WaterfallLine(key=key, label=label, amount=rate, kind="price_rate", formula=formula))
            price_rate += rate
    return lines, variable_financed, price_rate, fixed_financed, trace


def evaluate(inp: QuoteInputs, price: Decimal | None = None) -> QuoteResult:
    """Evaluate the full quote at ``price`` (defaults to the buyer's target)."""
    price = inp.target_price if price is None else price
    if price <= 0:
        raise ValueError("Price must be positive.")
    qty = Decimal(inp.quantity)
    lines, var_pu, rate, fixed, trace = _cost_structure(inp)
    warnings: list[str] = []
    if rate >= D1:
        raise ValueError("Price-linked costs (buffer + commission + insurance + duty) reach 100% of price.")

    # Fill amounts for price-rate lines at the evaluated price
    out_lines: list[WaterfallLine] = []
    for ln in lines:
        if ln.kind == "price_rate":
            out_lines.append(ln.model_copy(update={"amount": q4(ln.amount * price)}))
        else:
            out_lines.append(ln.model_copy(update={"amount": q4(ln.amount)}))

    c_per_unit = var_pu + fixed / qty  # cost excluding price-rate parts
    landed = c_per_unit + rate * price
    break_even = c_per_unit / (D1 - rate)
    margin = price - landed
    margin_pct = margin / price
    walk_away = c_per_unit / (D1 - rate - inp.min_margin_pct) if rate + inp.min_margin_pct < 1 else Decimal("Infinity")
    target_p = c_per_unit / (D1 - rate - inp.target_margin_pct) if rate + inp.target_margin_pct < 1 else Decimal("Infinity")
    anchor = target_p * (D1 + inp.negotiation_headroom_pct)

    # Minimum viable quantity: fixed / (price - variable - price*rate)
    contrib = price * (D1 - rate) - var_pu
    if contrib > 0:
        mvq = int((fixed / contrib).to_integral_value(rounding="ROUND_CEILING"))
        mvq_note = f"Below {mvq:,} units the fixed order costs are not covered at this price."
    else:
        mvq = None
        mvq_note = "Not viable at this price: each unit loses money before fixed costs."

    if margin_pct >= inp.target_margin_pct:
        verdict = "GOOD"
    elif margin_pct >= inp.min_margin_pct:
        verdict = "WORKABLE"
    elif margin > 0:
        verdict = "THIN"
    else:
        verdict = "LOSS"

    trace += [
        TraceStep(
            key="landed",
            label="Landed cost per unit",
            formula="variable (incl. financing) + fixed ÷ qty + price × rates",
            inputs={"variable": str(q4(var_pu)), "fixed_per_unit": str(q4(fixed / qty)), "price_rates": str(q4(rate)), "price": str(price)},
            value=str(q2(landed)),
            unit=f"{inp.currency}/unit",
        ),
        TraceStep(
            key="break_even",
            label="Break-even price",
            formula="C ÷ (1 − price rates)",
            inputs={"C": str(q4(c_per_unit)), "rates": str(q4(rate))},
            value=str(q2(break_even)),
            unit=f"{inp.currency}/unit",
        ),
        TraceStep(
            key="walk_away",
            label="Walk-away price",
            formula="C ÷ (1 − rates − min margin%)",
            inputs={"min_margin": str(inp.min_margin_pct)},
            value=str(q2(walk_away)) if walk_away.is_finite() else "∞",
            unit=f"{inp.currency}/unit",
        ),
        TraceStep(
            key="anchor",
            label="Anchor (opening) price",
            formula="C ÷ (1 − rates − target margin%) × (1 + headroom%)",
            inputs={"target_margin": str(inp.target_margin_pct), "headroom": str(inp.negotiation_headroom_pct)},
            value=str(q2(anchor)) if anchor.is_finite() else "∞",
            unit=f"{inp.currency}/unit",
        ),
        TraceStep(
            key="margin",
            label="Margin at evaluated price",
            formula="(price − landed) ÷ price",
            inputs={"price": str(price), "landed": str(q2(landed))},
            value=str(q4(margin_pct)),
            unit="ratio",
        ),
    ]

    if inp.fx_source.lower().startswith("user"):
        warnings.append("FX rate is user-entered — confirm today's rate with your bank before sending the quote.")
    if mvq is not None and mvq > inp.quantity:
        warnings.append(f"Order quantity {inp.quantity:,} is below the minimum viable quantity {mvq:,}.")

    return QuoteResult(
        currency=inp.currency,
        evaluated_price=price,
        quantity=inp.quantity,
        waterfall=out_lines,
        variable_cost_per_unit=q4(var_pu),
        price_rate_total=q4(rate),
        fixed_costs_per_order=q2(fixed),
        landed_cost_per_unit=q2(landed),
        break_even_price=q2(break_even),
        margin_per_unit=q2(margin),
        margin_pct=q4(margin_pct),
        walk_away_price=q2(walk_away) if walk_away.is_finite() else Decimal("0"),
        anchor_price=q2(anchor) if anchor.is_finite() else Decimal("0"),
        min_viable_quantity=mvq,
        min_viable_quantity_note=mvq_note,
        verdict=verdict,
        concessions=concession_ladder(inp, price),
        strategies=strategies(inp, price, break_even, walk_away, anchor),
        trace=trace,
        warnings=warnings,
    )


def _landed_at(inp: QuoteInputs, price: Decimal) -> Decimal:
    _, var_pu, rate, fixed, _ = _cost_structure(inp)
    return var_pu + fixed / Decimal(inp.quantity) + rate * price


def concession_ladder(inp: QuoteInputs, price: Decimal) -> list[Concession]:
    """Rank tradeable concessions by value-to-buyer ÷ cost-to-maker.

    Cost-to-maker is computed by re-running the cost model with the concession
    applied; value-to-buyer is a documented rule-based score (3=high,2=med,1=low).
    """
    base = _landed_at(inp, price)
    candidates: list[tuple[str, str, QuoteInputs, int, str]] = []

    def variant(**kw: object) -> QuoteInputs:
        return inp.model_copy(update=kw)

    if inp.advance_pct > 0:
        candidates.append(
            (
                "lower_advance",
                "Reduce advance by 10 points",
                variant(advance_pct=max(D0, inp.advance_pct - Decimal("0.10"))),
                2,
                "Buyers value keeping their cash; costs you only the extra financing.",
            )
        )
    order = [BalanceTerms.LC_AT_SIGHT, BalanceTerms.CAD, BalanceTerms.NET_30, BalanceTerms.NET_60, BalanceTerms.NET_90]
    i = order.index(inp.balance_terms)
    if i + 1 < len(order):
        candidates.append(
            (
                "longer_terms",
                f"Offer {order[i+1].value.replace('_', ' ')} instead of {inp.balance_terms.value.replace('_', ' ')}",
                variant(balance_terms=order[i + 1]),
                3,
                "Longer payment terms are highly valued by importers; the cost is financing days.",
            )
        )
    candidates.append(
        (
            "packaging",
            "Upgrade to retail-ready packaging",
            variant(packaging_pkr_per_unit=inp.packaging_pkr_per_unit + Decimal("40")),
            2,
            "Retail-ready packing saves the buyer re-packing labour (assumes +PKR 40/unit).",
        )
    )
    candidates.append(
        (
            "free_samples",
            "Free pre-production samples",
            variant(samples_pkr_per_order=inp.samples_pkr_per_order + Decimal("15000")),
            1,
            "Goodwill gesture; small one-off cost spread over the order (assumes PKR 15,000).",
        )
    )
    candidates.append(("price_1pct", "1% price discount", inp, 2, "Direct price cut: every point comes straight off your margin."))

    out: list[Concession] = []
    for key, label, v, score, why in candidates:
        cost = (price * Decimal("0.01")) if key == "price_1pct" else (_landed_at(v, price) - base)
        cost = max(cost, Decimal("0.0001"))
        ratio = Decimal(score) / cost
        out.append(
            Concession(
                key=key,
                label=label,
                cost_to_maker_per_unit=q4(cost),
                value_to_buyer={3: "high", 2: "medium", 1: "low"}[score],
                value_score=score,
                ratio=q4(ratio),
                explanation=why,
            )
        )
    out.sort(key=lambda c: c.ratio, reverse=True)
    return out


def strategies(inp: QuoteInputs, price: Decimal, break_even: Decimal, walk_away: Decimal, anchor: Decimal) -> list[str]:
    """Rule-based pricing strategy options (numbers come from the engine, not an LLM)."""
    cur = inp.currency
    s: list[str] = []
    if price < break_even:
        s.append(
            f"The buyer's target ({cur} {q2(price)}) is below your break-even ({cur} {q2(break_even)}). "
            f"Counter at {cur} {q2(anchor)} and explain your quality, or reduce cost (material choice, Incoterm FOB instead of CIF)."
        )
    elif price < walk_away:
        s.append(
            f"Target is above break-even but below your walk-away ({cur} {q2(walk_away)}). "
            f"Ask for better terms (higher advance, L/C at sight) or a larger quantity before accepting."
        )
    else:
        s.append(f"Target is above your walk-away price. You can accept, or open at {cur} {q2(anchor)} and settle near the target.")
    s.append(
        f"Quantity tiers: quote a lower price for larger orders — fixed costs ({cur} {q2(_cost_structure(inp)[3])}/order) spread further."
    )
    if inp.advance_pct < Decimal("0.30"):
        s.append("Ask for at least 30% advance to cover materials — it lowers your financing cost and scam risk.")
    return s
