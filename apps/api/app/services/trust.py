"""Buyer Trust Shield — explainable scam / risk indicators for an inquiry.

Heuristic and transparent: each indicator has a weight, the matched evidence
and a plain explanation. Language is careful — these are *risk indicators*,
never accusations about a named company.
"""

from __future__ import annotations

import re

from pydantic import BaseModel

FREE_EMAIL = {
    "gmail.com",
    "yahoo.com",
    "hotmail.com",
    "outlook.com",
    "aol.com",
    "mail.com",
    "yandex.com",
    "proton.me",
    "protonmail.com",
    "gmx.com",
    "icloud.com",
    "live.com",
}

INDICATORS: list[tuple[str, str, str, int, str]] = [
    # key, label, regex, weight, explanation
    (
        "overpayment",
        "Overpayment / refund request",
        r"(?i)more than the (?:order|invoice) (?:value|amount)|refund the (?:extra|difference|balance)|overpa(?:y|id)",
        35,
        "A buyer sending more money than the order value and asking you to refund the difference is a classic overpayment scam.",
    ),
    (
        "advance_fee",
        "Fee demanded before the order",
        r"(?i)(?:registration|vendor|portal|processing|certification|membership)\s+fee|pay\s+(?:us\s+)?(?:a\s+)?(?:USD|\$)?\s?\d+\s+(?:to|for|before)",
        35,
        "Genuine buyers do not charge suppliers fees to receive a purchase order.",
    ),
    (
        "unusual_payment",
        "Unusual payment instrument",
        r"(?i)western union|moneygram|gift cards?|crypto|bitcoin|usdt|personal account|cheque|check for",
        20,
        "Wire-transfer services, cheques and crypto are hard to reverse and common in fraud.",
    ),
    (
        "urgency",
        "Pressure / urgency",
        r"(?i)urgent|immediately|reply today|asap|within 24 hours|or the order goes|last chance",
        10,
        "Artificial urgency is used to stop you from verifying the buyer.",
    ),
    (
        "vague_specs",
        "Vague specification",
        r"(?i)any quality|any price|best price only|whatever quality",
        10,
        "Serious buyers specify materials, sizes and standards.",
    ),
    (
        "lc_issue",
        "Suspicious letter of credit terms",
        r"(?i)L/?C .*?(?:transferable to|issued by (?:a )?(?:private|unknown))|pay (?:the )?(?:L/?C|LC) (?:opening|issuance) (?:fee|charges)|SBLC|MT760",
        25,
        "Requests to pay L/C fees or unusual SBLC/MT760 instruments are common in trade fraud.",
    ),
    (
        "third_party_agent",
        "Payment to a third party",
        r"(?i)(?:our|the) (?:shipping|clearing|logistics) agent|third[- ]party account",
        15,
        "Money routed to a 'shipping agent' or third party is a warning sign.",
    ),
]


class Flag(BaseModel):
    key: str
    label: str
    weight: int
    evidence: str
    explanation: str


class TrustResult(BaseModel):
    risk_level: str  # LOW / MEDIUM / HIGH
    score: int  # 0-100 risk points
    flags: list[Flag]
    safeguards: list[str]
    disclaimer: str


def assess(text: str, sender: str | None = None, quantity: int | None = None, has_specs: bool = True) -> TrustResult:
    flags: list[Flag] = []
    for key, label, pat, w, why in INDICATORS:
        m = re.search(pat, text)
        if m:
            flags.append(Flag(key=key, label=label, weight=w, evidence=m.group(0)[:120], explanation=why))
    if sender and "@" in sender:
        domain = sender.split("@", 1)[1].lower().strip()
        if domain in FREE_EMAIL:
            claims_big = re.search(r"(?i)\b(?:company|corporation|group|gmbh|ltd|inc|llc)\b|very big", text)
            flags.append(
                Flag(
                    key="free_email",
                    label="Free email domain",
                    weight=15 if claims_big else 8,
                    evidence=domain,
                    explanation="Companies usually email from their own domain. A free address combined with claims of being a large company is a risk indicator.",
                )
            )
    if quantity and quantity >= 50000 and not has_specs:
        flags.append(
            Flag(
                key="big_vague",
                label="Very large volume with vague specs",
                weight=15,
                evidence=f"{quantity:,} units",
                explanation="Unusually large first orders without clear specifications are a common lure.",
            )
        )
    score = min(100, sum(f.weight for f in flags))
    level = "HIGH" if score >= 50 else "MEDIUM" if score >= 20 else "LOW"
    safe = [
        "Verify the company: registration number, website age, landline, and references from other suppliers.",
        "Ask your chamber of commerce or trade body to check the buyer before sharing costs or samples.",
    ]
    if level != "LOW":
        safe += [
            "Start with a paid sample order before any bulk production.",
            "Insist on payment by confirmed L/C at sight or a substantial advance (30–50%) by bank transfer from the buyer's company account.",
            "Never refund 'overpayments' or pay fees to receive an order.",
        ]
    else:
        safe += ["Use a partial advance (≥30%) to cover raw materials."]
    return TrustResult(
        risk_level=level,
        score=score,
        flags=flags,
        safeguards=safe,
        disclaimer="These are automated risk indicators, not a judgement about any real company. Verify independently.",
    )
