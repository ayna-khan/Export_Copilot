"""Cluster Intelligence for chambers / trade bodies: anonymised aggregates only.

Built from the SIMULATED buyer signals and partner profiles. No factory or buyer
is named in the output.
"""

from __future__ import annotations

from collections import Counter

from app import seeds


def overview() -> dict:
    signals = seeds.buyer_signals()["signals"]
    partners = seeds.partners()
    demand_certs = Counter(c for s in signals for c in s.get("required_certifications", []))
    held = [set(p.get("certifications", [])) for p in partners]
    stages = Counter(stage for p in partners for stage in p.get("stage_capacity", {}))
    gaps = [
        {
            "certification": cert,
            "buyer_signals_asking": n,
            "workshops_missing": sum(1 for h in held if cert not in h),
            "workshops_total": len(held),
        }
        for cert, n in demand_certs.most_common()
    ]
    by_region: Counter[str] = Counter()
    for s in signals:
        if s.get("quantity") and s.get("indicative_price_usd"):
            by_region[s["region"]] += s["quantity"] * s["indicative_price_usd"]
    return {
        "provenance": {"kind": "SIMULATED", "notes": "Aggregated from demo buyer signals and demo workshop profiles."},
        "workshops": len(partners),
        "buyer_signals": len(signals),
        "certification_gaps": gaps,
        "capabilities": [{"stage": k, "workshops": v} for k, v in stages.most_common()],
        "opportunity_by_market_usd": [{"market": k, "value_usd": round(v)} for k, v in by_region.most_common()],
        "total_opportunity_usd": round(sum(by_region.values())),
    }
