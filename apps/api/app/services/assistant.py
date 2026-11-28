"""Voice agent: answers a maker's question in English, Urdu or Roman Urdu.

Safety design:
* Every fact comes from the same deterministic engines as the Reverse Engineering Run.
* The LLM only words the answer. A reply containing any number that is not in the
  facts is thrown away and a fixed template is used instead.
* Navigation is decided from the maker's own words by code, never by the model.
"""

from __future__ import annotations

import json
import re
from typing import Any, Literal

from pydantic import BaseModel

from app.ai import llm
from app.services import pipeline

Lang = Literal["en", "ur", "roman"]

ROMAN_MARKERS = set(
    "hai hain kya kia kitna kitni kitne kaise kaisay mein mera meri mere mujhe mujhay hum humein hamari aap apna apni nahi nahin "
    "karna karo karein krna chahiye chahye qeemat keemat daam kab kyun kyon kaun kon konsa konse banate banata banati batao "
    "bataen batain dikhao dikhain kholo sakta sakte sakti salam assalam shukriya aur wala wale lagega milega milenge bhejna "
    "munafa nuqsan khareedar kharidar".split()
)

# order matters: the first matching intent wins
INTENTS: list[tuple[str, str]] = [
    ("scam", r"scam|fraud|fake|trust|dhoka|dhokha|farad|دھوک|فراڈ|جعلی|بھروس"),
    ("walkaway", r"walk\s?-?away|minimum price|lowest|kam az kam|sab se kam|floor|کم از کم|سب سے کم"),
    ("price", r"price|pric|cost|quote|margin|profit|qeemat|keemat|daam|rate|munafa|laagat|lagat|قیمت|منافع|لاگت|ریٹ"),
    ("risk", r"risk|loss|safe|simulat|khatra|nuqsan|خطر|نقصان"),
    ("compliance", r"certif|compliance|bsci|iso|audit|document[s]? (?:need|required)|zaroori|kaghaz|سرٹیف|تقاض|کاغذ"),
    ("alliance", r"alliance|partner|together|ittehad|mil\s?kar|اتحاد|مل کر|شراکت"),
    ("capacity", r"capacity|deadline|time|can (?:i|we)|feasib|bana sakt|waqt|kitne din|وقت|بنا سکت|صلاحیت"),
    ("buyers", r"buyer|customer|client|khareedar|kharidar|gahak|خریدار|گاہک"),
    ("markets", r"market|country|countr|mulk|mandi|منڈی|ملک|مارکیٹ"),
    ("documents", r"quotation|invoice|pdf|whatsapp|email|document|کوٹیشن|دستاویز|واٹس"),
    ("negotiate", r"negotiat|bargain|practi[cs]e|mol tol|bhao|بھاؤ|مذاکرات"),
    ("rfq", r"rfq|inquiry|enquiry|message|translat|پیغام|ای میل"),
    ("factory", r"factory|profile|my workshop|karkhana|فیکٹری|کارخان"),
]

ROUTES = {
    "price": "/quote",
    "walkaway": "/quote",
    "risk": "/simulator",
    "compliance": "/compliance",
    "alliance": "/alliance",
    "capacity": "/rfq",
    "buyers": "/buyers",
    "markets": "/markets",
    "documents": "/documents",
    "negotiate": "/dojo",
    "scam": "/rfq",
    "rfq": "/rfq",
    "factory": "/intake",
    "summary": "/run",
}

OPEN_WORDS = r"\b(?:open|show|go to|take me|kholo|kholen|khol do|dikhao|dikhain|le chalo)\b|کھول|دکھا|لے چل"


class AssistantReply(BaseModel):
    reply: str
    lang: Lang
    speech_roman: str | None
    intent: str
    route: str | None
    navigate: bool
    source: str  # "ai" or "rules"


class _Worded(BaseModel):
    reply: str
    reply_roman: str


def detect_language(text: str) -> Lang:
    letters = [c for c in text if c.isalpha()]
    if letters and sum("؀" <= c <= "ۿ" for c in letters) / len(letters) > 0.3:
        return "ur"
    words = re.findall(r"[a-z]+", text.lower())
    hits = sum(w in ROMAN_MARKERS for w in words)
    return "roman" if hits >= 2 or (hits == 1 and len(words) <= 4) else "en"


def detect_intent(text: str) -> str:
    low = text.lower()
    return next((name for name, pattern in INTENTS if re.search(pattern, low)), "summary")


def build_facts(rfq_text: str, sender: str | None, profile: dict) -> dict[str, Any]:
    events = list(pipeline.run(rfq_text, sender, profile=profile, use_llm=False))
    r = events[-1]["results"]
    p = r.get("rfq") or {}
    fields = p.get("fields", {})
    q = (r.get("pricing") or {}).get("result") or {}
    feas = r.get("feasibility") or {}
    comp = r.get("compliance") or {}
    sim = (r.get("simulation") or {}).get("result") or {}
    tr = r.get("trust") or {}
    pkg = r.get("package") or {}
    al = r.get("alliance") or {}
    matches = (r.get("buyers") or {}).get("matches", [])
    value = lambda k: str(fields[k]["value"])[:80] if k in fields else "unknown"  # noqa: E731
    return {
        "assistant_name": "Export Copilot",
        "factory": profile["factory"]["name"],
        "order": {"product": value("product"), "quantity": value("quantity"), "destination": value("destination")},
        "currency": q.get("currency", "USD"),
        "buyer_target_price": q.get("evaluated_price", "unknown"),
        "break_even": q.get("break_even_price", "unknown"),
        "walk_away": q.get("walk_away_price", "unknown"),
        "anchor": q.get("anchor_price", "unknown"),
        "margin_percent": f"{float(q['margin_pct']) * 100:.1f}" if q else "unknown",
        "decision": pkg.get("decision", "unknown"),
        "conditions": pkg.get("conditions", [])[:3] + pkg.get("reasons", [])[:2],
        "feasibility": feas.get("summary", "unknown"),
        "missing_certificates": [i["requirement"] for i in comp.get("items", []) if i.get("blocks_deal")][:3],
        "loss_chance_percent": f"{sim['prob_loss'] * 100:.0f}" if sim else "unknown",
        "late_chance_percent": f"{sim['prob_late'] * 100:.0f}" if sim else "unknown",
        "scam_risk": tr.get("risk_level", "unknown"),
        "scam_flags": [f["label"] for f in tr.get("flags", [])][:3],
        "top_buyers_simulated": [m["signal"]["buyer_label"] for m in matches[:3]],
        "top_markets_simulated": [m["name"] for m in (r.get("markets") or {}).get("markets", [])[:3]],
        "alliance_needed": bool(al.get("needed")),
        "data_note": "Buyers, markets and partner workshops are SIMULATED demo data.",
    }


def _join(items: list[str], none: str) -> str:
    return ", ".join(items) if items else none


DECISION = {
    "GO": ("go ahead", "آرڈر لیں", "order le lein"),
    "GO WITH CONDITIONS": ("go ahead with conditions", "شرائط کے ساتھ آگے بڑھیں", "shartein poori karke aage barhein"),
    "NO-GO": ("do not accept", "یہ آرڈر نہ لیں", "yeh order na lein"),
}


def template(intent: str, lang: Lang, f: dict[str, Any]) -> str:
    c = f["currency"]
    i = {"en": 0, "ur": 1, "roman": 2}[lang]
    certs = f["missing_certificates"]
    decision = DECISION.get(f["decision"], (f["decision"],) * 3)[i]
    texts: dict[str, tuple[str, str, str]] = {
        "price": (
            f"At {c} {f['buyer_target_price']} your margin is {f['margin_percent']}%. Open at {c} {f['anchor']} and do not go below {c} {f['walk_away']}.",
            f"{c} {f['buyer_target_price']} پر آپ کا منافع {f['margin_percent']}% ہے۔ بات {c} {f['anchor']} سے شروع کریں اور {c} {f['walk_away']} سے نیچے نہ جائیں۔",
            f"{c} {f['buyer_target_price']} par aap ka munafa {f['margin_percent']}% hai. Baat {c} {f['anchor']} se shuru karein aur {c} {f['walk_away']} se neeche na jayein.",
        ),
        "walkaway": (
            f"Your lowest price is {c} {f['walk_away']}. Below {c} {f['break_even']} you lose money.",
            f"آپ کی کم از کم قیمت {c} {f['walk_away']} ہے۔ {c} {f['break_even']} سے نیچے نقصان ہوگا۔",
            f"Aap ki kam az kam qeemat {c} {f['walk_away']} hai. {c} {f['break_even']} se neeche nuqsan hoga.",
        ),
        "risk": (
            f"In the simulation the chance of loss is {f['loss_chance_percent']}% and of late delivery {f['late_chance_percent']}%.",
            f"فرضی مشق میں نقصان کا امکان {f['loss_chance_percent']}% اور دیر سے ترسیل کا امکان {f['late_chance_percent']}% ہے۔",
            f"Simulation mein nuqsan ka imkaan {f['loss_chance_percent']}% aur der se delivery ka {f['late_chance_percent']}% hai.",
        ),
        "compliance": (
            f"Missing for this order: {_join(certs, 'nothing that blocks it')}. Please confirm with a customs broker.",
            f"اس آرڈر کے لیے کمی: {_join(certs, 'کوئی رکاوٹ نہیں')}۔ کسٹم بروکر سے تصدیق ضرور کریں۔",
            f"Is order ke liye kami: {_join(certs, 'koi rukawat nahi')}. Customs broker se tasdeeq zaroor karein.",
        ),
        "scam": (
            f"Scam risk for this message is {f['scam_risk']}. Signs: {_join(f['scam_flags'], 'none found')}.",
            f"اس پیغام میں دھوکے کا خطرہ {f['scam_risk']} ہے۔ نشانیاں: {_join(f['scam_flags'], 'کوئی نہیں')}۔",
            f"Is message mein dhokay ka khatra {f['scam_risk']} hai. Nishaniyan: {_join(f['scam_flags'], 'koi nahi')}.",
        ),
        "capacity": (
            f"Feasibility: {f['feasibility']}",
            f"فیصلہ: {decision}۔ تفصیل اسکرین پر دیکھیں۔",
            f"Faisla: {decision}. Tafseel screen par dekhein.",
        ),
        "buyers": (
            f"Top demo buyers (simulated): {_join(f['top_buyers_simulated'], 'none')}.",
            f"بہترین فرضی خریدار: {_join(f['top_buyers_simulated'], 'کوئی نہیں')}۔",
            f"Behtareen farzi khareedar: {_join(f['top_buyers_simulated'], 'koi nahi')}.",
        ),
        "markets": (
            f"Best markets in the demo data: {_join(f['top_markets_simulated'], 'none')}.",
            f"ڈیمو ڈیٹا میں بہترین منڈیاں: {_join(f['top_markets_simulated'], 'کوئی نہیں')}۔",
            f"Demo data mein behtareen mandiyan: {_join(f['top_markets_simulated'], 'koi nahi')}.",
        ),
        "alliance": (
            "This order is bigger than your capacity, so partner workshops can help."
            if f["alliance_needed"]
            else "You can handle this order without partners.",
            "یہ آرڈر آپ کی گنجائش سے بڑا ہے، شراکت دار مدد کر سکتے ہیں۔" if f["alliance_needed"] else "یہ آرڈر آپ اکیلے کر سکتے ہیں۔",
            "Yeh order aap ki capacity se bara hai, partner workshops madad kar sakti hain."
            if f["alliance_needed"]
            else "Yeh order aap akele kar sakte hain.",
        ),
        "documents": (
            "You can download the quotation PDF and copy a WhatsApp summary on the Documents screen.",
            "دستاویزات والے صفحے سے کوٹیشن پی ڈی ایف اور واٹس ایپ خلاصہ لے سکتے ہیں۔",
            "Documents wale safhe se quotation PDF aur WhatsApp khulasa le sakte hain.",
        ),
        "negotiate": (
            "Practise with a simulated buyer. I will warn you below your lowest price.",
            "فرضی خریدار کے ساتھ مشق کریں۔ کم از کم قیمت سے نیچے جانے پر خبردار کیا جائے گا۔",
            "Farzi khareedar ke saath mashq karein. Kam az kam qeemat se neeche jane par khabardar kiya jayega.",
        ),
        "rfq": (
            "Paste or upload the buyer's message and I will pull out every requirement.",
            "خریدار کا پیغام یہاں ڈالیں، ہر شرط الگ کر کے دکھائی جائے گی۔",
            "Khareedar ka message yahan dalein, har shart alag karke dikhayi jayegi.",
        ),
        "factory": (
            "Tell me about your factory by voice, photo or form so the numbers are yours.",
            "اپنی فیکٹری بول کر، تصویر سے یا فارم سے بتائیں تاکہ حساب آپ کا ہو۔",
            "Apni factory bol kar, tasveer se ya form se batayein taake hisaab aap ka ho.",
        ),
        "summary": (
            f"For the current order my advice is: {decision}. Ask me about price, certificates, risk, buyers or scams.",
            f"موجودہ آرڈر کے لیے مشورہ: {decision}۔ قیمت، سرٹیفکیٹ، خطرہ، خریدار یا دھوکے کے بارے میں پوچھیں۔",
            f"Maujooda order ke liye mashwara: {decision}. Qeemat, certificate, khatra, khareedar ya dhokay ke baare mein poochein.",
        ),
    }
    return texts.get(intent, texts["summary"])[i]


def _numbers(text: str) -> set[str]:
    text = text.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫٬", "01234567890123456789.,"))
    return {f"{float(n):g}" for n in re.findall(r"\d+(?:\.\d+)?", re.sub(r"(?<=\d),(?=\d)", "", text))}


def numbers_are_grounded(reply: str, facts: dict[str, Any]) -> bool:
    return _numbers(reply) <= _numbers(json.dumps(facts, ensure_ascii=False))


LANGUAGE_RULE = {
    "en": "Reply in simple English.",
    "ur": "Reply in simple Urdu written in Urdu script.",
    "roman": "Reply in Roman Urdu (Urdu written with English letters), never in Urdu script.",
}


def answer(
    message: str,
    rfq_text: str,
    profile: dict,
    sender: str | None = None,
    lang: Lang | None = None,
    history: list[str] | None = None,
) -> AssistantReply:
    lang = lang or detect_language(message)
    intent = detect_intent(message)
    facts = build_facts(rfq_text, sender, profile)
    fallback = template(intent, lang, facts)
    roman = template(intent, "roman", facts) if lang != "en" else None

    prompt = (
        f"You are a friendly export adviser speaking aloud to a Pakistani workshop owner. {LANGUAGE_RULE[lang]} "
        "Use at most 3 short sentences. Use ONLY the facts below and copy numbers exactly; never calculate, convert or invent numbers. "
        "When asked what price to quote, say: open at 'anchor', never go below 'walk_away' (buyer_target_price is only what the buyer offered). "
        "If the facts do not answer the question, say politely, in the same required language, that you can help with price, "
        "certificates, risk, buyers and scams. Say when buyers, markets or partners are simulated demo data. "
        "Also give reply_roman: the same answer in Roman Urdu if the reply is Urdu or Roman Urdu, otherwise an empty string.\n\n"
        f"FACTS:\n{json.dumps(facts, ensure_ascii=False)}\n\n"
        + (f"Earlier questions: {json.dumps(history[-3:], ensure_ascii=False)}\n\n" if history else "")
        + "The maker's question:\n"
        + llm.wrap_untrusted(message)
    )
    worded = llm.structured(_Worded, prompt, max_tokens=1200)
    source = "rules"
    reply = fallback
    if worded and worded.reply.strip() and numbers_are_grounded(worded.reply + " " + worded.reply_roman, facts):
        reply, source = worded.reply.strip(), "ai"
        roman = worded.reply_roman.strip() or None
    return AssistantReply(
        reply=reply,
        lang=lang,
        speech_roman=roman if lang != "en" else None,
        intent=intent,
        route=ROUTES.get(intent),
        navigate=bool(re.search(OPEN_WORDS, message.lower())) and intent != "summary",
        source=source,
    )
