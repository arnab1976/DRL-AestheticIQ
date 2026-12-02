"""
AestheticIQ — regression model + self-healing logic (backend mirror of the UI).

dwell_time(values)  : the dependent variable (Y) — predicted doctor viewing
                      time from the 10 principle values (X), priority-weighted.
self_heal(values)   : rectify failing principles to target and recompute.
"""
from __future__ import annotations
from .principles import PRINCIPLES, passes

BASELINE_S = 7.0
MAX_BONUS_S = 23.0

# "good" value to heal a failing principle toward (target, nudged into the pass band)
_GOOD = {
    "P1": 18, "P2": 72, "P3": 5, "P4": 38, "P5": 7.1,
    "P6": 82, "P7": 3, "P8": 88, "P9": 18, "P10": 320,
}


def _attainment(p, v) -> float:
    """0..1 how well value v meets principle p (used to weight dwell-time)."""
    good = _GOOD[p.pr]
    if p.invert:
        span = max(1e-6, (good * 2) - good)  # simple normalisation
        return max(0.0, min(1.0, (p.target * 2 - v) / (p.target * 2 - good + 1e-6)))
    span = max(1e-6, good - p.target)
    return max(0.0, min(1.0, (v - p.target) / span + 0.5))


def dwell_time(values: dict) -> float:
    """Predicted doctor dwell-time (seconds) — the dependent variable Y."""
    num = den = 0.0
    for i, p in enumerate(PRINCIPLES):
        w = 10 - i                      # priority weight: P1 heaviest
        a = 1.0 if passes(p, values[p.pr]) else _attainment(p, values[p.pr])
        num += a * w
        den += w
    return round(BASELINE_S + MAX_BONUS_S * (num / den), 1)


def audit(values: dict) -> list[dict]:
    """Per-principle pass/fail + recommendation."""
    out = []
    for p in PRINCIPLES:
        v = values[p.pr]
        ok = passes(p, v)
        out.append({
            "pr": p.pr, "key": p.key, "engine": p.engine,
            "measured": v, "target": p.target, "unit": p.unit,
            "pass": ok,
            "recommendation": None if ok else _recommend(p, v),
        })
    return out


def _recommend(p, v) -> str:
    direction = "Reduce" if p.invert else "Increase"
    return (f"{direction} {p.key.lower()} from {v}{p.unit} toward target "
            f"{p.target}{p.unit} (priority {p.pr}).")


def self_heal(values: dict) -> dict:
    """Return a healed copy: every failing principle moved to its good value."""
    healed = dict(values)
    for p in PRINCIPLES:
        if not passes(p, healed[p.pr]):
            healed[p.pr] = _GOOD[p.pr]
    return healed
