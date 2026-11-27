from engines.alliance import AllianceRequest, PartnerFactory, solve, solve_greedy

F = [
    PartnerFactory(
        id="a",
        name="A",
        stage_capacity={"cutting": 10000, "stitching": 4000},
        stage_cost_usd={"cutting": 0.5, "stitching": 3.0},
        moq=1000,
        lead_time_days=20,
        certifications=["ISO 9001"],
    ),
    PartnerFactory(id="b", name="B", stage_capacity={"stitching": 6000}, stage_cost_usd={"stitching": 3.2}, moq=1000, lead_time_days=25),
    PartnerFactory(
        id="c",
        name="C",
        stage_capacity={"stitching": 8000, "testing": 20000},
        stage_cost_usd={"stitching": 3.5, "testing": 0.2},
        moq=2000,
        lead_time_days=30,
        certifications=["ISO 9001"],
    ),
    PartnerFactory(id="slow", name="Slow", stage_capacity={"stitching": 50000}, stage_cost_usd={"stitching": 1.0}, lead_time_days=200),
]
REQ = AllianceRequest(quantity=20000, stages=["cutting", "stitching", "testing"], months_available=2, deadline_days=90)


def _check(res, req, factories):
    by = {f.id: f for f in factories}
    for s in req.stages:
        assert sum(a.units for a in res.allocations if a.stage == s) == req.quantity
    for a in res.allocations:
        f = by[a.factory_id]
        assert a.units <= f.stage_capacity[a.stage] * req.months_available
        assert a.units >= min(f.moq, f.stage_capacity[a.stage] * req.months_available)
        assert f.lead_time_days <= req.deadline_days


def test_cpsat_respects_constraints():
    r = solve(REQ, F)
    assert r.feasible and r.solver == "cp-sat"
    _check(r, REQ, F)
    assert "slow" not in r.partners


def test_certification_constraint():
    req = REQ.model_copy(update={"required_certifications": {"stitching": ["ISO 9001"]}})
    r = solve(req, F)
    assert r.feasible
    assert all(a.factory_id in {"a", "c"} for a in r.allocations if a.stage == "stitching")


def test_infeasible_when_capacity_short():
    r = solve(REQ.model_copy(update={"quantity": 500000}), F)
    assert not r.feasible


def test_greedy_fallback_valid_and_not_cheaper_than_cpsat():
    g, c = solve_greedy(REQ, F), solve(REQ, F)
    _check(g, REQ, F)
    assert c.total_cost_usd <= g.total_cost_usd + 1e-6


def test_payment_split_sums_to_one():
    r = solve(REQ, F)
    assert abs(sum(r.payment_split.values()) - 1) < 1e-3
