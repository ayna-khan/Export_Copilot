"""Factory Alliance Builder — compose a consortium of small factories (CP-SAT).

Sets: factories f, production stages s.
Variables: x[f,s] integer units of stage s made by factory f;
           z[f,s] binary "f does stage s"; y[f] binary "f is a partner".
Constraints:
  Σ_f x[f,s] = Q                         (every stage fully covered)
  x[f,s] ≤ cap[f,s] · z[f,s]             (capacity within the deadline window)
  x[f,s] ≥ MOQ_f · z[f,s]                (minimum order quantity if used)
  z[f,s] ≤ y[f]
  y[f] = 0 if lead time > deadline or required certification missing for a
         certified stage
Objective: min Σ cost[f,s]·x[f,s] + coordination_penalty · Σ y[f]
           + handoff_penalty · (stages split across >1 factory)
Falls back to a greedy allocator if CP-SAT is unavailable or times out.
"""

from __future__ import annotations

from pydantic import BaseModel, Field


class PartnerFactory(BaseModel):
    id: str
    name: str
    city: str = "Sialkot"
    stage_capacity: dict[str, int]  # units per month per stage
    stage_cost_usd: dict[str, float]  # cost per unit per stage
    moq: int = Field(default=0, ge=0)
    lead_time_days: int = Field(default=30, ge=0)
    certifications: list[str] = Field(default_factory=list)
    simulated: bool = True  # demo partner profiles are SIMULATED


class AllianceRequest(BaseModel):
    quantity: int = Field(gt=0)
    stages: list[str]
    months_available: float = Field(gt=0)
    deadline_days: int = Field(gt=0)
    required_certifications: dict[str, list[str]] = Field(default_factory=dict)  # stage -> certs
    coordination_penalty_usd: float = 400.0
    handoff_penalty_usd: float = 150.0
    target_price_usd: float | None = None
    time_limit_s: float = 5.0


class Allocation(BaseModel):
    factory_id: str
    factory_name: str
    stage: str
    units: int
    unit_cost_usd: float
    cost_usd: float


class AllianceResult(BaseModel):
    feasible: bool
    solver: str
    status: str
    partners: list[str]
    allocations: list[Allocation]
    total_cost_usd: float
    cost_per_unit_usd: float
    coordination_cost_usd: float
    joint_quote_per_unit_usd: float | None
    bottlenecks: list[str]
    single_points_of_failure: list[str]
    payment_split: dict[str, float]
    notes: list[str]


def _eligible(f: PartnerFactory, s: str, req: AllianceRequest) -> bool:
    if f.lead_time_days > req.deadline_days:
        return False
    if f.stage_capacity.get(s, 0) <= 0 or s not in f.stage_cost_usd:
        return False
    need = {c.lower() for c in req.required_certifications.get(s, [])}
    return need <= {c.lower() for c in f.certifications}


def _summarise(
    req: AllianceRequest, factories: list[PartnerFactory], alloc: dict[tuple[str, str], int], solver: str, status: str
) -> AllianceResult:
    by_id = {f.id: f for f in factories}
    rows = []
    for (fid, s), u in sorted(alloc.items()):
        if u <= 0:
            continue
        c = by_id[fid].stage_cost_usd[s]
        rows.append(Allocation(factory_id=fid, factory_name=by_id[fid].name, stage=s, units=u, unit_cost_usd=c, cost_usd=round(c * u, 2)))
    partners = sorted({r.factory_id for r in rows})
    production = sum(r.cost_usd for r in rows)
    split_stages = sum(1 for s in req.stages if len({r.factory_id for r in rows if r.stage == s}) > 1)
    coord = req.coordination_penalty_usd * max(len(partners) - 1, 0) + req.handoff_penalty_usd * split_stages
    total = production + coord
    cpu = total / req.quantity

    bottlenecks, spof = [], []
    for s in req.stages:
        cap_total = sum(int(f.stage_capacity.get(s, 0) * req.months_available) for f in factories if _eligible(f, s, req))
        if cap_total and req.quantity / cap_total > 0.85:
            bottlenecks.append(f"{s}: {round(req.quantity / cap_total * 100)}% of all eligible capacity is needed.")
        makers = [r for r in rows if r.stage == s]
        if len(makers) == 1:
            # SPOF if no other eligible factory could take over this stage alone
            others = [
                f
                for f in factories
                if f.id != makers[0].factory_id
                and _eligible(f, s, req)
                and f.stage_capacity.get(s, 0) * req.months_available >= req.quantity
            ]
            if not others:
                spof.append(f"{s} depends entirely on {makers[0].factory_name} — no backup factory has enough capacity.")
    share = {p: round(sum(r.cost_usd for r in rows if r.factory_id == p) / production, 4) if production else 0 for p in partners}
    joint = None
    notes = ["Partner profiles are SIMULATED demo data.", "Collaboration terms are a non-binding checklist — have a lawyer review."]
    if req.target_price_usd:
        joint = round(req.target_price_usd, 2)
        if cpu > req.target_price_usd:
            notes.append(f"Joint cost {cpu:.2f} USD/unit exceeds the target {req.target_price_usd:.2f} — negotiate or drop a partner.")
    return AllianceResult(
        feasible=True,
        solver=solver,
        status=status,
        partners=partners,
        allocations=rows,
        total_cost_usd=round(total, 2),
        cost_per_unit_usd=round(cpu, 4),
        coordination_cost_usd=round(coord, 2),
        joint_quote_per_unit_usd=joint,
        bottlenecks=bottlenecks,
        single_points_of_failure=spof,
        payment_split=share,
        notes=notes,
    )


def _infeasible(solver: str, reason: str) -> AllianceResult:
    return AllianceResult(
        feasible=False,
        solver=solver,
        status="INFEASIBLE",
        partners=[],
        allocations=[],
        total_cost_usd=0,
        cost_per_unit_usd=0,
        coordination_cost_usd=0,
        joint_quote_per_unit_usd=None,
        bottlenecks=[],
        single_points_of_failure=[],
        payment_split={},
        notes=[reason],
    )


def solve_greedy(req: AllianceRequest, factories: list[PartnerFactory]) -> AllianceResult:
    """Fallback: per stage, fill from the cheapest eligible factory upward."""
    alloc: dict[tuple[str, str], int] = {}
    for s in req.stages:
        left = req.quantity
        for f in sorted((f for f in factories if _eligible(f, s, req)), key=lambda f: f.stage_cost_usd[s]):
            cap = int(f.stage_capacity[s] * req.months_available)
            take = min(cap, left)
            if take < f.moq:
                continue
            alloc[(f.id, s)] = take
            left -= take
            if left == 0:
                break
        if left > 0:
            return _infeasible("greedy", f"Not enough eligible capacity for stage '{s}' ({left:,} units short).")
    return _summarise(req, factories, alloc, "greedy", "FEASIBLE")


def solve(req: AllianceRequest, factories: list[PartnerFactory]) -> AllianceResult:
    try:
        from ortools.sat.python import cp_model
    except ImportError:  # pragma: no cover
        return solve_greedy(req, factories)

    m = cp_model.CpModel()
    SCALE = 100  # costs in cents for integer objective
    x, z, y = {}, {}, {}
    for f in factories:
        y[f.id] = m.NewBoolVar(f"y_{f.id}")
        for s in req.stages:
            if not _eligible(f, s, req):
                continue
            cap = int(f.stage_capacity[s] * req.months_available)
            x[f.id, s] = m.NewIntVar(0, cap, f"x_{f.id}_{s}")
            z[f.id, s] = m.NewBoolVar(f"z_{f.id}_{s}")
            m.Add(x[f.id, s] <= cap * z[f.id, s])
            m.Add(x[f.id, s] >= min(f.moq, cap) * z[f.id, s])
            m.Add(z[f.id, s] <= y[f.id])
    split = {}
    for s in req.stages:
        vars_s = [x[k] for k in x if k[1] == s]
        if not vars_s:
            return _infeasible("cp-sat", f"No eligible factory for stage '{s}'.")
        m.Add(sum(vars_s) == req.quantity)
        # split[s] = 1 if more than one factory does stage s
        split[s] = m.NewBoolVar(f"split_{s}")
        zs = [z[k] for k in z if k[1] == s]
        m.Add(sum(zs) <= 1 + len(zs) * split[s])
    # each partner must do something
    for f in factories:
        zf = [z[k] for k in z if k[0] == f.id]
        if zf:
            m.Add(sum(zf) >= y[f.id])
        else:
            m.Add(y[f.id] == 0)

    by_id = {f.id: f for f in factories}
    obj = sum(int(round(by_id[fid].stage_cost_usd[s] * SCALE)) * v for (fid, s), v in x.items())
    obj += int(req.coordination_penalty_usd * SCALE) * sum(y.values())
    obj += int(req.handoff_penalty_usd * SCALE) * sum(split.values())
    m.Minimize(obj)

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = req.time_limit_s
    solver.parameters.num_search_workers = 4
    solver.parameters.random_seed = 7
    st = solver.Solve(m)
    if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        alloc = {k: int(solver.Value(v)) for k, v in x.items()}
        return _summarise(req, factories, alloc, "cp-sat", "OPTIMAL" if st == cp_model.OPTIMAL else "FEASIBLE")
    if st == cp_model.INFEASIBLE:
        return _infeasible(
            "cp-sat", "No combination of partners can meet quantity, capacity, MOQ, lead time and certification constraints."
        )
    return solve_greedy(req, factories)  # timeout/unknown → fallback
