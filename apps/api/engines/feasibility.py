"""Feasibility / constraint checking: can this factory fulfil this order?

Returns pass/fail per constraint with a plain reason and the cheapest fix.
Pure and deterministic.
"""

from __future__ import annotations

import math
from enum import Enum

from pydantic import BaseModel, Field


class Status(str, Enum):
    PASS = "PASS"  # noqa: S105 - a status label, not a password
    WARN = "WARN"
    FAIL = "FAIL"


class FactoryCapability(BaseModel):
    monthly_capacity_units: int = Field(ge=0)
    committed_units_per_month: int = Field(default=0, ge=0)
    process_stages: list[str]
    materials_available: list[str] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    lead_time_days_min: int = Field(default=30, ge=0)


class OrderRequirement(BaseModel):
    quantity: int = Field(gt=0)
    days_until_deadline: int | None = Field(default=None, ge=0)
    required_stages: list[str] = Field(default_factory=list)
    required_materials: list[str] = Field(default_factory=list)
    required_certifications: list[str] = Field(default_factory=list)
    transit_days: int = Field(default=25, ge=0)


class ConstraintResult(BaseModel):
    key: str
    label: str
    status: Status
    reason: str
    cheapest_fix: str | None = None


class FeasibilityResult(BaseModel):
    verdict: Status
    summary: str
    constraints: list[ConstraintResult]
    capacity_utilisation: float
    months_needed: float
    exceeds_capacity: bool


def _norm(xs: list[str]) -> set[str]:
    return {x.strip().lower() for x in xs if x.strip()}


def check(cap: FactoryCapability, req: OrderRequirement) -> FeasibilityResult:
    out: list[ConstraintResult] = []
    free = max(cap.monthly_capacity_units - cap.committed_units_per_month, 0)
    months_needed = math.inf if free == 0 else req.quantity / free
    exceeds = False

    # Capacity vs deadline
    if req.days_until_deadline is not None:
        production_days_available = req.days_until_deadline - req.transit_days
        months_available = max(production_days_available, 0) / 30
        if free == 0:
            out.append(
                ConstraintResult(
                    key="capacity",
                    label="Capacity",
                    status=Status.FAIL,
                    reason="No free monthly capacity after existing commitments.",
                    cheapest_fix="Form a Factory Alliance with partner workshops, or negotiate a later deadline.",
                )
            )
            exceeds = True
        elif months_needed <= months_available * 0.85:
            out.append(
                ConstraintResult(
                    key="capacity",
                    label="Capacity",
                    status=Status.PASS,
                    reason=f"Needs {months_needed:.1f} months of free capacity; {months_available:.1f} available before shipping.",
                )
            )
        elif months_needed <= months_available:
            out.append(
                ConstraintResult(
                    key="capacity",
                    label="Capacity",
                    status=Status.WARN,
                    reason=f"Tight: needs {months_needed:.1f} of {months_available:.1f} available months — little room for delays.",
                    cheapest_fix="Ask for staged shipments or add a Saturday shift.",
                )
            )
        else:
            exceeds = True
            out.append(
                ConstraintResult(
                    key="capacity",
                    label="Capacity",
                    status=Status.FAIL,
                    reason=f"Needs {months_needed:.1f} months but only {months_available:.1f} available before the ship date.",
                    cheapest_fix="Split the order with partner factories (Alliance Builder) or negotiate staged delivery.",
                )
            )
    else:
        out.append(
            ConstraintResult(
                key="capacity",
                label="Capacity",
                status=Status.WARN,
                reason=f"No deadline given; at current free capacity this takes {months_needed:.1f} months.",
                cheapest_fix="Ask the buyer for the required delivery date.",
            )
        )

    # Stage coverage
    have_stages = _norm(cap.process_stages)
    missing_stages = sorted(s for s in req.required_stages if s.strip().lower() not in have_stages)
    if missing_stages:
        out.append(
            ConstraintResult(
                key="stages",
                label="Process capability",
                status=Status.FAIL,
                reason=f"Missing process stages: {', '.join(missing_stages)}.",
                cheapest_fix="Subcontract the missing stage to a partner workshop (Alliance Builder).",
            )
        )
    else:
        out.append(
            ConstraintResult(
                key="stages", label="Process capability", status=Status.PASS, reason="All required process stages are in-house."
            )
        )

    # Materials
    have_mat = _norm(cap.materials_available)
    missing_mat = sorted(m for m in req.required_materials if m.strip().lower() not in have_mat)
    if missing_mat:
        out.append(
            ConstraintResult(
                key="materials",
                label="Materials",
                status=Status.WARN,
                reason=f"Not currently stocked: {', '.join(missing_mat)}.",
                cheapest_fix="Get two supplier quotes before confirming price and lead time.",
            )
        )
    else:
        out.append(ConstraintResult(key="materials", label="Materials", status=Status.PASS, reason="Materials available."))

    # Certifications
    have_cert = _norm(cap.certifications)
    missing_cert = sorted(c for c in req.required_certifications if c.strip().lower() not in have_cert)
    if missing_cert:
        out.append(
            ConstraintResult(
                key="certifications",
                label="Certifications",
                status=Status.FAIL,
                reason=f"Missing: {', '.join(missing_cert)}.",
                cheapest_fix="See Compliance Radar for cost/time, or ask if the buyer accepts a test report for the first order.",
            )
        )
    else:
        out.append(
            ConstraintResult(
                key="certifications",
                label="Certifications",
                status=Status.PASS,
                reason="Required certifications on file (verify validity dates).",
            )
        )

    # Lead time
    if req.days_until_deadline is not None:
        need = cap.lead_time_days_min + req.transit_days
        if need > req.days_until_deadline:
            out.append(
                ConstraintResult(
                    key="lead_time",
                    label="Lead time",
                    status=Status.FAIL,
                    reason=f"Minimum lead time {cap.lead_time_days_min}d + transit {req.transit_days}d exceeds {req.days_until_deadline}d.",
                    cheapest_fix="Propose air freight for the first batch, or a later delivery date.",
                )
            )
        else:
            out.append(
                ConstraintResult(
                    key="lead_time",
                    label="Lead time",
                    status=Status.PASS,
                    reason=f"Lead time {cap.lead_time_days_min}d + transit {req.transit_days}d fits within {req.days_until_deadline}d.",
                )
            )

    statuses = [c.status for c in out]
    verdict = Status.FAIL if Status.FAIL in statuses else Status.WARN if Status.WARN in statuses else Status.PASS
    fails = [c.label for c in out if c.status == Status.FAIL]
    summary = {
        Status.PASS: "Great — this order looks workable with your current setup.",
        Status.WARN: "Workable, with a few things to check first.",
        Status.FAIL: f"Not workable as-is: {', '.join(fails)}. There are fixes below.",
    }[verdict]
    util = (
        0.0 if cap.monthly_capacity_units == 0 or math.isinf(months_needed) else min(1.0, req.quantity / max(cap.monthly_capacity_units, 1))
    )
    return FeasibilityResult(
        verdict=verdict,
        summary=summary,
        constraints=out,
        capacity_utilisation=round(util, 3),
        months_needed=round(months_needed, 2) if not math.isinf(months_needed) else -1,
        exceeds_capacity=exceeds,
    )
