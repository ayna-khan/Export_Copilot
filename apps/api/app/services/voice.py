"""Rule-based fallback for voice intake (Roman Urdu / English).

Example: "hum football banate hain, mahine mein paanch hazaar, 40 karigar hain, PU aur latex use karte hain"
Everything returned is AI_SUGGESTED and must be confirmed by the user.
"""

from __future__ import annotations

import re

UNITS = {
    "ek": 1,
    "aik": 1,
    "do": 2,
    "teen": 3,
    "char": 4,
    "chaar": 4,
    "paanch": 5,
    "panch": 5,
    "chhe": 6,
    "che": 6,
    "saat": 7,
    "aath": 8,
    "nau": 9,
    "das": 10,
    "bees": 20,
    "tees": 30,
    "chalees": 40,
    "pachas": 50,
    "pachaas": 50,
    "saath": 60,
    "sattar": 70,
    "assi": 80,
    "nabbe": 90,
}
MULT = {"sau": 100, "so": 100, "hazaar": 1000, "hazar": 1000, "thousand": 1000, "lakh": 100000, "hundred": 100}

PRODUCTS = {
    "football": "Footballs",
    "foot ball": "Footballs",
    "ball": "Sports balls",
    "gloves": "Gloves",
    "dastane": "Gloves",
    "surgical": "Surgical instruments",
    "qainchi": "Surgical scissors",
    "jacket": "Leather jackets",
}
MATERIALS = {
    "pu": "PU synthetic leather",
    "pvc": "PVC",
    "latex": "latex bladder",
    "butyl": "butyl bladder",
    "chamra": "leather",
    "leather": "leather",
    "steel": "stainless steel",
}
MACHINES = {
    "press": "cutting press",
    "printing": "screen printing table",
    "compressor": "air compressor",
    "silai machine": "sewing machine",
    "sewing": "sewing machine",
}


def words_to_number(text: str) -> int | None:
    """Parse e.g. 'paanch hazaar', '5 hazaar', '2 lakh', 'teen sau' → int."""
    toks = re.findall(r"[a-z]+|\d+(?:\.\d+)?", text.lower())
    total, current, found = 0, 0, False
    for t in toks:
        if re.fullmatch(r"\d+(?:\.\d+)?", t):
            current += float(t)
            found = True
        elif t in UNITS:
            current += UNITS[t]
            found = True
        elif t in MULT and found:
            current = (current or 1) * MULT[t]
            if MULT[t] >= 1000:
                total += current
                current = 0
        elif found and t not in MULT:
            break
    n = int(total + current)
    return n if found and n > 0 else None


def rule_intake(transcript: str) -> dict:
    low = transcript.lower()
    product = next((v for k, v in PRODUCTS.items() if k in low), None)
    cap = None
    if m := re.search(r"(?:mahine|month|monthly|maheena)\s*(?:mein|me|main)?\s*([a-z0-9 ]+)", low):
        cap = words_to_number(m.group(1))
    if cap is None and (m := re.search(r"([a-z0-9 ]+?)\s*(?:pieces?|units?|balls?)\s*(?:per|a|har)\s*(?:month|mahine)", low)):
        cap = words_to_number(m.group(1))
    workers = None
    if m := re.search(r"(\d+|[a-z]+)\s*(?:karigar|kaarigar|log|workers?|mazdoor|employees?)", low):
        workers = words_to_number(m.group(1))
    materials = sorted({v for k, v in MATERIALS.items() if re.search(rf"\b{k}\b", low)})
    machinery = sorted({v for k, v in MACHINES.items() if k in low})
    certs = [c for c in ("ISO 9001", "BSCI", "FIFA") if c.lower().split()[0] in low]
    rb = (
        f"You make {product or 'products (not understood)'}"
        + (f", about {cap:,} per month" if cap else "")
        + (f", with {workers} workers" if workers else "")
        + (f", using {', '.join(materials)}" if materials else "")
        + ". Is this correct?"
    )
    rb_ur = (
        "آپ "
        + (product or "مصنوعات")
        + " بناتے ہیں"
        + (f"، مہینے میں تقریباً {cap:,}" if cap else "")
        + (f"، {workers} کاریگر" if workers else "")
        + "۔ کیا یہ درست ہے؟"
    )
    return {
        "product": product,
        "monthly_capacity_units": cap,
        "workers": workers,
        "materials": materials,
        "machinery": machinery,
        "certifications": certs,
        "readback_en": rb,
        "readback_ur": rb_ur,
    }
