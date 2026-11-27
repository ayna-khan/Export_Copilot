"""Compliance Radar — evidence-backed requirements for product × destination.

* HS code candidates: top-3 retrieval over curated public HS descriptions
  (lexical similarity), always "suggested — verify with a customs broker".
* Requirements from the curated rule base, each with source_url and
  last_verified; stale or unverified rules are flagged.
* Status per item vs. the factory's evidence: VERIFIED / SELF_DECLARED /
  MISSING / EXPIRED / EXPIRING_SOON.
* Dependency graph (nodes + edges) for the UI.
"""

from __future__ import annotations

from datetime import date

from pydantic import BaseModel

from app import seeds
from engines.matching import lexical_similarity

EU = {"DE", "NL", "FR", "SE", "PL", "ES", "IT", "BE", "AT", "DK", "FI", "IE", "PT"}
REGION = {**{c: "EU" for c in EU}, "GB": "UK", "US": "US"}
COUNTRY_TO_CODE = {
    "germany": "DE",
    "netherlands": "NL",
    "france": "FR",
    "sweden": "SE",
    "poland": "PL",
    "spain": "ES",
    "italy": "IT",
    "united kingdom": "GB",
    "uk": "GB",
    "england": "GB",
    "usa": "US",
    "united states": "US",
    "uae": "AE",
    "dubai": "AE",
    "hamburg": "DE",
    "rotterdam": "NL",
    "london": "GB",
    "japan": "JP",
    "australia": "AU",
    "saudi arabia": "SA",
}

# map rule ids to certificate codes used on factory profiles / RFQs
RULE_TO_CERT = {"iso9001": "ISO9001", "social-audit": "BSCI", "fifa-quality": "FIFA_QUALITY", "iso13485": "ISO13485", "eu-mdr": "CE_MDR"}


class HsCandidate(BaseModel):
    code: str
    description: str
    confidence: float
    note: str = "Suggested for verification — confirm the national tariff line with a customs broker or Pakistan Customs."


class ComplianceItem(BaseModel):
    id: str
    requirement: str
    type: str
    text: str
    status: str
    source_title: str | None
    source_url: str | None
    last_verified: str | None
    freshness: str  # VERIFIED_RECENTLY / STALE / NEEDS_VERIFICATION
    who: str | None
    est_cost_pkr: float | None
    est_days: int | None
    estimate_provenance: str | None
    next_action: str
    blocks_deal: bool
    depends_on: list[str]


class ComplianceResult(BaseModel):
    product_family: str
    market: str
    region: str
    hs_candidates: list[HsCandidate]
    items: list[ComplianceItem]
    graph: dict
    gaps: int
    summary: str
    disclaimer: str


def market_code(name_or_code: str | None) -> str:
    if not name_or_code:
        return "DE"
    s = name_or_code.strip()
    if len(s) == 2 and s.isalpha():
        return s.upper()
    return COUNTRY_TO_CODE.get(s.lower(), "DE")


def hs_candidates(product_text: str, k: int = 3) -> list[HsCandidate]:
    codes = seeds.hs_codes()["codes"]
    scored = sorted(
        ((lexical_similarity(product_text, c["keywords"] + " " + c["description"]), c) for c in codes), key=lambda t: t[0], reverse=True
    )[:k]
    # Confidence = raw text similarity (0-1), not normalised across candidates, so it never overstates certainty.
    return [HsCandidate(code=c["code"], description=c["description"], confidence=round(min(s, 0.95), 2)) for s, c in scored]


def analyse(
    product_family: str,
    product_text: str,
    market: str,
    factory_certs: list[dict],
    required_by_buyer: list[str] | None = None,
    today: date | None = None,
) -> ComplianceResult:
    today = today or date.today()
    code = market_code(market)
    region = REGION.get(code, "OTHER")
    meta = seeds.compliance_rules()["_meta"]
    stale_days = meta.get("stale_after_days", 180)
    rules = [
        r
        for r in seeds.compliance_rules()["rules"]
        if product_family in r["product_families"] and (region in r["markets"] or "ANY" in r["markets"])
    ]
    # include rules pulled in by dependencies
    by_id = {r["id"]: r for r in seeds.compliance_rules()["rules"]}
    ids = {r["id"] for r in rules}
    frontier = list(ids)
    while frontier:
        rid = frontier.pop()
        for dep in by_id[rid].get("depends_on", []):
            if dep not in ids and dep in by_id:
                ids.add(dep)
                frontier.append(dep)
    rules = [by_id[i] for i in by_id if i in ids]

    held = {c["code"].upper(): c for c in factory_certs}
    buyer_req = {c.upper() for c in (required_by_buyer or [])}
    items: list[ComplianceItem] = []
    for r in rules:
        cert = RULE_TO_CERT.get(r["id"])
        status = "MISSING"
        if cert and cert in held:
            c = held[cert]
            exp = c.get("expiry")
            if c.get("status") == "VERIFIED":
                status = "VERIFIED"
            else:
                status = "SELF_DECLARED"
            if exp:
                d = (date.fromisoformat(exp) - today).days
                if d < 0:
                    status = "EXPIRED"
                elif d < 60:
                    status = "EXPIRING_SOON"
        elif r["type"] == "regulation" and r.get("who_usually_handles", "").startswith("Buyer"):
            status = "BUYER_HANDLES"
        lv = r.get("last_verified")
        if lv is None:
            fresh = "NEEDS_VERIFICATION"
        elif (today - date.fromisoformat(lv)).days > stale_days:
            fresh = "STALE"
        else:
            fresh = "VERIFIED_RECENTLY"
        blocks = (cert is not None and cert in buyer_req and status in {"MISSING", "EXPIRED"}) or (
            r["type"] in {"regulation", "registration"}
            and status == "MISSING"
            and r["id"] in {"eu-mdr", "fda-registration", "uk-mdr", "eu-authorised-rep"}
        )
        action = {
            "VERIFIED": "Keep the certificate on file and track its expiry.",
            "SELF_DECLARED": "Upload the certificate so it can be shown as verified evidence.",
            "EXPIRED": "Renew before quoting — buyers will reject expired certificates.",
            "EXPIRING_SOON": "Start renewal now.",
            "BUYER_HANDLES": "Confirm with the buyer that they act as importer/responsible operator; supply the data they need.",
            "MISSING": f"Arrange: {r['requirement']}." + (f" Typically {r['est_days']} days." if r.get("est_days") else ""),
        }[status]
        items.append(
            ComplianceItem(
                id=r["id"],
                requirement=r["requirement"],
                type=r["type"],
                text=r["text"],
                status=status,
                source_title=r.get("source_title"),
                source_url=r.get("source_url"),
                last_verified=lv,
                freshness=fresh,
                who=r.get("who_usually_handles"),
                est_cost_pkr=r.get("est_cost_pkr"),
                est_days=r.get("est_days"),
                estimate_provenance=r.get("estimate_provenance"),
                next_action=action,
                blocks_deal=blocks,
                depends_on=[d for d in r.get("depends_on", []) if d in ids],
            )
        )
    nodes = [{"id": i.id, "label": i.requirement, "status": i.status, "type": i.type} for i in items]
    edges = [{"from": d, "to": i.id} for i in items for d in i.depends_on]
    gaps = sum(1 for i in items if i.status in {"MISSING", "EXPIRED"})
    blocking = [i.requirement for i in items if i.blocks_deal]
    summary = f"{gaps} gap(s) for {product_family} to {code}." + (
        f" Blocking this deal: {', '.join(blocking)}." if blocking else " None block this deal outright."
    )
    return ComplianceResult(
        product_family=product_family,
        market=code,
        region=region,
        hs_candidates=hs_candidates(product_text),
        items=items,
        graph={"nodes": nodes, "edges": edges},
        gaps=gaps,
        summary=summary,
        disclaimer="Decision support, not legal or customs advice. Confirm requirements with a customs broker, the relevant authority or your chamber of commerce.",
    )
