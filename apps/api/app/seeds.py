"""Load versioned seed datasets (each carries provenance metadata)."""

from __future__ import annotations

import json
from functools import lru_cache
from typing import Any

from app.config import SEEDS_DIR


@lru_cache
def load(name: str) -> dict[str, Any]:
    with open(SEEDS_DIR / f"{name}.json", encoding="utf-8") as f:
        return json.load(f)


def factory() -> dict[str, Any]:
    return load("demo_factory")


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
