"""Load versioned seed datasets. Every dataset must carry provenance or it is rejected."""

from __future__ import annotations

import json
from functools import lru_cache
from typing import Any

from app.config import SEEDS_DIR
from app.profile import active

PROVENANCE_KINDS = {"VERIFIED_DOCUMENT", "PUBLIC_SOURCE", "USER_DECLARED", "AI_SUGGESTED", "SIMULATED"}


def _has_provenance(node: Any) -> bool:
    if not isinstance(node, dict):
        return False
    prov = node.get("provenance")
    if isinstance(prov, dict):
        prov = prov.get("kind")
    return prov in PROVENANCE_KINDS or bool(node.get("source_url")) or _has_provenance(node.get("access_source"))


def validate_provenance(name: str, data: dict[str, Any]) -> None:
    """Require dataset-level provenance in ``_meta``, or provenance/source on every record."""
    if _has_provenance(data.get("_meta")):
        return
    records = [r for k, v in data.items() if k != "_meta" and isinstance(v, list) for r in v]
    if not records or not all(_has_provenance(r) for r in records):
        raise ValueError(f"Seed '{name}' rejected: records without provenance.")


@lru_cache
def load(name: str) -> dict[str, Any]:
    with open(SEEDS_DIR / f"{name}.json", encoding="utf-8") as f:
        data = json.load(f)
    validate_provenance(name, data)
    return data


def demo_factory() -> dict[str, Any]:
    return load("demo_factory")


def factory() -> dict[str, Any]:
    """The maker's own profile for this request, else the SIMULATED demo factory."""
    return active.get() or demo_factory()


def rfqs() -> list[dict[str, Any]]:
    return load("demo_rfqs")["rfqs"]


def rfq(rfq_id: str) -> dict[str, Any] | None:
    return next((r for r in rfqs() if r["id"] == rfq_id), None)


def partners() -> list[dict[str, Any]]:
    return load("partner_factories")["partners"]


def buyer_signals() -> dict[str, Any]:
    return load("buyer_signals")


def markets() -> dict[str, Any]:
    return load("markets")


def hs_codes() -> dict[str, Any]:
    return load("hs_subset")


def compliance_rules() -> dict[str, Any]:
    return load("compliance_rules")


def cert_candidates() -> dict[str, Any]:
    return load("cert_candidates")
