"""Spike 2 — minimal OR-Tools CP-SAT allocation across 3 toy factories.

Allocate 10,000 units of one product across 3 factories, minimising cost + a
fixed coordination cost per factory used, subject to capacity and MOQ.
Run:  python spikes/spike_cpsat.py
"""

import time

from ortools.sat.python import cp_model

FACTORIES = [  # name, capacity, unit cost (cents), MOQ
    ("A (Sialkot)", 4000, 310, 1000),
    ("B (Sambrial)", 5000, 295, 2000),
    ("C (Daska)", 6000, 330, 500),
]
ORDER = 10_000
COORD_COST = 40_000  # cents per extra partner


def main() -> int:
    t0 = time.perf_counter()
    m = cp_model.CpModel()
    x = [m.NewIntVar(0, cap, f"x_{i}") for i, (_, cap, _, _) in enumerate(FACTORIES)]
    y = [m.NewBoolVar(f"y_{i}") for i in range(len(FACTORIES))]
    for i, (_, cap, _, moq) in enumerate(FACTORIES):
        m.Add(x[i] <= cap * y[i])
        m.Add(x[i] >= moq * y[i])
    m.Add(sum(x) == ORDER)
    m.Minimize(sum(c * x[i] for i, (_, _, c, _) in enumerate(FACTORIES)) + COORD_COST * sum(y))
    s = cp_model.CpSolver()
    s.parameters.max_time_in_seconds = 5
    status = s.Solve(m)
    ms = (time.perf_counter() - t0) * 1000
    ok = status == cp_model.OPTIMAL
    alloc = {FACTORIES[i][0]: s.Value(x[i]) for i in range(len(FACTORIES))}
    # constraint checks
    assert sum(alloc.values()) == ORDER
    for name, cap, _, moq in FACTORIES:
        v = alloc[name]
        assert v == 0 or moq <= v <= cap
    print(f"CP-SAT status={s.StatusName(status)} objective={s.ObjectiveValue() / 100:.2f} USD time={ms:.1f} ms")
    print("allocation:", alloc)
    print("RESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
