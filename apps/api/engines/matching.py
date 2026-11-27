"""Buyer matching score — transparent weighted sum.

score = Σ w_i × factor_i, every factor normalised to 0–1. Explanations are
generated from the numbers (templates), never free-hand LLM prose.

Product fit uses a lexical cosine similarity over normalised tokens. This is a
documented, dependency-free stand-in for embedding similarity; an embedding
backend can be plugged in via ``similarity_fn`` without changing the scoring.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from collections.abc import Callable

from pydantic import BaseModel, Field

DEFAULT_WEIGHTS: dict[str, float] = {
    "product": 0.30,
    "quantity": 0.15,
    "capacity": 0.15,
    "certification": 0.20,
    "price": 0.10,
    "geo": 0.10,
}

FACTOR_LABELS = {
    "product": "Product fit",
    "quantity": "Quantity fit",
    "capacity": "Capacity fit",
    "certification": "Certification fit",
    "price": "Price fit",
    "geo": "Incoterm & geography fit",
}

_STOP = {"and", "the", "for", "with", "of", "a", "an", "to", "in", "on", "or", "pcs", "units"}


def tokens(text: str) -> list[str]:
    toks = re.findall(r"[a-z0-9]+", text.lower())
    out = []
    for t in toks:
        if t in _STOP or len(t) < 2:
            continue
        if t.endswith("s") and len(t) > 3:  # crude plural folding
            t = t[:-1]
        out.append(t)
    return out


def lexical_similarity(a: str, b: str) -> float:
    ca, cb = Counter(tokens(a)), Counter(tokens(b))
    if not ca or not cb:
        return 0.0
    dot = sum(ca[t] * cb[t] for t in ca)
    na = math.sqrt(sum(v * v for v in ca.values()))
    nb = math.sqrt(sum(v * v for v in cb.values()))
    return dot / (na * nb)


class MakerProfile(BaseModel):
    product_description: str
    monthly_capacity_units: int = Field(ge=0)
    certifications: list[str] = Field(default_factory=list)
    floor_price_usd: float | None = None  # walk-away price for this product family
    preferred_incoterms: list[str] = Field(default_factory=lambda: ["FOB", "CIF"])
    served_regions: list[str] = Field(default_factory=list)


class BuyerNeed(BaseModel):
    id: str
    product_interest: str
    quantity: int | None = None
    delivery_months: float | None = None
    required_certifications: list[str] = Field(default_factory=list)
    indicative_price_usd: float | None = None
    incoterm: str | None = None
    region: str | None = None


class FactorScore(BaseModel):
    key: str
    label: str
    value: float
    weight: float
    contribution: float
    explanation: str


class MatchResult(BaseModel):
    buyer_id: str
    score: float
    factors: list[FactorScore]
    why: str


def _clip(x: float) -> float:
    return max(0.0, min(1.0, x))


def score_match(
    maker: MakerProfile,
    buyer: BuyerNeed,
    weights: dict[str, float] | None = None,
    similarity_fn: Callable[[str, str], float] = lexical_similarity,
) -> MatchResult:
    w = dict(DEFAULT_WEIGHTS)
    if weights:
        w.update({k: max(0.0, float(v)) for k, v in weights.items() if k in w})
    total_w = sum(w.values()) or 1.0
    w = {k: v / total_w for k, v in w.items()}

    f: dict[str, tuple[float, str]] = {}
    sim = _clip(similarity_fn(maker.product_description, buyer.product_interest))
    f["product"] = (sim, f"{round(sim*100)}% overlap between what you make and what the buyer asks for.")

    if buyer.quantity is None:
        f["quantity"] = (0.5, "Buyer did not state a quantity — scored neutral (0.5).")
    else:
        months = buyer.delivery_months or 3.0
        can = maker.monthly_capacity_units * months
        ratio = can / buyer.quantity if buyer.quantity else 0
        # 1.0 when you can comfortably make it; falls off as the order exceeds capacity.
        v = _clip(ratio) if ratio < 1 else 1.0
        f["quantity"] = (v, f"You can make ~{int(can):,} units in {months:g} months vs {buyer.quantity:,} requested.")
        # Capacity fit penalises orders that are tiny relative to capacity (low priority) or huge.
        share = buyer.quantity / max(maker.monthly_capacity_units * months, 1)
        cv = 1.0 if 0.2 <= share <= 0.9 else (_clip(share / 0.2) if share < 0.2 else _clip(1.5 - share * 0.6))
        f["capacity"] = (cv, f"This order would use {round(share*100)}% of your capacity in that period.")
    if "capacity" not in f:
        f["capacity"] = (0.5, "No quantity stated — capacity fit scored neutral.")

    req = {c.lower() for c in buyer.required_certifications}
    have = {c.lower() for c in maker.certifications}
    if not req:
        f["certification"] = (1.0, "No specific certifications requested.")
    else:
        got = len(req & have)
        missing = sorted(req - have)
        f["certification"] = (
            got / len(req),
            f"You hold {got} of {len(req)} required certifications" + (f"; missing: {', '.join(missing)}." if missing else "."),
        )

    if buyer.indicative_price_usd is None or maker.floor_price_usd is None:
        f["price"] = (0.5, "Price signal or your floor price unknown — scored neutral.")
    else:
        ratio = buyer.indicative_price_usd / maker.floor_price_usd
        v = _clip((ratio - 0.8) / 0.4)  # 0 at 80% of floor, 1 at 120% of floor
        f["price"] = (v, f"Indicative price is {round(ratio*100)}% of your walk-away price.")

    g = 0.5
    parts = []
    if buyer.incoterm:
        ok = buyer.incoterm.upper() in {i.upper() for i in maker.preferred_incoterms}
        g = 0.75 if ok else 0.35
        parts.append(f"Incoterm {buyer.incoterm} {'matches' if ok else 'differs from'} your usual terms")
    if buyer.region and maker.served_regions:
        rk = buyer.region.lower() in {r.lower() for r in maker.served_regions}
        g = min(1.0, g + (0.25 if rk else 0.0))
        parts.append(f"you {'already ship' if rk else 'have not shipped yet'} to {buyer.region}")
    f["geo"] = (g, ("; ".join(parts) + ".") if parts else "No Incoterm/region information — scored neutral.")

    factors = [
        FactorScore(key=k, label=FACTOR_LABELS[k], value=round(v, 3), weight=round(w[k], 3), contribution=round(v * w[k], 4), explanation=e)
        for k, (v, e) in f.items()
    ]
    score = round(sum(x.contribution for x in factors), 4)
    best = max(factors, key=lambda x: x.contribution)
    worst = min(factors, key=lambda x: x.value)
    why = f"Strongest: {best.label.lower()} — {best.explanation} Weakest: {worst.label.lower()} — {worst.explanation}"
    return MatchResult(buyer_id=buyer.id, score=score, factors=factors, why=why)


def rank(maker: MakerProfile, buyers: list[BuyerNeed], weights: dict[str, float] | None = None) -> list[MatchResult]:
    return sorted((score_match(maker, b, weights) for b in buyers), key=lambda r: r.score, reverse=True)
