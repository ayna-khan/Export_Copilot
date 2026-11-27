from engines.matching import BuyerNeed, MakerProfile, lexical_similarity, rank, score_match

MAKER = MakerProfile(
    product_description="hand stitched PU match footballs size 5 training balls",
    monthly_capacity_units=3000,
    certifications=["ISO 9001"],
    floor_price_usd=8.0,
    served_regions=["Germany"],
)


def test_similarity_bounds():
    assert lexical_similarity("football", "football") > 0.99
    assert lexical_similarity("football", "scalpel") == 0


def test_score_in_unit_interval_and_factors_explained():
    r = score_match(
        MAKER,
        BuyerNeed(
            id="b1",
            product_interest="size 5 match footballs",
            quantity=5000,
            delivery_months=3,
            required_certifications=["ISO 9001"],
            indicative_price_usd=10,
            incoterm="FOB",
            region="Germany",
        ),
    )
    assert 0 <= r.score <= 1
    assert len(r.factors) == 6 and all(f.explanation for f in r.factors)
    assert abs(sum(f.weight for f in r.factors) - 1) < 1e-6


def test_better_fit_ranks_higher():
    good = BuyerNeed(id="good", product_interest="match footballs", quantity=4000, delivery_months=3, indicative_price_usd=10)
    bad = BuyerNeed(
        id="bad",
        product_interest="surgical scissors",
        quantity=200000,
        delivery_months=1,
        required_certifications=["CE MDR"],
        indicative_price_usd=5,
    )
    assert [r.buyer_id for r in rank(MAKER, [bad, good])] == ["good", "bad"]


def test_weights_adjustable():
    b = BuyerNeed(id="x", product_interest="footballs", required_certifications=["FIFA Quality"])
    lo = score_match(MAKER, b, {"certification": 0.0}).score
    hi = score_match(MAKER, b, {"certification": 5.0}).score
    assert lo > hi
