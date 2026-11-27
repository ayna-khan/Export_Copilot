from decimal import Decimal as D

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st
from pydantic import ValidationError

from engines.reversequote import BalanceTerms, BomLine, Incoterm, LabourStage, QuoteInputs, evaluate


def base(**kw):
    data = dict(
        product="Hand-stitched match football",
        quantity=5000,
        target_price=D("9.50"),
        fx_pkr_per_unit_currency=D("280"),
        incoterm=Incoterm.FOB,
        bom=[
            BomLine(name="PU panels", qty_per_unit=D("32"), unit_price_pkr=D("12")),
            BomLine(name="Latex bladder", qty_per_unit=D("1"), unit_price_pkr=D("320")),
        ],
        labour=[LabourStage(name="Stitching", minutes_per_unit=D("90"), wage_pkr_per_minute=D("3"))],
        packaging_pkr_per_unit=D("35"),
        inland_freight_pkr_per_shipment=D("60000"),
        export_docs_pkr_per_shipment=D("40000"),
        tooling_setup_pkr_per_order=D("50000"),
    )
    data.update(kw)
    return QuoteInputs(**data)


def test_waterfall_sums_to_landed_cost():
    r = evaluate(base())
    assert abs(sum(line.amount for line in r.waterfall) - r.landed_cost_per_unit) < D("0.01")


def test_break_even_has_zero_margin():
    inp = base()
    r = evaluate(inp)
    r2 = evaluate(inp, price=r.break_even_price)
    assert abs(r2.margin_per_unit) <= D("0.01")


def test_walk_away_hits_min_margin_and_anchor_above_walk_away():
    inp = base()
    r = evaluate(inp)
    at = evaluate(inp, price=r.walk_away_price)
    assert abs(at.margin_pct - inp.min_margin_pct) < D("0.002")
    assert r.anchor_price > r.walk_away_price > r.break_even_price


def test_min_viable_quantity_covers_fixed_costs():
    inp = base()
    r = evaluate(inp)
    assert r.min_viable_quantity is not None
    small = evaluate(base(quantity=r.min_viable_quantity), price=inp.target_price)
    assert small.margin_per_unit >= D("-0.01")


def test_not_viable_when_price_below_variable_cost():
    r = evaluate(base(target_price=D("0.50")))
    assert r.min_viable_quantity is None and r.verdict == "LOSS"


def test_incoterm_cif_costs_more_than_fob():
    fob = evaluate(base(main_freight_per_unit=D("0.40")))
    cif = evaluate(base(incoterm=Incoterm.CIF, main_freight_per_unit=D("0.40")))
    assert cif.landed_cost_per_unit > fob.landed_cost_per_unit


def test_longer_payment_terms_cost_more():
    a = evaluate(base(balance_terms=BalanceTerms.LC_AT_SIGHT))
    b = evaluate(base(balance_terms=BalanceTerms.NET_90))
    assert b.landed_cost_per_unit > a.landed_cost_per_unit


def test_concession_ladder_sorted_by_ratio():
    r = evaluate(base())
    ratios = [c.ratio for c in r.concessions]
    assert ratios == sorted(ratios, reverse=True) and len(ratios) >= 4


def test_validation_rejects_bad_inputs():
    with pytest.raises(ValidationError):
        base(bom=[])
    with pytest.raises(ValidationError):
        base(quantity=0)
    with pytest.raises(ValidationError):
        base(target_price=D("-1"))
    with pytest.raises(ValidationError):
        base(min_margin_pct=D("0.3"), target_margin_pct=D("0.1"))


def test_formula_trace_present():
    keys = {t.key for t in evaluate(base()).trace}
    assert {"materials", "labour", "landed", "break_even", "walk_away", "anchor"} <= keys


money = st.decimals(min_value="0", max_value="500", places=2, allow_nan=False, allow_infinity=False)


@settings(max_examples=60, deadline=None)
@given(extra_mat=money, extra_pack=money, extra_fixed=st.decimals(min_value="0", max_value="500000", places=0))
def test_property_higher_cost_never_raises_margin(extra_mat, extra_pack, extra_fixed):
    a = base()
    b = base(
        bom=[
            BomLine(name="PU panels", qty_per_unit=D("32"), unit_price_pkr=D("12") + extra_mat),
            BomLine(name="Latex bladder", qty_per_unit=D("1"), unit_price_pkr=D("320")),
        ],
        packaging_pkr_per_unit=D("35") + extra_pack,
        tooling_setup_pkr_per_order=D("50000") + extra_fixed,
    )
    ra, rb = evaluate(a), evaluate(b)
    assert rb.margin_per_unit <= ra.margin_per_unit
    assert rb.break_even_price >= ra.break_even_price


@settings(max_examples=40, deadline=None)
@given(p=st.decimals(min_value="1", max_value="50", places=2))
def test_property_higher_price_never_lowers_margin(p):
    inp = base()
    assert evaluate(inp, price=p + D("1")).margin_per_unit >= evaluate(inp, price=p).margin_per_unit
