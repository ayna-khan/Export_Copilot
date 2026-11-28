"""Export Copilot API."""

from __future__ import annotations

import hmac
import json
import logging
import os
import secrets
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse
from starlette.concurrency import iterate_in_threadpool, run_in_threadpool

from app import profile as factory_profile
from app import seeds
from app.config import settings
from app.db import AuditLog, FactoryProfile, SharePackage, User, audit, get_db, init_db
from app.documents import generate
from app.security.auth import current_user, hash_password, make_token, rate_limit, sign_share, verify_password, verify_share
from app.services import assistant, cluster, compliance, discovery, negotiation, pipeline, trust, vision
from app.services.rfq import parse
from engines import alliance, cert_roi, matching, reversequote, simulator

log = logging.getLogger("export_copilot")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="Export Copilot API", version="1.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json", lifespan=lifespan)
app.add_middleware(factory_profile.ProfileMiddleware, demo_loader=seeds.demo_factory)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings().cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Factory-Profile"],
)

CSP = (
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; "
    "script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
)


@app.middleware("http")
async def _security_headers(request: Request, call_next):
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "no-referrer"
    resp.headers["Permissions-Policy"] = "microphone=(self), camera=(self), geolocation=()"
    if request.url.path.startswith("/api/"):
        resp.headers.setdefault("Cache-Control", "no-store")
    if not request.url.path.startswith(("/api/docs", "/api/openapi")):
        resp.headers["Content-Security-Policy"] = CSP
    return resp


@app.exception_handler(Exception)
async def _unhandled(request: Request, exc: Exception):  # never show stack traces to users
    log.exception("Unhandled error on %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on our side. Please try again."})


@app.exception_handler(RequestValidationError)
async def _validation(request: Request, exc: RequestValidationError):
    msgs = [f"{'.'.join(str(x) for x in e['loc'][1:])}: {e['msg']}" for e in exc.errors()][:5]
    return JSONResponse(status_code=422, content={"detail": "Please check your inputs.", "errors": msgs})


@app.exception_handler(ValueError)
async def _value_error(request: Request, exc: ValueError):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


RL = Depends(rate_limit(120, 60))


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "llm": "enabled" if settings().llm_enabled else "fallback (rule-based)",
        "model": settings().llm_model if settings().llm_enabled else None,
        "time": datetime.now(UTC).isoformat(),
    }


# ---------- Demo data ----------
@app.get("/api/demo")
def demo() -> dict:
    f = seeds.factory()
    return {
        "factory": f,
        "is_demo": factory_profile.active.get() is None,
        "rfqs": seeds.rfqs(),
        "partners_meta": seeds.load("partner_factories")["_meta"],
        "banner": "Demo data: the factory, buyers, partners and market scores are SIMULATED.",
    }


# ---------- Export DNA & markets ----------
@app.get("/api/dna", dependencies=[RL])
def dna() -> dict:
    return discovery.export_dna().model_dump()


class Weights(BaseModel):
    weights: dict[str, float] | None = None


@app.post("/api/markets", dependencies=[RL])
def markets(body: Weights) -> dict:
    return discovery.rank_markets(body.weights)


@app.post("/api/buyers/match", dependencies=[RL])
def buyers(body: Weights) -> dict:
    f = seeds.factory()
    cap = f["capability"]
    rfq = parse(seeds.rfq("rfq-nordfeld")["text"], use_llm=False)
    floor = float(reversequote.evaluate(pipeline.quote_inputs(rfq, f)).walk_away_price)
    maker = matching.MakerProfile(
        product_description=cap["product_description"],
        monthly_capacity_units=cap["monthly_capacity_units"],
        certifications=[c["code"] for c in cap["certifications"]],
        floor_price_usd=floor,
    )
    bs = seeds.buyer_signals()
    needs = [matching.BuyerNeed(**{k: s.get(k) for k in matching.BuyerNeed.model_fields if k in s}) for s in bs["signals"]]
    ranked = matching.rank(maker, needs, body.weights)
    by_id = {s["id"]: s for s in bs["signals"]}
    return {
        "provenance": bs["_meta"]["provenance"],
        "floor_price_usd": floor,
        "weights": matching.DEFAULT_WEIGHTS | (body.weights or {}),
        "matches": [
            {
                "signal": by_id[r.buyer_id],
                "match": r.model_dump(),
                "outreach": generate.outreach_email(f, by_id[r.buyer_id], r.model_dump()),
            }
            for r in ranked
        ],
    }


# ---------- RFQ ----------
class RfqIn(BaseModel):
    text: str = Field(min_length=10, max_length=20000)
    sender: str | None = None


@app.post("/api/rfq/parse", dependencies=[Depends(rate_limit(30, 60))])
def rfq_parse(body: RfqIn) -> dict:
    from engines import feasibility

    p = parse(body.text)
    qty = p.fields["quantity"].normalized if "quantity" in p.fields else None
    t = trust.assess(body.text, body.sender, qty, "material" in p.fields or "size" in p.fields)
    cap = seeds.factory()["capability"]
    dest = p.fields["destination"].value if "destination" in p.fields else None
    feas = feasibility.check(
        feasibility.FactoryCapability(
            monthly_capacity_units=cap["monthly_capacity_units"],
            committed_units_per_month=cap["committed_units_per_month"],
            process_stages=cap["process_stages"],
            materials_available=cap["materials_available"],
            certifications=[c["code"] for c in cap["certifications"]],
            lead_time_days_min=cap["lead_time_days_min"],
        ),
        feasibility.OrderRequirement(
            quantity=int(qty or 1000),
            days_until_deadline=p.days_until_deadline,
            required_stages=p.required_stages,
            required_certifications=p.required_certifications,
            transit_days=pipeline.TRANSIT_DAYS.get(compliance.market_code(dest), 28),
        ),
    )
    qi = pipeline.quote_inputs(p)
    q = reversequote.evaluate(qi)
    comp = compliance.analyse(
        p.product_family or cap["product_families"][0],
        p.fields["product"].value if "product" in p.fields else "",
        dest or "DE",
        cap["certifications"],
        p.required_certifications,
    )
    costs = seeds.factory()["football_costs"]
    items = [
        {"label": "Tooling / setup for this order", "pkr": float(costs["tooling_setup_pkr_per_order"]), "provenance": "USER_DECLARED"},
        {"label": "Pre-production samples", "pkr": float(costs["samples_pkr_per_order"]), "provenance": "USER_DECLARED"},
    ]
    items += [
        {"label": f"Close gap: {i.requirement}", "pkr": float(i.est_cost_pkr), "provenance": "SIMULATED"}
        for i in comp.items
        if i.blocks_deal and i.est_cost_pkr
    ]
    extra_cost = {"items": items, "total_pkr": sum(i["pkr"] for i in items)}
    return {
        "parse": p.model_dump(),
        "trust": t.model_dump(),
        "feasibility": feas.model_dump(),
        "quote_preview": {
            "margin_pct": str(q.margin_pct),
            "verdict": q.verdict,
            "walk_away": str(q.walk_away_price),
            "break_even": str(q.break_even_price),
            "currency": q.currency,
            "target_assumed": "target_price" not in p.fields,
        },
        "extra_production_cost": extra_cost,
    }


async def _read_limited(file: UploadFile, max_bytes: int) -> bytes:
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(413, f"File too large (max {max_bytes // (1024 * 1024)} MB).")
    return data


async def _ocr(images: list[tuple[bytes, str]]) -> dict:
    text = await run_in_threadpool(vision.read_scan, images)
    if not text:
        raise HTTPException(422, "We could not read this image automatically. Please paste the text instead.")
    return {"text": text[:20000], "ocr": True, "provenance": "AI_SUGGESTED — check the text before analysing"}


@app.post("/api/rfq/upload", dependencies=[Depends(rate_limit(10, 60))])
async def rfq_upload(file: UploadFile = File(...)) -> dict:
    data = await _read_limited(file, settings().upload_max_mb * 1024 * 1024)
    if mime := vision.sniff_image(data):  # photo or screenshot of a message
        return await _ocr([(data, mime)])
    if data[:4] == b"%PDF":  # type sniffing, not the filename
        import fitz  # PyMuPDF

        try:
            with fitz.open(stream=data, filetype="pdf") as doc:
                if doc.page_count > 20:
                    raise HTTPException(413, "PDF has too many pages (max 20).")
                text = "\n".join(page.get_text() for page in doc)
                scans = []
                if len(text.strip()) < 20:  # scanned: render the first pages for OCR
                    scans = [(doc[i].get_pixmap(dpi=110).tobytes("png"), "image/png") for i in range(min(doc.page_count, 3))]
        except HTTPException:
            raise
        except Exception:  # noqa: BLE001 - any parser failure becomes a friendly 422
            raise HTTPException(422, "Could not read this PDF.") from None
        if scans:
            return await _ocr(scans)
    else:
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(415, "Please upload a PDF, photo or plain-text file.") from None
    return {"text": text[:20000], "ocr": False}


# ---------- Machine Eye & voice transcription ----------
@app.post("/api/vision/machine-eye", dependencies=[Depends(rate_limit(8, 60))])
async def machine_eye(files: list[UploadFile] = File(...)) -> dict:
    if len(files) > 3:
        raise HTTPException(413, "Please send up to 3 photos.")
    images = []
    for f in files:
        data = await _read_limited(f, 4 * 1024 * 1024)
        mime = vision.sniff_image(data)
        if not mime:
            raise HTTPException(415, "Please upload JPEG, PNG or WebP photos.")
        images.append((data, mime))
    res = await run_in_threadpool(vision.machine_eye, images)
    if res is None:
        raise HTTPException(503, "Photo analysis is not available right now. Please use the form instead.")
    return {"result": res.model_dump(), "provenance": "AI_SUGGESTED — confirm or edit before saving"}


@app.post("/api/voice/transcribe", dependencies=[Depends(rate_limit(10, 60))])
async def voice_transcribe(file: UploadFile = File(...), language: str = "ur") -> dict:
    data = await _read_limited(file, settings().upload_max_mb * 1024 * 1024)
    kind = vision.sniff_audio(data)
    if not kind:
        raise HTTPException(415, "Unsupported audio format.")
    from app.ai import llm

    text = await run_in_threadpool(llm.transcribe, data, *kind, language if language in ("en", "ur") else None)
    if not text:
        raise HTTPException(503, "Voice transcription is not available right now. Please type instead.")
    return {"transcript": text, "provenance": "AI_SUGGESTED — confirm before saving"}


# ---------- Voice agent ----------
class AssistantIn(BaseModel):
    message: str = Field(min_length=1, max_length=600)
    lang: assistant.Lang | None = None  # None: reply in the language of the question
    rfq_text: str | None = Field(default=None, max_length=20000)
    history: list[str] = Field(default_factory=list, max_length=6)


@app.post("/api/assistant", dependencies=[Depends(rate_limit(30, 60))])
def assistant_ep(body: AssistantIn) -> dict:
    demo = seeds.rfq("rfq-nordfeld")
    return assistant.answer(
        body.message,
        body.rfq_text or demo["text"],
        seeds.factory(),
        sender=None if body.rfq_text else demo.get("sender"),
        lang=body.lang,
        history=[h[:200] for h in body.history],
    ).model_dump()


# ---------- Cluster intelligence ----------
@app.get("/api/cluster", dependencies=[RL])
def cluster_ep() -> dict:
    return cluster.overview()


# ---------- ReverseQuote ----------
class QuoteIn(BaseModel):
    rfq_text: str | None = None
    rfq_id: str | None = "rfq-nordfeld"
    price: Decimal | None = None
    overrides: dict[str, Any] | None = None


def _rfq_text(rfq_text: str | None, rfq_id: str | None) -> str:
    if rfq_text:
        return rfq_text
    r = seeds.rfq(rfq_id or "rfq-nordfeld")
    if r is None:
        raise HTTPException(404, "Unknown demo RFQ.")
    return r["text"]


@app.post("/api/quote", dependencies=[RL])
def quote(body: QuoteIn) -> dict:
    p = parse(_rfq_text(body.rfq_text, body.rfq_id), use_llm=False)
    qi = pipeline.quote_inputs(p, overrides=body.overrides)
    res = reversequote.evaluate(qi, body.price)
    return {"inputs": qi.model_dump(mode="json"), "result": res.model_dump(mode="json")}


@app.post("/api/quote/raw", dependencies=[RL])
def quote_raw(body: reversequote.QuoteInputs, price: Decimal | None = None) -> dict:
    return reversequote.evaluate(body, price).model_dump(mode="json")


# ---------- Simulation ----------
class SimIn(BaseModel):
    rfq_id: str | None = "rfq-nordfeld"
    rfq_text: str | None = None
    price: float | None = None
    advance_pct: float | None = Field(default=None, ge=0, le=1)
    balance_terms: reversequote.BalanceTerms | None = None
    production_days: int | None = Field(default=None, gt=0)
    seed: int = 42
    runs: int = Field(default=5000, ge=500, le=20000)
    assumptions: simulator.Assumptions | None = None
    staged_shipments: int = Field(default=1, ge=1, le=4)
    missing_certifications: bool = True  # demo factory lacks the BSCI audit the buyer requires


@app.post("/api/simulate", dependencies=[Depends(rate_limit(40, 60))])
def simulate(body: SimIn) -> dict:
    p = parse(_rfq_text(body.rfq_text, body.rfq_id), use_llm=False)
    ov = {
        "advance_pct": Decimal(str(body.advance_pct)) if body.advance_pct is not None else None,
        "balance_terms": body.balance_terms,
        "production_days": body.production_days,
    }
    qi = pipeline.quote_inputs(p, overrides=ov)
    d = pipeline.deal_inputs(qi, p.days_until_deadline, body.missing_certifications, body.price, body.seed, body.runs)
    upd: dict[str, Any] = {"staged_shipments": body.staged_shipments}
    if body.assumptions:
        upd["assumptions"] = body.assumptions.model_copy(
            update={"missing_cert_rejection_prob": 0.15 if body.missing_certifications else 0.0}
        )
    d = d.model_copy(update=upd)
    base = simulator.simulate(d)
    return {"inputs": d.model_dump(), "result": base.model_dump(), "mitigations": [m.model_dump() for m in simulator.mitigations(d, base)]}


# ---------- Compliance / Trust ----------
class ComplianceIn(BaseModel):
    product_family: str = "footballs"
    product_text: str = "hand stitched match football"
    market: str = "DE"
    required_by_buyer: list[str] = Field(default_factory=list)


@app.post("/api/compliance", dependencies=[RL])
def compliance_ep(body: ComplianceIn) -> dict:
    return compliance.analyse(
        body.product_family, body.product_text, body.market, seeds.factory()["capability"]["certifications"], body.required_by_buyer
    ).model_dump()


@app.post("/api/trust", dependencies=[RL])
def trust_ep(body: RfqIn) -> dict:
    return trust.assess(body.text, body.sender).model_dump()


# ---------- Alliance & Cert ROI ----------
class AllianceIn(BaseModel):
    quantity: int = Field(default=12000, gt=0, le=1_000_000)
    deadline_days: int = Field(default=79, gt=0)
    coordination_penalty_usd: float = 400
    exclude: list[str] = Field(default_factory=list)


@app.post("/api/alliance", dependencies=[Depends(rate_limit(30, 60))])
def alliance_ep(body: AllianceIn) -> dict:
    partners = [alliance.PartnerFactory(**p) for p in seeds.partners() if p["id"] not in body.exclude]
    req = alliance.AllianceRequest(
        quantity=body.quantity,
        stages=["panel cutting", "screen printing", "hand stitching", "inflation testing", "packing"],
        months_available=round(body.deadline_days / 30, 2),
        deadline_days=body.deadline_days,
        coordination_penalty_usd=body.coordination_penalty_usd,
    )
    res = alliance.solve(req, partners)
    return {
        "request": req.model_dump(),
        "result": res.model_dump(),
        "partners": [p.model_dump() for p in partners],
        "provenance": seeds.load("partner_factories")["_meta"]["provenance"],
        "terms_checklist": [
            "Who owns the buyer relationship and the export contract",
            "Quality standard and who inspects each stage",
            "Payment split and timing between partners",
            "What happens if one partner is late",
            "Confidentiality of buyer and price information",
            "Dispute resolution (e.g. chamber mediation)",
            "Have a lawyer review before signing — this is a non-binding checklist",
        ],
    }


class RoiIn(BaseModel):
    budget_pkr: float = Field(default=1_500_000, ge=0)
    max_months: float = Field(default=6, ge=0)


@app.post("/api/cert-roi", dependencies=[RL])
def cert_roi_ep(body: RoiIn) -> dict:
    f = seeds.factory()
    rfq = parse(seeds.rfq("rfq-nordfeld")["text"], use_llm=False)
    qi = pipeline.quote_inputs(rfq, f)
    opps = []
    for s in seeds.buyer_signals()["signals"]:
        if not s.get("indicative_price_usd") or not s.get("quantity"):
            continue
        q = qi.model_copy(update={"quantity": s["quantity"], "target_price": Decimal(str(s["indicative_price_usd"]))})
        r = reversequote.evaluate(q)
        annual_margin = max(float(r.margin_per_unit), 0) * s["quantity"] * float(qi.fx_pkr_per_unit_currency)
        opps.append(
            cert_roi.Opportunity(
                id=s["id"],
                label=s["buyer_label"],
                required_certs=s["required_certifications"],
                expected_annual_margin_pkr=round(annual_margin),
                win_probability=round(0.4 * s["confidence"], 3),
            )
        )
    held = [c["code"] for c in f["capability"]["certifications"] if c.get("status") == "VERIFIED"]
    req = cert_roi.RoiRequest(
        candidates=[cert_roi.CertCandidate(**c) for c in seeds.cert_candidates()["candidates"]],
        held=held,
        opportunities=opps,
        budget_pkr=body.budget_pkr,
        max_months=body.max_months,
    )
    res = cert_roi.plan(req)
    return {
        "result": res.model_dump(),
        "opportunities": [o.model_dump() for o in opps],
        "provenance": seeds.cert_candidates()["_meta"]["provenance"],
    }


# ---------- Reverse Engineering Run ----------
def _stream(text: str, sender: str | None) -> EventSourceResponse:
    prof = seeds.factory()  # capture now: the stream outlives the request context

    async def events():
        async for ev in iterate_in_threadpool(pipeline.run(text, sender, profile=prof)):
            yield {"event": ev["type"], "data": json.dumps(ev, default=str)}

    return EventSourceResponse(events())


@app.get("/api/run/stream", dependencies=[Depends(rate_limit(20, 60))])
async def run_stream(rfq_id: str = "rfq-nordfeld"):
    r = seeds.rfq(rfq_id)
    if r is None:
        raise HTTPException(404, "Unknown demo RFQ.")
    return _stream(r["text"], r.get("sender"))


class RunIn(BaseModel):
    text: str = Field(min_length=10, max_length=20000)
    sender: str | None = None


@app.post("/api/run/stream", dependencies=[Depends(rate_limit(20, 60))])
async def run_stream_custom(body: RunIn):
    return _stream(body.text, body.sender)


@app.post("/api/run", dependencies=[Depends(rate_limit(20, 60))])
def run_custom(body: RunIn) -> dict:
    events = list(pipeline.run(body.text, body.sender))
    return {"events": [e for e in events if e["type"] == "stage" and e["status"] != "running"], "result": events[-1]}


# ---------- Documents ----------
class DocIn(BaseModel):
    rfq_id: str | None = "rfq-nordfeld"
    rfq_text: str | None = None
    price: Decimal | None = None
    lang: str = "en"


@app.post("/api/documents/quotation.pdf", dependencies=[Depends(rate_limit(20, 60))])
def quotation_pdf(body: DocIn, db: Session = Depends(get_db)) -> Response:
    text = _rfq_text(body.rfq_text, body.rfq_id)
    p = parse(text, use_llm=False)
    qi = pipeline.quote_inputs(p)
    q = reversequote.evaluate(qi)
    price = float(body.price) if body.price else float(q.anchor_price)
    dest = p.fields["destination"].value if "destination" in p.fields else "DE"
    comp = compliance.analyse(
        p.product_family or "footballs",
        p.fields["product"].value if "product" in p.fields else "",
        dest,
        seeds.factory()["capability"]["certifications"],
        p.required_certifications,
    )
    qd = q.model_dump(mode="json") | {"incoterm": qi.incoterm.value}
    pdf = generate.quotation_pdf(seeds.factory(), {k: v.model_dump() for k, v in p.fields.items()}, qd, price, comp.model_dump())
    audit(db, None, "export_quotation_pdf", rfq=body.rfq_id)
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="quotation.pdf"'})


@app.post("/api/documents/summary", dependencies=[RL])
def summary(body: DocIn) -> dict:
    text = _rfq_text(body.rfq_text, body.rfq_id)
    p = parse(text, use_llm=False)
    qi = pipeline.quote_inputs(p)
    q = reversequote.evaluate(qi, body.price).model_dump(mode="json")
    d = pipeline.deal_inputs(qi, p.days_until_deadline, False, float(body.price) if body.price else None, runs=2000)
    sim = simulator.simulate(d).model_dump()
    fields = {k: v.model_dump() for k, v in p.fields.items()}
    return {
        "whatsapp_en": generate.whatsapp_summary(seeds.factory()["factory"]["name"], fields, q, sim, None, "en"),
        "whatsapp_ur": generate.whatsapp_summary(seeds.factory()["factory"]["name"], fields, q, sim, None, "ur"),
        "spec_sheet": generate.spec_sheet(fields),
        "clarifying_questions": p.missing_questions,
        "urdu_note": "Urdu text to be reviewed by a native speaker.",
    }


# ---------- Negotiation Dojo ----------
class DojoStart(BaseModel):
    persona: str = "hard"
    rfq_id: str | None = "rfq-nordfeld"


class DojoReply(BaseModel):
    session_id: str
    message: str = Field(min_length=1, max_length=1000)


@app.post("/api/dojo/start", dependencies=[RL])
def dojo_start(body: DojoStart) -> dict:
    p = parse(_rfq_text(None, body.rfq_id), use_llm=False)
    q = reversequote.evaluate(pipeline.quote_inputs(p))
    return negotiation.start(
        float(q.walk_away_price), float(q.anchor_price), float(q.evaluated_price), body.persona, q.currency
    ).model_dump()


@app.post("/api/dojo/reply", dependencies=[RL])
def dojo_reply(body: DojoReply) -> dict:
    try:
        return negotiation.reply(body.session_id, body.message).model_dump()
    except KeyError as e:
        raise HTTPException(404, str(e)) from None


# ---------- Voice intake (Roman Urdu / Urdu / English) ----------
class VoiceIn(BaseModel):
    transcript: str = Field(min_length=3, max_length=4000)


class VoiceDna(BaseModel):
    product: str | None
    monthly_capacity_units: int | None
    workers: int | None
    materials: list[str] | None
    machinery: list[str] | None
    certifications: list[str] | None
    readback_en: str
    readback_ur: str


@app.post("/api/voice/intake", dependencies=[Depends(rate_limit(20, 60))])
def voice_intake(body: VoiceIn) -> dict:
    from app.ai import llm
    from app.services.voice import rule_intake

    res = llm.structured(
        VoiceDna,
        "Extract the factory's Export DNA from this spoken transcript (Urdu, Roman Urdu or English). "
        "Convert Urdu number words to digits. Give a short read-back in English and in Urdu script.\n\n"
        + llm.wrap_untrusted(body.transcript),
    )
    if res is not None:
        data = {k: ([] if v is None and k in ("materials", "machinery", "certifications") else v) for k, v in res.model_dump().items()}
        return {"extracted": data, "extractor": "ai", "provenance": "AI_SUGGESTED — confirm before saving"}
    return {"extracted": rule_intake(body.transcript), "extractor": "rules", "provenance": "AI_SUGGESTED — confirm before saving"}


# ---------- Auth, profile, privacy ----------
class Creds(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


@app.post("/api/auth/register", dependencies=[Depends(rate_limit(5, 60))])
def register(body: Creds, db: Session = Depends(get_db)) -> dict:
    if db.query(User).filter(User.email == body.email.lower()).first():
        raise HTTPException(409, "An account with this email already exists.")
    u = User(email=body.email.lower(), password_hash=hash_password(body.password))
    db.add(u)
    db.commit()
    db.add(FactoryProfile(user_id=u.id, data=seeds.factory()))
    db.commit()
    audit(db, u.id, "register")
    return {"token": make_token(u.id), "email": u.email}


@app.post("/api/auth/login", dependencies=[Depends(rate_limit(10, 60))])
def login(body: Creds, db: Session = Depends(get_db)) -> dict:
    u = db.query(User).filter(User.email == body.email.lower()).first()
    if not u or not verify_password(body.password, u.password_hash):
        raise HTTPException(401, "Email or password is incorrect.")
    return {"token": make_token(u.id), "email": u.email}


@app.get("/api/me/profile")
def get_profile(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    prof = db.query(FactoryProfile).filter(FactoryProfile.user_id == user.id).first()  # row-level isolation
    return {"email": user.email, "profile": prof.data if prof else None}


@app.put("/api/me/profile")
def put_profile(data: dict, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    if len(json.dumps(data)) > 200_000:
        raise HTTPException(413, "Profile too large.")
    prof = db.query(FactoryProfile).filter(FactoryProfile.user_id == user.id).first()
    if prof is None:
        prof = FactoryProfile(user_id=user.id, data=data)
        db.add(prof)
    else:
        prof.data = data
    db.commit()
    audit(db, user.id, "profile_update")
    return {"ok": True}


@app.get("/api/me/export")
def export_me(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    prof = db.query(FactoryProfile).filter(FactoryProfile.user_id == user.id).all()
    shares = db.query(SharePackage).filter(SharePackage.user_id == user.id).all()
    logs = db.query(AuditLog).filter(AuditLog.user_id == user.id).all()
    audit(db, user.id, "data_export")
    return {
        "email": user.email,
        "profiles": [p.data for p in prof],
        "shares": [{"id": s.id, "expires_at": s.expires_at.isoformat(), "revoked": s.revoked} for s in shares],
        "audit": [{"action": a.action, "at": a.at.isoformat()} for a in logs],
    }


@app.delete("/api/me")
def delete_me(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    uid = user.id
    db.query(FactoryProfile).filter(FactoryProfile.user_id == uid).delete()
    db.query(SharePackage).filter(SharePackage.user_id == uid).delete()
    db.delete(user)
    db.commit()
    audit(db, None, "account_deleted", former_user=uid)
    return {"deleted": True}


# ---------- Export Passport share links (signed, expiring, revocable) ----------
class ShareIn(BaseModel):
    days_valid: int = Field(default=14, ge=1, le=90)
    include: list[str] = Field(default_factory=lambda: ["profile", "certifications", "capacity"])


def _passport_payload(include: list[str]) -> dict:
    f = seeds.factory()
    cap = f["capability"]
    out: dict[str, Any] = {"factory": {k: f["factory"][k] for k in ("name", "city", "country", "workers")}}
    if "capacity" in include:
        out["capacity"] = {
            "monthly_capacity_units": cap["monthly_capacity_units"],
            "process_stages": cap["process_stages"],
            "provenance": "USER_DECLARED",
        }
    if "certifications" in include:
        out["certifications"] = [
            {"name": c["name"], "status": c["status"], "expiry": c.get("expiry"), "evidence_sha256": c.get("sha256")}
            for c in cap["certifications"]
        ]
    out["demo"] = factory_profile.active.get() is None
    return out


@app.post("/api/passport/share", dependencies=[Depends(rate_limit(15, 60))])
def create_share(body: ShareIn, db: Session = Depends(get_db)) -> dict:
    sid = secrets.token_urlsafe(10)
    exp = datetime.now(UTC) + timedelta(days=body.days_valid)
    ts = int(exp.timestamp())
    db.add(SharePackage(id=sid, user_id=None, payload=_passport_payload(body.include), expires_at=exp))
    db.commit()
    audit(db, None, "share_created", share=sid, days=body.days_valid)
    sig = sign_share(sid, ts)
    url = f"{settings().public_base_url}/verify/{sid}?e={ts}&s={sig}"
    # QR generated locally (never sent to a third-party QR service)
    import base64
    import io

    import qrcode
    import qrcode.image.svg

    buf = io.BytesIO()
    qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage, box_size=8).save(buf)
    qr = "data:image/svg+xml;base64," + base64.b64encode(buf.getvalue()).decode()
    return {
        "id": sid,
        "expires_at": exp.isoformat(),
        "url": url,
        "e": ts,
        "s": sig,
        "qr": qr,
        "revoke_token": sign_share(f"revoke:{sid}", 0),
    }


@app.get("/api/passport/verify/{sid}")
def verify(sid: str, e: int, s: str, db: Session = Depends(get_db)) -> dict:
    sp = db.get(SharePackage, sid)
    if not sp or sp.revoked or not verify_share(sid, e, s):
        raise HTTPException(404, "This link is invalid, expired or has been revoked.")
    return {
        "payload": sp.payload,
        "expires_at": sp.expires_at.isoformat(),
        "legend": {"VERIFIED": "Checked against an uploaded document", "SELF_DECLARED": "Stated by the manufacturer, not yet verified"},
    }


class RevokeIn(BaseModel):
    revoke_token: str = Field(min_length=1, max_length=100)


@app.post("/api/passport/revoke/{sid}", dependencies=[RL])
def revoke(sid: str, body: RevokeIn, db: Session = Depends(get_db)) -> dict:
    sp = db.get(SharePackage, sid)
    if not sp or not hmac.compare_digest(body.revoke_token.encode(), sign_share(f"revoke:{sid}", 0).encode()):
        raise HTTPException(404, "Not found.")
    sp.revoked = True
    db.commit()
    audit(db, None, "share_revoked", share=sid)
    return {"revoked": True}


# ---------- Optional: serve the built web app from the same origin (single-URL deploys / tunnels) ----------
_web_dist = os.getenv("WEB_DIST", "").strip()
if _web_dist and os.path.isdir(_web_dist):
    from fastapi.responses import FileResponse
    from fastapi.staticfiles import StaticFiles

    app.mount("/assets", StaticFiles(directory=os.path.join(_web_dist, "assets")), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        if path.startswith("api/"):
            raise HTTPException(404, "Not found.")
        candidate = os.path.realpath(os.path.join(_web_dist, path))
        if path and candidate.startswith(os.path.realpath(_web_dist)) and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_web_dist, "index.html"))
