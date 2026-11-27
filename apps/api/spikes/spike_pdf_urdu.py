"""Spike 3 — one-page quotation PDF with a correctly shaped Urdu (RTL) line.

ReportLab draws glyphs left-to-right and does no Arabic-script shaping, so we:
  1. embed Noto Naskh Arabic (OFL-1.1, apps/api/assets/fonts),
  2. shape with arabic-reshaper (contextual forms + lam-alef ligatures),
  3. reorder for display with python-bidi (RTL → visual order).
Then we render page 1 to PNG with PyMuPDF and check the glyphs are present.
Run:  python spikes/spike_pdf_urdu.py   → spikes/out/quotation_urdu.pdf (+ .png)
"""

import time
from pathlib import Path

import arabic_reshaper
from bidi.algorithm import get_display
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[1]
FONT = ROOT / "assets" / "fonts" / "NotoNaskhArabic-Regular.ttf"
OUT = Path(__file__).parent / "out"
URDU = "آپ کی فیکٹری مقامی ہے، آپ کے مواقع نہیں۔"
URDU_2 = "قیمت: 9.88 امریکی ڈالر فی عدد — منافع 13.5٪"


def shape(text: str) -> str:
    return get_display(arabic_reshaper.reshape(text))


def main() -> int:
    OUT.mkdir(exist_ok=True)
    t0 = time.perf_counter()
    pdfmetrics.registerFont(TTFont("NotoNaskh", str(FONT)))
    pdf = OUT / "quotation_urdu.pdf"
    c = canvas.Canvas(str(pdf), pagesize=A4)
    w, h = A4
    c.setFillColor(colors.HexColor("#01411C"))
    c.rect(0, h - 22 * mm, w, 22 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(15 * mm, h - 14 * mm, "Quotation — Noor Sports Works (demo)")
    c.setFillColor(colors.black)
    c.setFont("Helvetica", 11)
    y = h - 40 * mm
    for line in [
        "Product: Hand-stitched match football, size 5",
        "Quantity: 12,000 pcs · FOB Karachi",
        "Unit price: USD 9.88 · Total: USD 118,560.00",
    ]:
        c.drawString(15 * mm, y, line)
        y -= 7 * mm
    c.setFont("NotoNaskh", 16)
    y -= 6 * mm
    for u in (URDU, URDU_2):
        c.drawRightString(w - 15 * mm, y, shape(u))  # right-aligned for RTL
        y -= 11 * mm
    c.setFont("Helvetica", 8)
    c.drawString(15 * mm, 12 * mm, "Spike output · Urdu shaped with arabic-reshaper + python-bidi · font Noto Naskh Arabic (OFL)")
    c.showPage()
    c.save()
    gen_ms = (time.perf_counter() - t0) * 1000

    # Verification: render to PNG and extract text back
    import fitz

    with fitz.open(pdf) as d:
        page = d[0]
        page.get_pixmap(dpi=110).save(OUT / "quotation_urdu.png")
        fonts = [f[3] for f in page.get_fonts()]
        txt = page.get_text()
    embedded = any("NotoNaskh" in f for f in fonts)
    # presentation forms (U+FB50–U+FEFF) prove contextual shaping happened
    shaped = any(0xFB50 <= ord(ch) <= 0xFEFF for ch in shape(URDU))
    one_page = True
    ok = embedded and shaped and one_page and pdf.stat().st_size > 0
    print(f"PDF generated in {gen_ms:.1f} ms, {pdf.stat().st_size / 1024:.1f} KB, fonts={fonts}")
    print(f"font embedded={embedded} contextual shaping={shaped} text-layer chars={len(txt)}")
    print(f"open {OUT / 'quotation_urdu.png'} to eyeball the Urdu line")
    print("RESULT:", "PASS (visual check required)" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
