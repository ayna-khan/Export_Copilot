"""Certification ROI Planner — which certificates unlock the most revenue?

A buyer opportunity is unlocked only when ALL its required certifications are
held or chosen. We pick the subset of candidate certificates that maximises
expected annual margin gain within a budget and time limit.

Exact solver: CP-SAT (u_b ≤ x_c for each cert c required by buyer b). Tested
against brute force on small instances.
"""

from __future__ import annotations

from itertools import combinations

from pydantic import BaseModel, Field


class CertCandidate(BaseModel):
    code: str
    name: str
    cost_pkr: float = Field(ge=0)
    months: float = Field(ge=0)
    cost_source: str = "SIMULATED ASSUMPTION — get a quote from an accredited body"


class Opportunity(BaseModel):
    id: str
    label: str
    required_certs: list[str]
    expected_annual_margin_pkr: float = Field(ge=0)  # from ReverseQuote at indicative price × volume
    win_probability: float = Field(default=0.25, ge=0, le=1)


class RoiRequest(BaseModel):
    candidates: list[CertCandidate]
    held: list[str] = Field(default_factory=list)
    opportunities: list[Opportunity]
    budget_pkr: float = Field(ge=0)
    max_months: float = Field(ge=0)


class RoiResult(BaseModel):
    chosen: list[str]
    total_cost_pkr: float
    expected_annual_gain_pkr: float
    payback_months: float | None
    unlocked: list[str]
    ranking: list[dict]
    assumptions: list[str]


def _value(chosen: set[str], req: RoiRequest) -> tuple[float, list[str]]:
    have = {c.lower() for c in req.held} | {c.lower() for c in chosen}
    val, unl = 0.0, []
    for o in req.opportunities:
        if {c.lower() for c in o.required_certs} <= have:
            val += o.expected_annual_margin_pkr * o.win_probability
            unl.append(o.id)
    return val, unl


def brute_force(req: RoiRequest) -> tuple[set[str], float]:
    cands = [c for c in req.candidates if c.months <= req.max_months]
    best: tuple[set[str], float] = (set(), _value(set(), req)[0])
    for k in range(1, len(cands) + 1):
        for combo in combinations(cands, k):
            if sum(c.cost_pkr for c in combo) > req.budget_pkr:
                continue
            s = {c.code for c in combo}
            v = _value(s, req)[0]
            if v > best[1] + 1e-9:
                best = (s, v)
    return best


def plan(req: RoiRequest) -> RoiResult:
    from ortools.sat.python import cp_model

    held = {c.lower() for c in req.held}
    cands = [c for c in req.candidates if c.months <= req.max_months and c.code.lower() not in held]
    m = cp_model.CpModel()
    x = {c.code.lower(): m.NewBoolVar(c.code) for c in cands}
    m.Add(sum(int(c.cost_pkr) * x[c.code.lower()] for c in cands) <= int(req.budget_pkr))
    terms = []
    for o in req.opportunities:
        need = {c.lower() for c in o.required_certs} - held
        if any(n not in x for n in need):
            continue  # cannot be unlocked within limits
        u = m.NewBoolVar(f"u_{o.id}")
        for n in need:
            m.Add(u <= x[n])
        terms.append(int(o.expected_annual_margin_pkr * o.win_probability) * u)
    # tie-break: prefer cheaper plans
    m.Maximize(
        sum(terms) * 1000 - sum(int(c.cost_pkr) // 1000 * x[c.code.lower()] for c in cands)
        if terms
        else -sum(int(c.cost_pkr) * x[c.code.lower()] for c in cands)
    )
    s = cp_model.CpSolver()
    s.parameters.max_time_in_seconds = 5
    s.Solve(m)
    chosen = [c.code for c in cands if s.Value(x[c.code.lower()])]
    gain, unlocked = _value(set(chosen), req)
    base, _ = _value(set(), req)
    inc = gain - base
    cost = sum(c.cost_pkr for c in cands if c.code in chosen)
    payback = round(cost / (inc / 12), 1) if inc > 0 else None

    ranking = []
    for c in req.candidates:
        if c.code.lower() in held:
            continue
        v, unl = _value({c.code}, req)
        solo = v - base
        ranking.append(
            {
                "code": c.code,
                "name": c.name,
                "cost_pkr": c.cost_pkr,
                "months": c.months,
                "solo_annual_gain_pkr": round(solo),
                "unlocks": [u for u in unl if u not in _value(set(), req)[1]],
                "solo_payback_months": round(c.cost_pkr / (solo / 12), 1) if solo > 0 else None,
                "within_limits": c.months <= req.max_months and c.cost_pkr <= req.budget_pkr,
                "cost_source": c.cost_source,
            }
        )
    ranking.sort(key=lambda r: r["solo_annual_gain_pkr"], reverse=True)
    return RoiResult(
        chosen=chosen,
        total_cost_pkr=round(cost),
        expected_annual_gain_pkr=round(inc),
        payback_months=payback,
        unlocked=unlocked,
        ranking=ranking,
        assumptions=[
            "Expected gain = annual margin × win probability, summed over opportunities fully unlocked.",
            "Certificate costs and durations are estimates unless a source is shown — confirm with an accredited body.",
            "Margins come from ReverseQuote at each opportunity's indicative price and volume.",
        ],
    )
