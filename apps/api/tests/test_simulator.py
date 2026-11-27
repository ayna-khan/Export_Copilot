from engines.simulator import DealInputs, mitigations, simulate

DEAL = DealInputs(
    quantity=5000,
    price_per_unit=9.5,
    fx_pkr=280,
    materials_pkr_per_unit=760,
    labour_pkr_per_unit=270,
    overhead_pkr_per_unit=155,
    logistics_pkr_per_order=100000,
    other_fixed_pkr_per_order=50000,
    advance_pct=0.0,
    balance_delay_days=60,
    production_days=45,
    deadline_days=85,
    runs=3000,
    seed=7,
)


def test_deterministic_with_seed():
    a, b = simulate(DEAL), simulate(DEAL)
    assert a.model_dump() == b.model_dump()


def test_different_seed_changes_samples():
    assert simulate(DEAL).p50 != simulate(DEAL.model_copy(update={"seed": 8})).p50


def test_percentiles_ordered_and_probabilities_valid():
    r = simulate(DEAL)
    assert r.p10 <= r.p50 <= r.p90
    assert 0 <= r.prob_loss <= 1 and 0 <= r.prob_late <= 1
    assert sum(h["count"] for h in r.histogram) == DEAL.runs
    assert r.tornado == sorted(r.tornado, key=lambda t: t.swing, reverse=True)


def test_advance_reduces_cash_gap_and_loss():
    base = simulate(DEAL)
    alt = simulate(DEAL.model_copy(update={"advance_pct": 0.5}))
    assert alt.peak_cash_gap_p90 < base.peak_cash_gap_p90
    assert alt.prob_loss <= base.prob_loss


def test_mitigations_run():
    ms = mitigations(DEAL)
    assert {m.key for m in ms} >= {"advance_30", "lc_sight", "staged"}
