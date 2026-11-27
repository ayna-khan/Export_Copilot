"""Provenance model shared by every datum the product shows.

Every number, claim and recommendation carries one of these so the UI can render
an evidence badge and an "Explain it" panel. Simulated or AI-suggested data is
never presented as verified.
"""

from __future__ import annotations

from datetime import date
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field


class ProvenanceKind(str, Enum):
    VERIFIED_DOCUMENT = "VERIFIED_DOCUMENT"
    PUBLIC_SOURCE = "PUBLIC_SOURCE"
    USER_DECLARED = "USER_DECLARED"
    AI_SUGGESTED = "AI_SUGGESTED"
    SIMULATED = "SIMULATED"


class Provenance(BaseModel):
    kind: ProvenanceKind
    source_title: str | None = None
    source_url: str | None = None
    retrieved_at: date | None = None
    confidence: float | None = Field(default=None, ge=0, le=1)
    verified_by: str | None = None
    notes: str | None = None


def user_declared(notes: str | None = None) -> Provenance:
    return Provenance(kind=ProvenanceKind.USER_DECLARED, notes=notes)


def simulated(notes: str | None = None) -> Provenance:
    return Provenance(kind=ProvenanceKind.SIMULATED, notes=notes)


def computed(notes: str) -> Provenance:
    """Output of a deterministic engine: provenance is inherited from inputs,
    so we mark it USER_DECLARED-derived with a note naming the formula."""
    return Provenance(kind=ProvenanceKind.USER_DECLARED, notes=f"Computed: {notes}")


class TraceStep(BaseModel):
    """One explainable step: what was computed, how, from what."""

    key: str
    label: str
    formula: str
    inputs: dict[str, Any] = Field(default_factory=dict)
    value: Any
    unit: str | None = None
