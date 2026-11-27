"""Negotiation Dojo — practise with a simulated buyer.

The buyer's moves are deterministic (hidden reserve price, concession rule);
the LLM, if available, only rephrases the buyer's message in a persona voice.
The maker's walk-away price from ReverseQuote is enforced as a guardrail.
Tips are based on business practice and the specific RFQ, not stereotypes.
"""

from __future__ import annotations

import re
import secrets
from dataclasses import asdict, dataclass, field

from pydantic import BaseModel

from app.ai import llm
from app.db import DojoSession, SessionLocal

PERSONAS = {
    "analytical": "a data-driven procurement manager who asks for cost breakdowns and compares offers carefully",
    "relationship": "a buyer who values long-term partnership and reliability over the last cent",
    "hard": "a tough negotiator focused on price who uses competitor quotes as leverage",
}


@dataclass
class Session:
    id: str
    walk_away: float
    anchor: float
    target: float
    reserve: float  # hidden: the most the buyer will pay
    persona: str
    currency: str
    buyer_offer: float
    maker_offers: list[float] = field(default_factory=list)
    concessions: list[str] = field(default_factory=list)
    terms_secured: list[str] = field(default_factory=list)
    done: bool = False
    final_price: float | None = None
    rounds: int = 0


def _save(s: Session) -> None:
    with SessionLocal() as db:
        db.merge(DojoSession(id=s.id, data=asdict(s)))
        db.commit()


def _load(session_id: str) -> Session | None:
    with SessionLocal() as db:
        row = db.get(DojoSession, session_id[:32])
        return Session(**row.data) if row else None


class Turn(BaseModel):
    session_id: str
    buyer_message: str
    buyer_offer: float | None
    guardrail: str | None
    done: bool
    scorecard: dict | None
    tip: str | None


def start(walk_away: float, anchor: float, target: float, persona: str = "hard", currency: str = "USD") -> Turn:
    sid = secrets.token_urlsafe(8)
    # Hidden reserve: buyer will stretch up to ~6% above their stated target (documented assumption).
    reserve = round(target * 1.06, 2)
    opening = round(target * 0.96, 2)
    s = Session(
        id=sid,
        walk_away=walk_away,
        anchor=anchor,
        target=target,
        reserve=reserve,
        persona=persona if persona in PERSONAS else "hard",
        currency=currency,
        buyer_offer=opening,
    )
    _save(s)
    msg = (
        f"Thank you for your interest. We have other offers from Sialkot and China. Our budget is {currency} {opening:.2f} per piece FOB. "
        f"Can you work with that?"
    )
    return Turn(
        session_id=sid,
        buyer_message=_voice(s, msg),
        buyer_offer=opening,
        guardrail=None,
        done=False,
        scorecard=None,
        tip=f"Open at your anchor ({currency} {anchor:.2f}) and explain your quality. Never start at your walk-away.",
    )


def _voice(s: Session, msg: str) -> str:
    out = llm.text(
        f"Rephrase this buyer message in the voice of {PERSONAS[s.persona]}. Keep every number exactly the same, 2-3 sentences, "
        f"no new facts or numbers:\n\n{msg}"
    )
    if out and all(n in out for n in re.findall(r"\d+\.\d{2}", msg)):
        return out
    return msg


TERM_PATTERNS = {
    "advance": r"(?i)(\d{2})\s*%\s*advance",
    "lc": r"(?i)L/?C",
    "lead_time": r"(?i)(?:lead time|delivery).{0,20}(?:days|weeks)",
    "volume": r"(?i)(?:annual|yearly|per year|repeat)",
}


def reply(session_id: str, message: str) -> Turn:
    s = _load(session_id)
    if s is None:
        raise KeyError("Session expired — start a new practice round.")
    if s.done:
        return Turn(
            session_id=s.id,
            buyer_message="We already agreed. Thank you!",
            buyer_offer=s.final_price,
            guardrail=None,
            done=True,
            scorecard=_score(s),
            tip=None,
        )
    s.rounds += 1
    nums = [float(n) for n in re.findall(r"(?<![\d%])(\d{1,3}(?:\.\d{1,2})?)(?![\d%])", message) if 0.5 <= float(n) <= s.anchor * 3]
    offer = nums[0] if nums else None
    for key, pat in TERM_PATTERNS.items():
        if re.search(pat, message) and key not in s.terms_secured:
            s.terms_secured.append(key)
    guard = None
    if offer is not None and offer < s.walk_away:
        guard = f"⚠ {s.currency} {offer:.2f} is below your walk-away price ({s.currency} {s.walk_away:.2f}). You would lose your minimum margin."
    tip = None
    if offer is None:
        msg = f"I need a clear price per piece. Our offer stands at {s.currency} {s.buyer_offer:.2f}."
        tip = "State a specific price and tie any discount to something you get back (quantity, advance, lead time)."
    else:
        if s.maker_offers and offer < s.maker_offers[-1]:
            s.concessions.append(f"{s.maker_offers[-1]:.2f}→{offer:.2f}")
        s.maker_offers.append(offer)
        if offer <= s.buyer_offer + 0.01 or (offer <= s.reserve and s.rounds >= 3):
            s.done, s.final_price = True, offer
            msg = f"Agreed at {s.currency} {offer:.2f} per piece. Please send the proforma invoice."
        elif offer <= s.reserve and s.rounds >= 2:
            counter = round((offer + s.buyer_offer) / 2, 2)
            s.buyer_offer = counter
            msg = f"We are getting close. Meet me at {s.currency} {counter:.2f} and we can sign this week."
            tip = "Small, shrinking concessions signal you are near your limit. Ask for 30% advance in exchange."
        else:
            step = round(min(s.reserve, s.buyer_offer + (offer - s.buyer_offer) * 0.3), 2)
            s.buyer_offer = max(s.buyer_offer, step)
            msg = f"That is too high for us. The best I can do is {s.currency} {s.buyer_offer:.2f}."
            tip = "Hold your price and justify it: hand stitching, materials, test reports. Trade concessions, don't give them."
        if guard:
            tip = "Go back above your walk-away price — offer better terms (packaging, samples) instead of price."
    _save(s)
    return Turn(
        session_id=s.id,
        buyer_message=_voice(s, msg),
        buyer_offer=s.buyer_offer,
        guardrail=guard,
        done=s.done,
        scorecard=_score(s) if s.done else None,
        tip=tip,
    )


def _score(s: Session) -> dict:
    fp = s.final_price or 0
    span = max(s.anchor - s.walk_away, 0.01)
    price_score = max(0.0, min(1.0, (fp - s.walk_away) / span))
    conc_penalty = min(0.3, 0.06 * len(s.concessions))
    terms_bonus = min(0.2, 0.07 * len(s.terms_secured))
    total = round(max(0.0, min(1.0, 0.7 * price_score + terms_bonus + 0.1 - conc_penalty)) * 100)
    return {
        "final_price": fp,
        "walk_away": s.walk_away,
        "anchor": s.anchor,
        "buyer_reserve_revealed": s.reserve,
        "price_score": round(price_score * 100),
        "concessions": s.concessions,
        "terms_secured": s.terms_secured,
        "rounds": s.rounds,
        "total": total,
        "below_walk_away": fp < s.walk_away,
        "feedback": (
            "Excellent — you stayed well above your floor."
            if price_score > 0.6
            else "Good deal, but you left money on the table — the buyer could have paid more."
            if fp >= s.walk_away
            else "You agreed below your walk-away price. Next time trade terms instead of price."
        ),
    }
