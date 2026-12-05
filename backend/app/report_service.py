"""CRUD + compare helpers for report iterations (Phase C)."""
from __future__ import annotations
import secrets
from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .report_models import ReportBrandRow, ReportIteration, ReportRun
from .report_schemas import (
    CompareBrandRow,
    CompareOut,
    IterationCreate,
    IterationDetail,
    IterationOut,
    RunOut,
    RunUpsert,
)

COMPARE_TOL = {"y_after": 0.1, "uplift_abs": 0.1, "uplift_pct": 1}


def new_iteration_id() -> str:
    now = datetime.now(timezone.utc)
    return f"ITR-{now.strftime('%Y%m%d-%H%M%S')}-{secrets.token_hex(2)}"


def _scope_str(scope: Any) -> str:
    if scope is None:
        return ""
    return str(scope)


def _iteration_out(it: ReportIteration) -> IterationOut:
    return IterationOut(
        iteration_id=it.iteration_id,
        sample_key=it.sample_key or "",
        scope=it.scope or "",
        brand_count=it.brand_count or 0,
        label=it.label,
        created_at=it.created_at,
        sources=[r.source for r in (it.runs or [])],
    )


def _run_out(run: ReportRun) -> RunOut:
    return RunOut(
        id=run.id,
        iteration_id=run.iteration_id,
        source=run.source,
        kpis=run.kpis or {},
        payload=run.payload or {},
        created_at=run.created_at,
    )


def _healed_indexes(brand: dict) -> list[int]:
    before = brand.get("beforeVals") or []
    after = brand.get("afterVals") or []
    idxs: list[int] = []
    for i, o in enumerate(before):
        a = after[i] if i < len(after) else None
        if a is None:
            continue
        try:
            if float(o.get("v")) != float(a.get("v")):
                idxs.append(i)
        except (TypeError, ValueError):
            if o.get("v") != a.get("v"):
                idxs.append(i)
    return idxs


def _brand_key(b: dict) -> str:
    if b.get("id") is not None:
        return str(b["id"])
    return str(b.get("name") or "")


def _slim_vals(vals: list | None) -> list:
    out = []
    for i, o in enumerate(vals or []):
        if not isinstance(o, dict):
            continue
        p = o.get("p")
        item = {"v": o.get("v"), "i": i}
        if isinstance(p, dict):
            item["k"] = p.get("k")
        elif "k" in o:
            item["k"] = o.get("k")
        out.append(item)
    return out


def create_iteration(db: Session, body: IterationCreate) -> IterationOut:
    it = ReportIteration(
        iteration_id=new_iteration_id(),
        sample_key=body.sample_key or "",
        scope=_scope_str(body.scope),
        brand_count=int(body.brand_count or 0),
        label=body.label,
    )
    db.add(it)
    db.commit()
    db.refresh(it)
    return _iteration_out(it)


def list_iterations(db: Session, limit: int = 50) -> list[IterationOut]:
    rows = db.scalars(
        select(ReportIteration)
        .options(selectinload(ReportIteration.runs))
        .order_by(ReportIteration.created_at.desc())
        .limit(limit)
    ).all()
    return [_iteration_out(r) for r in rows]


def get_iteration(db: Session, iteration_id: str) -> IterationDetail:
    it = db.scalars(
        select(ReportIteration)
        .options(selectinload(ReportIteration.runs))
        .where(ReportIteration.iteration_id == iteration_id)
    ).first()
    if not it:
        raise HTTPException(404, f"Iteration {iteration_id} not found")
    runs = {r.source: _run_out(r) for r in it.runs}
    return IterationDetail(iteration=_iteration_out(it), runs=runs)


def upsert_run(db: Session, body: RunUpsert) -> dict[str, Any]:
    payload = body.payload or {}
    source = body.source
    if source not in ("journey", "regression"):
        raise HTTPException(400, "source must be journey or regression")

    sample_key = str(payload.get("sampleKey") or payload.get("sample_key") or "")
    scope = _scope_str(payload.get("scope"))
    kpis = payload.get("kpis") or {}
    brands = payload.get("brands") or []
    brand_count = int(kpis.get("n") or len(brands) or 0)

    iteration_id = body.iteration_id
    created_iteration = False
    if iteration_id:
        it = db.get(ReportIteration, iteration_id)
        if not it:
            raise HTTPException(404, f"Iteration {iteration_id} not found")
    else:
        it = ReportIteration(
            iteration_id=new_iteration_id(),
            sample_key=sample_key,
            scope=scope,
            brand_count=brand_count,
            label=body.label,
        )
        db.add(it)
        db.flush()
        iteration_id = it.iteration_id
        created_iteration = True

    # Keep iteration metadata fresh from payload when empty
    if sample_key and (not it.sample_key or it.sample_key == ""):
        it.sample_key = sample_key
    if scope and not it.scope:
        it.scope = scope
    if brand_count and not it.brand_count:
        it.brand_count = brand_count
    if body.label and not it.label:
        it.label = body.label

    existing = db.scalars(
        select(ReportRun).where(
            ReportRun.iteration_id == iteration_id,
            ReportRun.source == source,
        )
    ).first()

    if existing:
        existing.payload = payload
        existing.kpis = kpis
        # replace brand rows
        existing.brands.clear()
        db.flush()
        run = existing
    else:
        run = ReportRun(
            iteration_id=iteration_id,
            source=source,
            payload=payload,
            kpis=kpis,
        )
        db.add(run)
        db.flush()

    for b in brands:
        if not isinstance(b, dict):
            continue
        healed = b.get("healed")
        if not isinstance(healed, int):
            healed = len(_healed_indexes(b))
        run.brands.append(
            ReportBrandRow(
                brand_id=str(b["id"]) if b.get("id") is not None else None,
                brand_name=str(b.get("name") or "Brand"),
                therapy=b.get("therapy"),
                y_before=b.get("beforeDwell"),
                y_after=b.get("afterDwell"),
                healed_count=int(healed or 0),
                after_vals=_slim_vals(b.get("afterVals")),
            )
        )

    db.commit()
    db.refresh(run)
    return {
        "created_iteration": created_iteration,
        "iteration_id": iteration_id,
        "run": _run_out(run),
    }


def compare_iteration(
    db: Session,
    iteration_id: str,
    tol_y_after: float | None = None,
    tol_uplift_abs: float | None = None,
    tol_uplift_pct: float | None = None,
) -> CompareOut:
    detail = get_iteration(db, iteration_id)
    jrun = detail.runs.get("journey")
    rrun = detail.runs.get("regression")
    if not jrun or not rrun:
        missing = []
        if not jrun:
            missing.append("journey")
        if not rrun:
            missing.append("regression")
        raise HTTPException(400, f"Need both runs to compare; missing: {', '.join(missing)}")

    tol = {
        "y_after": float(tol_y_after) if tol_y_after is not None else COMPARE_TOL["y_after"],
        "uplift_abs": float(tol_uplift_abs) if tol_uplift_abs is not None else COMPARE_TOL["uplift_abs"],
        "uplift_pct": float(tol_uplift_pct) if tol_uplift_pct is not None else COMPARE_TOL["uplift_pct"],
    }

    j = jrun.payload
    r = rrun.payload
    sample_mismatch = bool(
        j.get("sampleKey") and r.get("sampleKey") and j.get("sampleKey") != r.get("sampleKey")
    )
    kj = j.get("kpis") or {}
    kr = r.get("kpis") or {}
    kpi = {
        "before": {"j": kj.get("before"), "r": kr.get("before")},
        "after": {"j": kj.get("after"), "r": kr.get("after")},
        "abs": {"j": kj.get("abs"), "r": kr.get("abs")},
        "up": {"j": kj.get("up"), "r": kr.get("up")},
        "pass": {"j": kj.get("pass"), "r": kr.get("pass")},
        "tolerances": tol,
    }

    by_r = {_brand_key(b): b for b in (r.get("brands") or []) if isinstance(b, dict)}
    seen: set[str] = set()
    brands: list[CompareBrandRow] = []

    for bj in j.get("brands") or []:
        if not isinstance(bj, dict):
            continue
        key = _brand_key(bj)
        seen.add(key)
        br = by_r.get(key)
        heal_j = _healed_indexes(bj)
        heal_r = _healed_indexes(br) if br else []
        y_j = bj.get("afterDwell")
        y_r = br.get("afterDwell") if br else None
        reasons: list[str] = []
        if not br:
            reasons.append("missing on Regression")
        else:
            try:
                if abs(float(y_j) - float(y_r)) > tol["y_after"]:
                    reasons.append(f"|ΔY after| > {tol['y_after']}s")
            except (TypeError, ValueError):
                reasons.append("Y after not comparable")
            if sorted(heal_j) != sorted(heal_r):
                reasons.append("healed principles differ")
        delta = None
        if y_j is not None and y_r is not None:
            try:
                delta = round(float(y_r) - float(y_j), 2)
            except (TypeError, ValueError):
                delta = None
        brands.append(
            CompareBrandRow(
                name=str(bj.get("name") or key),
                therapy=str(bj.get("therapy") or ""),
                y_journey=y_j,
                y_regression=y_r,
                delta_y=delta,
                healed_journey=heal_j,
                healed_regression=heal_r,
                status="DIFF" if reasons else "MATCH",
                reasons=reasons,
            )
        )

    for br in r.get("brands") or []:
        if not isinstance(br, dict):
            continue
        key = _brand_key(br)
        if key in seen:
            continue
        brands.append(
            CompareBrandRow(
                name=str(br.get("name") or key),
                therapy=str(br.get("therapy") or ""),
                y_journey=None,
                y_regression=br.get("afterDwell"),
                delta_y=None,
                healed_journey=[],
                healed_regression=_healed_indexes(br),
                status="DIFF",
                reasons=["missing on Journey"],
            )
        )

    match_n = sum(1 for b in brands if b.status == "MATCH")
    diff_n = len(brands) - match_n

    def _num(x, default=0.0):
        try:
            return float(x)
        except (TypeError, ValueError):
            return default

    after_ok = abs(_num(kj.get("after")) - _num(kr.get("after"))) <= tol["y_after"]
    abs_ok = abs(_num(kj.get("abs")) - _num(kr.get("abs"))) <= tol["uplift_abs"]
    up_ok = abs(_num(kj.get("up")) - _num(kr.get("up"))) <= tol["uplift_pct"]
    equivalent = (not sample_mismatch) and diff_n == 0 and after_ok and abs_ok and up_ok

    if equivalent:
        summary = "Outputs equivalent — Regression Apply matches the 10-step journey heal within tolerances."
    elif sample_mismatch:
        summary = "Sample mismatch — Journey and Regression sample_key differ."
    elif diff_n:
        summary = f"{diff_n} of {len(brands)} brands differ beyond tolerances."
    else:
        summary = "Aggregate KPIs differ beyond tolerances."

    return CompareOut(
        iteration_id=iteration_id,
        equivalent=equivalent,
        sample_mismatch=sample_mismatch,
        match_n=match_n,
        diff_n=diff_n,
        summary=summary,
        brands=brands,
        kpis=kpi,
    )
