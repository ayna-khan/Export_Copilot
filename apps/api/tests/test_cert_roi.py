from engines.cert_roi import CertCandidate, Opportunity, RoiRequest, _value, brute_force, plan

REQ = RoiRequest(
    candidates=[CertCandidate(code="ISO9001", name="ISO 9001", cost_pkr=600000, months=4),
                CertCandidate(code="BSCI", name="amfori BSCI audit", cost_pkr=450000, months=3),
                CertCandidate(code="FIFA", name="FIFA Quality", cost_pkr=900000, months=5),
                CertCandidate(code="SLOW", name="Slow cert", cost_pkr=10, months=24)],
    opportunities=[Opportunity(id="o1", label="EU club supplier", required_certs=["ISO9001", "FIFA"],
                               expected_annual_margin_pkr=8_000_000, win_probability=0.3),
                   Opportunity(id="o2", label="UK retailer", required_certs=["BSCI"], expected_annual_margin_pkr=3_000_000,
                               win_probability=0.4),
                   Opportunity(id="o3", label="Local distributor", required_certs=[], expected_annual_margin_pkr=1_000_000,
                               win_probability=0.5),
                   Opportunity(id="o4", label="Slow", required_certs=["SLOW"], expected_annual_margin_pkr=99_000_000,
                               win_probability=1)],
    budget_pkr=1_600_000, max_months=6)


def test_matches_brute_force():
    r = plan(REQ)
    _, bf_val = brute_force(REQ)
    assert abs(_value(set(r.chosen), REQ)[0] - bf_val) < 1


def test_respects_budget_and_time():
    r = plan(REQ)
    assert r.total_cost_pkr <= REQ.budget_pkr
    assert "SLOW" not in r.chosen


def test_payback_and_ranking():
    r = plan(REQ)
    assert r.payback_months is None or r.payback_months > 0
    assert len(r.ranking) == 4
