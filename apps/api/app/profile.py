"""The maker's own factory profile.

The browser sends the profile with each request (header ``X-Factory-Profile``,
base64 JSON), so guests can use their own numbers without anything being stored
on the server. Without the header, the SIMULATED demo factory is used.
"""

from __future__ import annotations

import base64
import binascii
import copy
from contextvars import ContextVar
from decimal import Decimal

from pydantic import BaseModel, Field, ValidationError
from starlette.responses import JSONResponse

HEADER = b"x-factory-profile"
MAX_HEADER = 12_000

active: ContextVar[dict | None] = ContextVar("factory_profile", default=None)


class BomLine(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    qty_per_unit: Decimal = Field(gt=0, le=10_000)
    unit_price_pkr: Decimal = Field(gt=0, le=10_000_000)


class LabourLine(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    minutes_per_unit: Decimal = Field(gt=0, le=10_000)
    wage_pkr_per_minute: Decimal = Field(gt=0, le=1000)


class Certificate(BaseModel):
    code: str = Field(min_length=2, max_length=30)
    name: str = Field(min_length=2, max_length=100)
    expiry: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class FactoryInput(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    city: str = Field(default="Sialkot", min_length=2, max_length=60)
    workers: int = Field(ge=1, le=100_000)
    product_family: str = Field(default="footballs", max_length=40)
    product_description: str = Field(min_length=5, max_length=400)
    monthly_capacity_units: int = Field(gt=0, le=10_000_000)
    committed_units_per_month: int = Field(default=0, ge=0, le=10_000_000)
    lead_time_days_min: int = Field(default=30, ge=1, le=365)
    process_stages: list[str] = Field(min_length=1, max_length=20)
    materials_available: list[str] = Field(default_factory=list, max_length=30)
    machinery: list[str] = Field(default_factory=list, max_length=30)
    certifications: list[Certificate] = Field(default_factory=list, max_length=20)
    bom: list[BomLine] = Field(min_length=1, max_length=30)
    labour: list[LabourLine] = Field(min_length=1, max_length=20)
    packaging_pkr_per_unit: Decimal = Field(ge=0, le=1_000_000)
    overhead_pct_of_direct: Decimal = Field(default=Decimal("0.12"), ge=0, le=3)
    waste_pct: Decimal = Field(default=Decimal("0.05"), ge=0, le=1)
    fx_pkr_per_usd: Decimal = Field(default=Decimal("280"), gt=0, le=10_000)


def build_profile(i: FactoryInput, demo: dict) -> dict:
    """Merge the maker's declared values onto the profile shape the engines use."""
    out = copy.deepcopy(demo)
    declared = {"kind": "USER_DECLARED", "notes": "Entered by the maker; not independently verified."}
    out["_meta"] = {"version": "user", "provenance": declared}
    out["factory"] = {
        "id": "user-factory",
        "name": i.name,
        "owner": "You",
        "city": i.city,
        "country": "Pakistan",
        "workers": i.workers,
        "contact_language": ["ur", "en"],
    }
    stages = [s.strip().lower() for s in i.process_stages if s.strip()]
    known = ["hand stitching", "screen printing", "inflation testing", "thermal bonding", "leather cutting"]
    out["capability"] = {
        "product_families": [i.product_family],
        "product_description": i.product_description,
        "monthly_capacity_units": i.monthly_capacity_units,
        "committed_units_per_month": i.committed_units_per_month,
        "process_stages": stages,
        "machinery": [{"name": m, "count": 1, "provenance": declared} for m in i.machinery],
        "materials_available": i.materials_available,
        "certifications": [
            {"code": c.code, "name": c.name, "status": "SELF_DECLARED", "expiry": c.expiry, "provenance": declared}
            for c in i.certifications
        ],
        "lead_time_days_min": i.lead_time_days_min,
        # Radar values only reflect which stages the maker ticked (not a skill test).
        "skills": {s: (0.75 if s in stages else 0.1) for s in dict.fromkeys(known + stages)},
    }
    costs = out["football_costs"]  # the cost block used by ReverseQuote (any product family)
    costs["provenance"] = declared
    costs["bom"] = [{**b.model_dump(mode="json"), "unit": "unit"} for b in i.bom]
    costs["labour"] = [line.model_dump(mode="json") for line in i.labour]
    costs["packaging_pkr_per_unit"] = str(i.packaging_pkr_per_unit)
    costs["overhead_pct_of_direct"] = str(i.overhead_pct_of_direct)
    costs["waste_pct"] = str(i.waste_pct)
    costs["fx_pkr_per_usd"] = str(i.fx_pkr_per_usd)
    costs["fx_source"] = "Entered by you (confirm with your bank)"
    return out


def decode_header(value: bytes) -> FactoryInput:
    if len(value) > MAX_HEADER:
        raise ValueError("profile too large")
    return FactoryInput.model_validate_json(base64.b64decode(value, validate=True))


class ProfileMiddleware:
    """Pure ASGI middleware so the context variable reaches the endpoint."""

    def __init__(self, app, demo_loader):
        self.app = app
        self.demo_loader = demo_loader

    async def __call__(self, scope, receive, send):
        raw = dict(scope.get("headers") or []).get(HEADER) if scope["type"] == "http" else None
        if not raw:
            return await self.app(scope, receive, send)
        try:
            profile = build_profile(decode_header(raw), self.demo_loader())
        except (ValueError, binascii.Error, ValidationError):
            resp = JSONResponse({"detail": "Your saved factory profile is invalid. Please re-save it."}, status_code=422)
            return await resp(scope, receive, send)
        token = active.set(profile)
        try:
            await self.app(scope, receive, send)
        finally:
            active.reset(token)
