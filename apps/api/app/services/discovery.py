"""Export DNA (capability-based discovery) and market ranking.

Both are deterministic: a curated capability→product map and a transparent
weighted market score with visible, adjustable weights.
"""

from __future__ import annotations

from pydantic import BaseModel

from app import seeds

# Curated adjacency map: what each product needs (process stages / machinery).
PRODUCT_MAP = [
    {
        "product": "Hand-stitched match footballs",
        "family": "footballs",
        "needs": ["panel cutting", "hand stitching", "inflation testing"],
        "missing_hint": None,
    },
    {
        "product": "Training & promotional footballs",
        "family": "footballs",
        "needs": ["panel cutting", "hand stitching", "screen printing"],
        "missing_hint": None,
    },
    {
        "product": "Futsal balls (low bounce)",
        "family": "footballs",
        "needs": ["panel cutting", "hand stitching", "inflation testing"],
        "missing_hint": "Low-bounce bladder sourcing (material, not machinery)",
    },
    {
        "product": "Volleyballs & handballs",
        "family": "sports balls",
        "needs": ["panel cutting", "hand stitching", "inflation testing"],
        "missing_hint": "Panel patterns / dies for 18-panel and handball designs",
    },
    {
        "product": "Rugby balls",
        "family": "sports balls",
        "needs": ["panel cutting", "hand stitching", "rugby shaping"],
        "missing_hint": "Rugby shaping moulds",
    },
    {
        "product": "Goalkeeper gloves",
        "family": "goalkeeper gloves",
        "needs": ["leather cutting", "glove stitching", "latex palm bonding"],
        "missing_hint": "Glove stitching machines + latex palm bonding",
    },
    {
        "product": "Thermo-bonded match balls",
        "family": "footballs",
        "needs": ["panel cutting", "thermal bonding", "inflation testing"],
        "missing_hint": "Thermal bonding press and moulds (major investment)",
    },
    {
        "product": "Leather sports bags",
        "family": "leather goods",
        "needs": ["leather cutting", "machine stitching"],
        "missing_hint": "Industrial sewing machines",
    },
    {
        "product": "Surgical scissors & forceps (reusable)",
        "family": "surgical instruments",
        "needs": ["forging", "grinding", "polishing"],
        "missing_hint": None,
    },
    {
        "product": "Beauty & manicure instruments",
        "family": "surgical instruments",
        "needs": ["forging", "grinding", "polishing"],
        "missing_hint": "Dies for the new instrument shapes",
    },
    {
        "product": "Sterile single-use instruments",
        "family": "surgical instruments",
        "needs": ["grinding", "polishing", "clean-room sterile packing"],
        "missing_hint": "Clean room and validated sterilisation (major investment)",
    },
]


class LadderItem(BaseModel):
    product: str
    family: str
    rung: str  # READY_NOW / ONE_STEP / NEEDS_INVESTMENT
    missing: list[str]
    note: str | None


class DnaResult(BaseModel):
    profile: dict
    radar: list[dict]
    ladder: list[LadderItem]
    missing_certifications: list[str]
    summary: str


def export_dna(profile: dict | None = None) -> DnaResult:
    data = profile or seeds.factory()
    cap = data["capability"]
    stages = {s.lower() for s in cap["process_stages"]}
    skills = cap.get("skills", {})
    ladder = []
    for p in PRODUCT_MAP:
        missing = [n for n in p["needs"] if n not in stages]
        # Rule: nothing missing → ready (unless a non-machine step like sourcing/patterns is noted);
        # exactly one missing stage that is not a major investment → one step away; otherwise needs investment.
        hint = (p["missing_hint"] or "").lower()
        if not missing:
            rung = "ONE_STEP" if hint else "READY_NOW"
        elif len(missing) == 1 and "major" not in hint:
            rung = "ONE_STEP"
        else:
            rung = "NEEDS_INVESTMENT"
        ladder.append(
            LadderItem(
                product=p["product"],
                family=p["family"],
                rung=rung,
                missing=missing or ([p["missing_hint"]] if rung == "ONE_STEP" else []),
                note=p["missing_hint"],
            )
        )
    order = {"READY_NOW": 0, "ONE_STEP": 1, "NEEDS_INVESTMENT": 2}
    ladder.sort(key=lambda x: order[x.rung])
    radar = [{"skill": k.title(), "value": v, "provenance": "USER_DECLARED"} for k, v in skills.items()]
    have = {c["code"] for c in cap.get("certifications", []) if c.get("status") == "VERIFIED"}
    families = data["capability"]["product_families"]
    wanted = ["ISO9001", "ISO13485", "CE_MDR"] if "surgical instruments" in families else ["ISO9001", "BSCI", "FIFA_QUALITY"]
    missing_certs = [c for c in wanted if c not in have]
    ready = sum(1 for x in ladder if x.rung == "READY_NOW")
    summary = (
        f"{data['factory']['name']} can export {ready} product type(s) today; "
        f"{sum(1 for x in ladder if x.rung == 'ONE_STEP')} more are one step away. "
        f"Biggest gap: export paperwork skills and verified certificates."
    )
    return DnaResult(profile=data, radar=radar, ladder=ladder, missing_certifications=missing_certs, summary=summary)


class MarketScore(BaseModel):
    code: str
    name: str
    flag: str
    score: float
    contributions: dict[str, float]
    scores: dict[str, float]
    access_note: str
    access_source: dict
    buyer_signals: int
    why: str


CRIT_WORDS = {
    "demand": "strong demand signal",
    "access": "good tariff access",
    "competition": "room versus competitors",
    "compliance": "lighter compliance burden",
    "logistics": "easy logistics",
    "fit": "strong fit with your products",
}


def rank_markets(weights: dict[str, float] | None = None) -> dict:
    m = seeds.markets()
    w = dict(m["_meta"]["default_weights"])
    if weights:
        w.update({k: max(0.0, float(v)) for k, v in weights.items() if k in w})
    tot = sum(w.values()) or 1
    w = {k: v / tot for k, v in w.items()}
    signals = seeds.buyer_signals()["signals"]
    out = []
    for mk in m["markets"]:
        contrib = {k: round(mk["scores"][k] * w[k], 4) for k in w}
        score = round(sum(contrib.values()), 4)
        n = sum(1 for s in signals if s["region"].lower() == mk["name"].lower())
        top = sorted(contrib, key=contrib.get, reverse=True)[:2]
        low = min(mk["scores"], key=mk["scores"].get)
        why = f"Ranks on {CRIT_WORDS[top[0]]} and {CRIT_WORDS[top[1]]}; weakest on {low}."
        out.append(
            MarketScore(
                code=mk["code"],
                name=mk["name"],
                flag=mk["flag"],
                score=score,
                contributions=contrib,
                scores=mk["scores"],
                access_note=mk["access_note"],
                access_source=mk["access_source"],
                buyer_signals=n,
                why=why,
            )
        )
    out.sort(key=lambda x: x.score, reverse=True)
    return {
        "weights": w,
        "criteria": m["_meta"]["criteria"],
        "provenance": m["_meta"]["provenance"],
        "markets": [o.model_dump() for o in out],
    }
