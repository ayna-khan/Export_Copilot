from engines.feasibility import FactoryCapability, OrderRequirement, Status, check

CAP = FactoryCapability(
    monthly_capacity_units=4000,
    committed_units_per_month=1000,
    process_stages=["cutting", "printing", "hand stitching", "inflation testing"],
    materials_available=["PU", "latex bladder"],
    certifications=["ISO 9001"],
    lead_time_days_min=30,
)


def test_pass_when_everything_fits():
    r = check(
        CAP,
        OrderRequirement(
            quantity=5000,
            days_until_deadline=120,
            required_stages=["cutting", "hand stitching"],
            required_materials=["PU"],
            required_certifications=["ISO 9001"],
        ),
    )
    assert r.verdict == Status.PASS


def test_capacity_failure_flags_alliance():
    r = check(CAP, OrderRequirement(quantity=50000, days_until_deadline=90))
    cap = next(c for c in r.constraints if c.key == "capacity")
    assert cap.status == Status.FAIL and r.exceeds_capacity and "Alliance" in (cap.cheapest_fix or "")


def test_missing_stage_and_cert_fail():
    r = check(
        CAP,
        OrderRequirement(
            quantity=100, days_until_deadline=120, required_stages=["thermo bonding"], required_certifications=["FIFA Quality"]
        ),
    )
    keys = {c.key for c in r.constraints if c.status == Status.FAIL}
    assert {"stages", "certifications"} <= keys and r.verdict == Status.FAIL


def test_case_insensitive_matching():
    r = check(
        CAP, OrderRequirement(quantity=100, days_until_deadline=120, required_stages=["CUTTING"], required_certifications=["iso 9001"])
    )
    assert r.verdict == Status.PASS
