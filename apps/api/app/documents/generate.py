"""Document generation: quotation PDF, WhatsApp summary, outreach email, spec sheet.

Every document carries provenance footnotes, assumptions and a disclaimer.
Numbers come from the deterministic engines; templates are fixed text.
"""

from __future__ import annotations

import io
from datetime import date
from typing import Any

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

GREEN = colors.HexColor("#01411C")
GOLD = colors.HexColor("#C9A227")
LINE = colors.HexColor("#D7E5DB")
SOFT = colors.HexColor("#F3FAF5")

DISCLAIMER = (
    "Prepared with Export Copilot decision-support tools. Figures are calculated from the supplier's declared costs and the stated "
    "assumptions; compliance and HS information is suggested for verification with a customs broker or the relevant authority. "
    "Not legal or customs advice."
)


def _styles():
    ss = getSampleStyleSheet()
    return {
        "h1": ParagraphStyle("h1", parent=ss["Heading1"], textColor=GREEN, fontSize=18, spaceAfter=4),
        "h2": ParagraphStyle("h2", parent=ss["Heading2"], textColor=GREEN, fontSize=12, spaceBefore=8, spaceAfter=4),
        "p": ParagraphStyle("p", parent=ss["BodyText"], fontSize=9.5, leading=13, alignment=TA_LEFT),
        "small": ParagraphStyle("small", parent=ss["BodyText"], fontSize=7.5, leading=10, textColor=colors.HexColor("#4A5F52")),
    }


def _table(rows: list[list[str]], widths: list[float], header: bool = True) -> Table:
    t = Table(rows, colWidths=widths)
    style = [
        ("FONT", (0, 0), (-1, -1), "Helvetica", 9),
        ("GRID", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    if header:
        style += [
            ("BACKGROUND", (0, 0), (-1, 0), GREEN),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 9),
        ]
    style += [("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SOFT])]
    t.setStyle(TableStyle(style))
    return t


def _header_footer(canvas, doc):
    canvas.saveState()
    w, h = A4
    canvas.setFillColor(GREEN)
    canvas.rect(0, h - 14 * mm, w, 14 * mm, fill=1, stroke=0)
    canvas.setFillColor(GOLD)
    # subtle craft border: row of small diamonds
    for i in range(0, int(w), 14):
        canvas.saveState()
        canvas.translate(i + 7, h - 15.5 * mm)
        canvas.rotate(45)
        canvas.rect(-1.4, -1.4, 2.8, 2.8, fill=1, stroke=0)
        canvas.restoreState()
    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 11)
    canvas.drawString(15 * mm, h - 9 * mm, "Export Copilot")
    canvas.setFont("Helvetica", 8)
    canvas.drawRightString(w - 15 * mm, h - 9 * mm, "Made in Pakistan. Sold to the world.")
    canvas.setFillColor(colors.HexColor("#4A5F52"))
    canvas.setFont("Helvetica", 7)
    canvas.drawString(15 * mm, 8 * mm, f"Generated {date.today().isoformat()} · page {doc.page}")
    canvas.restoreState()


def quotation_pdf(
    factory: dict, rfq_fields: dict[str, Any], quote: dict, price: float, compliance: dict | None = None, simulated: bool = True
) -> bytes:
    st = _styles()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        topMargin=24 * mm,
        bottomMargin=16 * mm,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        title="Quotation",
        author=factory["factory"]["name"],
    )
    cur = quote["currency"]
    qty = quote["quantity"]
    f = lambda k: (rfq_fields.get(k) or {}).get("value") or "—"  # noqa: E731
    el: list = [
        Paragraph("Quotation / Proforma Invoice", st["h1"]),
        Paragraph(f"<b>{factory['factory']['name']}</b>, {factory['factory']['city']}, Pakistan", st["p"]),
        Paragraph(
            f"Date: {date.today().isoformat()} &nbsp;&nbsp; Validity: 30 days &nbsp;&nbsp; Ref: EC-{date.today().strftime('%y%m%d')}-001",
            st["p"],
        ),
        Spacer(1, 6),
    ]
    if simulated:
        el.append(Paragraph("<font color='#C0392B'><b>DEMO DOCUMENT</b> — generated from simulated demo data.</font>", st["p"]))
    el += [
        Paragraph("Offer", st["h2"]),
        _table(
            [
                ["Item", "Specification", "Qty", f"Unit price ({cur})", f"Total ({cur})"],
                [
                    Paragraph(f("product"), st["p"]),
                    Paragraph(f"{f('size')}; {f('material')}; print: {f('labeling')}", st["p"]),
                    f"{qty:,}",
                    f"{price:,.2f}",
                    f"{price * qty:,.2f}",
                ],
            ],
            [38 * mm, 70 * mm, 18 * mm, 27 * mm, 27 * mm],
        ),
        Spacer(1, 6),
        _table(
            [
                ["Term", "Offer"],
                ["Incoterm", f"{quote.get('incoterm', f('incoterm'))} {f('incoterm_place') if f('incoterm_place') != '—' else ''}".strip()],
                ["Payment", f("payment_terms")],
                ["Packaging", Paragraph(f("packaging"), st["p"])],
                ["Delivery", f"Arrival {f('destination')} by {f('deadline')} (subject to sample approval date)"],
                ["Samples", "Pre-production samples within 15 days of artwork approval"],
            ],
            [40 * mm, 140 * mm],
        ),
        Paragraph("Internal pricing basis (not for the buyer)", st["h2"]),
        Paragraph("Remove this section before sending. It shows how the price was built so you can defend it.", st["small"]),
        _table(
            [
                ["Measure", f"{cur}/unit"],
                ["Landed cost (at buyer target)", quote["landed_cost_per_unit"]],
                ["Break-even price", quote["break_even_price"]],
                ["Walk-away price", quote["walk_away_price"]],
                ["Anchor (opening) price", quote["anchor_price"]],
                ["Margin at offer", f"{float(quote['margin_pct']) * 100:.1f}% (at target price)"],
            ],
            [90 * mm, 90 * mm],
        ),
    ]
    if compliance:
        el += [Paragraph("Compliance notes (suggested — verify)", st["h2"])]
        hs = compliance.get("hs_candidates", [])[:1]
        if hs:
            el.append(
                Paragraph(f"Suggested HS heading: <b>{hs[0]['code']}</b> — {hs[0]['description']} (verify with a customs broker).", st["p"])
            )
        rows = [["Requirement", "Status", "Source"]]
        for it in compliance.get("items", [])[:8]:
            rows.append(
                [
                    Paragraph(it["requirement"], st["p"]),
                    it["status"].replace("_", " ").title(),
                    Paragraph(it.get("source_title") or "Team curated", st["small"]),
                ]
            )
        el.append(_table(rows, [85 * mm, 30 * mm, 65 * mm]))
    el += [
        Spacer(1, 8),
        HRFlowable(width="100%", color=LINE),
        Paragraph("Provenance &amp; assumptions", st["h2"]),
        Paragraph(
            "• Costs: declared by the supplier (USER_DECLARED). • FX rate: user-entered, confirm with bank. • Buyer requirements: "
            "extracted from the inquiry (AI_SUGGESTED, confirmed by user). • Freight and financing: stated assumptions in ReverseQuote.",
            st["small"],
        ),
        Paragraph(DISCLAIMER, st["small"]),
    ]
    doc.build(el, onFirstPage=_header_footer, onLaterPages=_header_footer)
    return buf.getvalue()


def whatsapp_summary(factory_name: str, rfq_fields: dict, quote: dict, sim: dict | None, decision: str | None, lang: str = "en") -> str:
    cur = quote["currency"]
    g = lambda k: (rfq_fields.get(k) or {}).get("value") or "?"  # noqa: E731
    if lang == "ur":
        # Urdu copy — to be reviewed by a native speaker.
        lines = [
            "*ایکسپورٹ کوپائلٹ — آرڈر کا خلاصہ*",
            f"پروڈکٹ: {g('product')}",
            f"تعداد: {quote['quantity']:,}",
            f"خریدار کی قیمت: {cur} {quote['evaluated_price']}",
            f"بریک ایون: {cur} {quote['break_even_price']} | کم از کم قیمت: {cur} {quote['walk_away_price']}",
            f"منافع: {float(quote['margin_pct']) * 100:.1f}%",
        ]
        if sim:
            lines.append(f"نقصان کا امکان: {sim['prob_loss'] * 100:.0f}%")
        if decision:
            lines.append(f"فیصلہ: {decision}")
        lines.append("_یہ مشورہ ہے، قانونی رائے نہیں۔_")
        return "\n".join(lines)
    lines = [
        f"*Export Copilot — deal summary* ({factory_name})",
        f"Product: {g('product')}",
        f"Qty: {quote['quantity']:,} · Terms: {g('incoterm')} · {g('payment_terms')}",
        f"Buyer target: {cur} {quote['evaluated_price']} → margin {float(quote['margin_pct']) * 100:.1f}%",
        f"Break-even {cur} {quote['break_even_price']} · Walk-away {cur} {quote['walk_away_price']} · Open at {cur} {quote['anchor_price']}",
    ]
    if sim:
        lines.append(f"Risk: {sim['prob_loss'] * 100:.0f}% chance of loss · P50 profit PKR {sim['p50']:,.0f}")
    if decision:
        lines.append(f"Decision: *{decision}*")
    lines.append("_Decision support, not legal advice. Demo data where marked._")
    return "\n".join(lines)


def outreach_email(factory: dict, signal: dict, match: dict) -> str:
    """Personalised outreach that cites only the evidence we hold — never invents facts about the buyer."""
    cap = factory["capability"]
    strengths = [fct["explanation"] for fct in match["factors"] if fct["value"] >= 0.7][:2]
    return (
        f"Subject: Supplier introduction — {cap['product_families'][0]} from Sialkot\n\n"
        f"Dear Sourcing Team,\n\n"
        f"We noticed your interest in {signal['product_interest']} ({signal['signal_type'].replace('_', ' ')}, {signal['retrieved_at']}). "
        f"{factory['factory']['name']} is a {factory['factory']['workers']}-person workshop in Sialkot, Pakistan, producing "
        f"{cap['product_description'].lower()}.\n\n"
        f"• Capacity: about {cap['monthly_capacity_units']:,} pieces per month\n"
        f"• Process: {', '.join(cap['process_stages'])}\n"
        + "".join(f"• {s}\n" for s in strengths)
        + f"\nWe would be glad to send samples and a detailed quotation. Could you share your specifications, quantities and delivery window?\n\n"
        f"Kind regards,\n{factory['factory']['owner']}\n{factory['factory']['name']}, Sialkot\n\n"
        f"[Evidence used: buyer signal {signal['id']} — {signal['evidence']}]"
    )


def spec_sheet(rfq_fields: dict) -> list[dict]:
    keys = ["product", "size", "material", "quantity", "packaging", "labeling", "certifications", "incoterm", "destination", "deadline"]
    return [
        {"field": rfq_fields[k]["label"], "value": rfq_fields[k]["value"], "source": (rfq_fields[k].get("span") or {}).get("text")}
        for k in keys
        if k in rfq_fields
    ]
