"""Spike 1: LLM structured extraction (RFQ -> Pydantic) and a vision call, via Groq.

Run from apps/api:  python spikes/spike_llm.py [photo.jpg]
Without GROQ_API_KEY it reports BLOCKED and times the rule-based fallback.
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pydantic import BaseModel  # noqa: E402

from app import seeds  # noqa: E402
from app.ai import llm  # noqa: E402
from app.config import settings  # noqa: E402
from app.services.rfq import parse  # noqa: E402


class Seen(BaseModel):
    description: str
    machines: list[str]


def timed(label, fn):
    t0 = time.perf_counter()
    out = fn()
    print(f"{label}: {(time.perf_counter() - t0) * 1000:.0f} ms")
    return out


def main() -> None:
    text = seeds.rfq("rfq-nordfeld")["text"]
    if not settings().llm_enabled:
        p = timed("rule parser", lambda: parse(text, use_llm=False))
        print(f"BLOCKED: GROQ_API_KEY not set. Fallback parser extracted {len(p.fields)} fields.")
        return
    p = timed("rules + LLM extraction", lambda: parse(text))
    print(p.extractor_used, {k: v.value for k, v in p.fields.items()})
    if len(sys.argv) > 1:
        img = Path(sys.argv[1]).read_bytes()
        print(timed("vision", lambda: llm.vision(Seen, "Describe this workshop photo.", [(img, "image/jpeg")])))


if __name__ == "__main__":
    main()
