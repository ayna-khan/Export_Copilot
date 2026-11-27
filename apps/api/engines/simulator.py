"""Deal Simulator — Export Pre-Mortem (seeded Monte-Carlo).

Simulates a deal before acceptance. Profit is computed in PKR because that is
how the maker experiences it: revenue arrives in the quote currency and is
converted at the FX rate on the day of receipt, costs are paid in PKR.

All distribution defaults are labelled SIMULATED ASSUMPTION and are editable.
Same seed + same inputs => identical results (tested).
Floats are used here (not Decimal) because outputs are distributions, not
quoted prices; nothing from this module is printed on a quotation.
"""

from __future__ import annotations

import numpy as np
from pydantic import BaseModel, Field


class Assumptions(BaseModel):
    """Distribution parameters. Every field is a SIMULATED ASSUMPTION."""

    prod_delay_min_days: float = 0
    prod_delay_mode_days: float = 5
    prod_delay_max_days: float = 25
    capacity_shortfall_prob: float = Field(default=0.10, ge=0, le=1)
    capacity_shortfall_extra_days: float = 14
    fx_annual_drift: float = 0.0  # expected log change per year of PKR per USD
    fx_annual_vol: float = Field(default=0.10, ge=0)
    material_shock_mean: float = 0.03
    material_shock_sd: float = Field(default=0.06, ge=0)
    payment_delay_days: list[float] = Field(default_factory=lambda: [0, 15, 45])
    payment_delay_probs: list[float] = Field(default_factory=lambda: [0.70, 0.22, 0.06])
    payment_default_prob: float = Field(default=0.02, ge=0, le=1)  # balance never paid
    defect_beta_a: float = Field(default=2.0, gt=0)
    defect_beta_b: float = Field(default=60.0, gt=0)  # mean ≈ 3.2% defects
    rework_cost_share: float = Field(default=0.5, ge=0, le=1)  # share of defects reworked vs rejected
    ship_delay_min_days: float = 0
    ship_delay_mode_days: float = 3
    ship_delay_max_days: float = 15
    missing_cert_rejection_prob: float = Field(default=0.0, ge=0, le=1)
    late_penalty_pct_per_week: float = Field(default=0.01, ge=0)
    late_penalty_cap_pct: float = Field(default=0.10, ge=0)


class DealInputs(BaseModel):
    quantity: int = Field(gt=0)
    price_per_unit: float = Field(gt=0)  # quote currency
    fx_pkr: float = Field(gt=0)  # PKR per quote-currency unit at signing
    materials_pkr_per_unit: float = Field(ge=0)
    labour_pkr_per_unit: float = Field(ge=0)
    overhead_pkr_per_unit: float = Field(ge=0)
    logistics_pkr_per_order: float = Field(default=0, ge=0)
    other_fixed_pkr_per_order: float = Field(default=0, ge=0)
    advance_pct: float = Field(default=0.30, ge=0, le=1)
    balance_delay_days: int = Field(default=10, ge=0)  # after shipment
    production_days: int = Field(default=45, gt=0)
    transit_days: int = Field(default=25, ge=0)
    deadline_days: int = Field(default=90, gt=0)  # from signing to delivery at destination
    missing_certifications: bool = False
    staged_shipments: int = Field(default=1, ge=1, le=4)
    runs: int = Field(default=5000, ge=100, le=50000)
    seed: int = 42
    assumptions: Assumptions = Field(default_factory=Assumptions)


class TornadoBar(BaseModel):
    factor: str
    low_profit: float
    high_profit: float
    swing: float


class CashPoint(BaseModel):
    day: int
    p50_cumulative: float
    p10_cumulative: float


class SimResult(BaseModel):
    seed: int
    runs: int
    expected_profit_pkr: float
    p10: float
    p50: float
    p90: float
    prob_loss: float
    prob_late: float
    peak_cash_gap_p50: float
    peak_cash_gap_p90: float
    histogram: list[dict]
    tornado: list[TornadoBar]
    cash_timeline: list[CashPoint]
    base_profit_pkr: float


def _tri(rng: np.random.Generator, lo: float, mode: float, hi: float, n: int) -> np.ndarray:
    if hi <= lo:
        return np.full(n, lo)
    mode = min(max(mode, lo), hi)
    return rng.triangular(lo, mode, hi, n)


def _profit_vectorised(d: DealInputs, a: Assumptions, rng: np.random.Generator, n: int) -> dict[str, np.ndarray]:
    q = d.quantity
    prod_delay = _tri(rng, a.prod_delay_min_days, a.prod_delay_mode_days, a.prod_delay_max_days, n)
    shortfall = rng.random(n) < a.capacity_shortfall_prob
    prod_delay = prod_delay + shortfall * a.capacity_shortfall_extra_days
    ship_delay = _tri(rng, a.ship_delay_min_days, a.ship_delay_mode_days, a.ship_delay_max_days, n)

    probs = np.array(a.payment_delay_probs, dtype=float)
    probs = probs / probs.sum()
    pay_delay = rng.choice(np.array(a.payment_delay_days, dtype=float), size=n, p=probs)
    default = rng.random(n) < a.payment_default_prob

    ship_day = d.production_days + prod_delay
    arrive_day = ship_day + d.transit_days + ship_delay
    balance_day = ship_day + d.balance_delay_days + pay_delay

    # FX at receipt of balance (log-normal random walk)
    t_years = balance_day / 365.0
    fx_bal = d.fx_pkr * np.exp(a.fx_annual_drift * t_years + a.fx_annual_vol * np.sqrt(t_years) * rng.standard_normal(n))

    shock = np.clip(rng.normal(a.material_shock_mean, a.material_shock_sd, n), -0.10, 0.60)
    defects = rng.beta(a.defect_beta_a, a.defect_beta_b, n)

    revenue_usd = d.price_per_unit * q
    advance_pkr = revenue_usd * d.advance_pct * d.fx_pkr
    rejected_units = defects * (1 - a.rework_cost_share) * q
    cert_reject = rng.random(n) < (a.missing_cert_rejection_prob if d.missing_certifications else 0.0)

    late_days = np.maximum(arrive_day - d.deadline_days, 0)
    # Staged shipments: the first stages usually arrive on time; penalty applies to the remaining share.
    late_share = 1.0 if d.staged_shipments == 1 else (1.0 / d.staged_shipments)
    penalty_pct = np.minimum(np.ceil(late_days / 7) * a.late_penalty_pct_per_week, a.late_penalty_cap_pct) * late_share

    balance_usd = revenue_usd * (1 - d.advance_pct) - rejected_units * d.price_per_unit
    balance_usd = balance_usd - revenue_usd * penalty_pct
    balance_usd = np.where(default | cert_reject, 0.0, balance_usd)
    balance_pkr = balance_usd * fx_bal

    materials = d.materials_pkr_per_unit * q * (1 + shock)
    labour = d.labour_pkr_per_unit * q
    rework = defects * a.rework_cost_share * q * (d.labour_pkr_per_unit * 0.5)
    overhead = d.overhead_pkr_per_unit * q
    costs = materials + labour + rework + overhead + d.logistics_pkr_per_order + d.other_fixed_pkr_per_order

    profit = advance_pkr + balance_pkr - costs
    # Peak cash gap: money out (materials day 0, wages over production, logistics at ship) before money in.
    out_before_balance = costs
    peak_gap = np.maximum(out_before_balance - advance_pkr, 0)
    return dict(
        profit=profit,
        late=late_days > 0,
        peak_gap=peak_gap,
        ship_day=ship_day,
        balance_day=balance_day,
        balance_pkr=balance_pkr,
        materials=materials,
        labour=labour + rework + overhead,
        advance=np.full(n, advance_pkr),
    )


def _base_profit(d: DealInputs, overrides: dict[str, float] | None = None) -> float:
    """Deterministic profit with every uncertain factor at its central value (for tornado)."""
    a = d.assumptions
    o = overrides or {}
    q = d.quantity
    fx = o.get("fx", d.fx_pkr)
    shock = o.get("material", a.material_shock_mean)
    defect = o.get("defect", a.defect_beta_a / (a.defect_beta_a + a.defect_beta_b))
    delay = o.get("delay", a.prod_delay_mode_days)
    pay_default = o.get("default", 0.0)
    late_days = max(d.production_days + delay + d.transit_days + a.ship_delay_mode_days - d.deadline_days, 0)
    late_share = 1.0 if d.staged_shipments == 1 else 1.0 / d.staged_shipments
    penalty = min(np.ceil(late_days / 7) * a.late_penalty_pct_per_week, a.late_penalty_cap_pct) * late_share
    rev = d.price_per_unit * q
    bal_usd = rev * (1 - d.advance_pct) - defect * (1 - a.rework_cost_share) * q * d.price_per_unit - rev * penalty
    bal_usd *= 1 - pay_default
    income = rev * d.advance_pct * d.fx_pkr + bal_usd * fx
    costs = (
        d.materials_pkr_per_unit * q * (1 + shock)
        + d.labour_pkr_per_unit * q
        + defect * a.rework_cost_share * q * d.labour_pkr_per_unit * 0.5
        + d.overhead_pkr_per_unit * q
        + d.logistics_pkr_per_order
        + d.other_fixed_pkr_per_order
    )
    return float(income - costs)


def simulate(d: DealInputs) -> SimResult:
    rng = np.random.default_rng(d.seed)
    a = d.assumptions
    r = _profit_vectorised(d, a, rng, d.runs)
    p = r["profit"]
    p10, p50, p90 = (float(x) for x in np.percentile(p, [10, 50, 90]))

    counts, edges = np.histogram(p, bins=30)
    hist = [{"from": float(edges[i]), "to": float(edges[i + 1]), "count": int(counts[i])} for i in range(len(counts))]

    # Tornado: one-at-a-time swings between plausible low/high values (P10/P90 of each driver).
    t_years = (d.production_days + d.balance_delay_days) / 365
    fx_lo = d.fx_pkr * float(np.exp(-1.2816 * a.fx_annual_vol * np.sqrt(t_years)))
    fx_hi = d.fx_pkr * float(np.exp(1.2816 * a.fx_annual_vol * np.sqrt(t_years)))
    dist = np.random.default_rng(d.seed + 1).beta(a.defect_beta_a, a.defect_beta_b, 4000)
    d10, d90 = float(np.percentile(dist, 10)), float(np.percentile(dist, 90))
    m10 = a.material_shock_mean - 1.2816 * a.material_shock_sd
    m90 = a.material_shock_mean + 1.2816 * a.material_shock_sd
    swings = {
        "FX rate at payment (PKR/USD)": ({"fx": fx_lo}, {"fx": fx_hi}),
        "Raw-material price shock": ({"material": m90}, {"material": m10}),
        "Defect / rejection rate": ({"defect": d90}, {"defect": d10}),
        "Production delay (late penalty)": (
            {"delay": a.prod_delay_max_days + a.capacity_shortfall_extra_days},
            {"delay": a.prod_delay_min_days},
        ),
        "Buyer pays only 90% of balance": ({"default": 0.10}, {"default": 0.0}),
    }
    tornado = []
    for name, (lo, hi) in swings.items():
        lo_p, hi_p = _base_profit(d, lo), _base_profit(d, hi)
        tornado.append(
            TornadoBar(factor=name, low_profit=round(min(lo_p, hi_p)), high_profit=round(max(lo_p, hi_p)), swing=round(abs(hi_p - lo_p)))
        )
    tornado.sort(key=lambda t: t.swing, reverse=True)

    # Cash timeline (cumulative PKR), every 7 days up to the latest P90 balance day.
    horizon = int(np.percentile(r["balance_day"], 90)) + 14
    days = list(range(0, horizon + 1, 7))
    prod = float(d.production_days)
    cum_series = []
    for day in days:
        wages_share = min(day / prod, 1.0)
        out = (
            r["materials"]
            + r["labour"] * wages_share
            + np.where(r["ship_day"] <= day, d.logistics_pkr_per_order + d.other_fixed_pkr_per_order, 0)
        )
        inflow = r["advance"] + np.where(r["balance_day"] <= day, r["balance_pkr"], 0)
        cum_series.append(inflow - out)
    cash = [
        CashPoint(day=day, p50_cumulative=round(float(np.percentile(c, 50))), p10_cumulative=round(float(np.percentile(c, 10))))
        for day, c in zip(days, cum_series, strict=False)
    ]
    gaps = -np.min(np.vstack(cum_series), axis=0)
    gaps = np.maximum(gaps, 0)

    return SimResult(
        seed=d.seed,
        runs=d.runs,
        expected_profit_pkr=round(float(p.mean())),
        p10=round(p10),
        p50=round(p50),
        p90=round(p90),
        prob_loss=round(float((p < 0).mean()), 4),
        prob_late=round(float(r["late"].mean()), 4),
        peak_cash_gap_p50=round(float(np.percentile(gaps, 50))),
        peak_cash_gap_p90=round(float(np.percentile(gaps, 90))),
        histogram=hist,
        tornado=tornado,
        cash_timeline=cash,
        base_profit_pkr=round(_base_profit(d)),
    )


# ---- Mitigation playbook (rule-based; the LLM may reword, never decide) ----


class Mitigation(BaseModel):
    key: str
    label: str
    why: str
    result: SimResult
    delta_prob_loss: float
    delta_p50: float
    delta_peak_gap_p90: float


PLAYBOOK = [
    (
        "advance_30",
        "Ask for 30% advance",
        "An advance covers raw materials so a buyer default costs you less.",
        lambda d: d.model_copy(update={"advance_pct": max(d.advance_pct, 0.30)}),
    ),
    (
        "advance_50",
        "Ask for 50% advance",
        "Halves your exposure; common for first orders with a new buyer.",
        lambda d: d.model_copy(update={"advance_pct": max(d.advance_pct, 0.50)}),
    ),
    (
        "lc_sight",
        "Balance by L/C at sight",
        "A confirmed letter of credit moves payment risk to banks and pays ~10 days after documents.",
        lambda d: d.model_copy(
            update={
                "balance_delay_days": 10,
                "assumptions": d.assumptions.model_copy(
                    update={"payment_default_prob": d.assumptions.payment_default_prob * 0.2, "payment_delay_probs": [0.9, 0.08, 0.02]}
                ),
            }
        ),
    ),
    (
        "staged",
        "Staged shipments (2 lots)",
        "Shipping in two lots limits late penalties and gets cash in earlier.",
        lambda d: d.model_copy(update={"staged_shipments": 2}),
    ),
]


def mitigations(d: DealInputs, base: SimResult | None = None) -> list[Mitigation]:
    base = base or simulate(d)
    out = []
    for key, label, why, fn in PLAYBOOK:
        alt = fn(d)
        if alt == d:
            continue
        res = simulate(alt)
        out.append(
            Mitigation(
                key=key,
                label=label,
                why=why,
                result=res,
                delta_prob_loss=round(res.prob_loss - base.prob_loss, 4),
                delta_p50=round(res.p50 - base.p50),
                delta_peak_gap_p90=round(res.peak_cash_gap_p90 - base.peak_cash_gap_p90),
            )
        )
    return out
