"""
AestheticIQ — FastAPI backend.

Turns the front-end's simulation into a real service: upload a slide image,
get back measured principle values, audit, recommendations, dwell-time, and a
self-healed result. Phase C adds PostgreSQL (or SQLite) report iteration Save/Load.

Run (dev):
    cd backend
    pip install -r requirements.txt
    uvicorn app.main:app --reload --port 8000

Endpoints:
    GET  /health
    GET  /principles
    POST /measure
    POST /reports/iterations
    GET  /reports/iterations
    GET  /reports/iterations/{id}
    POST /reports/runs
    GET  /reports/compare/{id}

Phase D: optional AESTHETICIQ_API_KEY (X-API-Key) on /reports/*; compare tolerances via query params.
"""
from __future__ import annotations
import os
import tempfile

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .auth import auth_required, require_api_key
from .cv_pipeline import measure_slide
from .db import DATABASE_URL, get_db, init_db
from .model import audit, dwell_time, self_heal
from .principles import PRINCIPLES
from .report_schemas import IterationCreate, IterationDetail, IterationOut, RunUpsert
from . import report_service as reports

app = FastAPI(title="AestheticIQ API", version="1.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup():
    init_db()


@app.get("/health")
def health():
    dialect = "sqlite" if DATABASE_URL.startswith("sqlite") else "postgresql"
    return {
        "status": "ok",
        "service": "aestheticiq",
        "db": dialect,
        "reports": True,
        "auth_required": auth_required(),
        "version": "1.2.0",
    }


@app.get("/principles")
def principles():
    return [
        {"pr": p.pr, "key": p.key, "target": p.target, "invert": p.invert,
         "engine": p.engine, "unit": p.unit, "how": p.how}
        for p in PRINCIPLES
    ]


@app.post("/measure")
async def measure(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(400, "Please upload a slide image (png/jpg).")

    suffix = os.path.splitext(file.filename or "")[1] or ".png"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        path = tmp.name
    try:
        values = measure_slide(path)
    finally:
        os.unlink(path)

    before = dwell_time(values)
    healed = self_heal(values)
    after = dwell_time(healed)

    return {
        "brand": os.path.splitext(file.filename or "slide")[0],
        "values": values,
        "audit": audit(values),
        "dwell_time_before": before,
        "healed_values": healed,
        "dwell_time_after": after,
        "uplift_pct": round((after - before) / before * 100) if before else 0,
    }


# ---------------------------------------------------------------------------
# Phase C/D — report iterations (PostgreSQL / SQLite) + optional API key
# ---------------------------------------------------------------------------

@app.post("/reports/iterations", response_model=IterationOut, dependencies=[Depends(require_api_key)])
def create_iteration(body: IterationCreate, db: Session = Depends(get_db)):
    return reports.create_iteration(db, body)


@app.get("/reports/iterations", response_model=list[IterationOut], dependencies=[Depends(require_api_key)])
def list_iterations(limit: int = 50, db: Session = Depends(get_db)):
    return reports.list_iterations(db, limit=min(max(limit, 1), 200))


@app.get("/reports/iterations/{iteration_id}", response_model=IterationDetail, dependencies=[Depends(require_api_key)])
def get_iteration(iteration_id: str, db: Session = Depends(get_db)):
    return reports.get_iteration(db, iteration_id)


@app.post("/reports/runs", dependencies=[Depends(require_api_key)])
def upsert_run(body: RunUpsert, db: Session = Depends(get_db)):
    return reports.upsert_run(db, body)


@app.get("/reports/compare/{iteration_id}", dependencies=[Depends(require_api_key)])
def compare_iteration(
    iteration_id: str,
    tol_y_after: float | None = None,
    tol_uplift_abs: float | None = None,
    tol_uplift_pct: float | None = None,
    db: Session = Depends(get_db),
):
    return reports.compare_iteration(
        db,
        iteration_id,
        tol_y_after=tol_y_after,
        tol_uplift_abs=tol_uplift_abs,
        tol_uplift_pct=tol_uplift_pct,
    )
