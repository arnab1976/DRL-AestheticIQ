"""
AestheticIQ — FastAPI backend.

Turns the front-end's simulation into a real service: upload a slide image,
get back measured principle values, audit, recommendations, dwell-time, and a
self-healed result.

Run (dev):
    cd backend
    pip install -r requirements.txt
    uvicorn app.main:app --reload --port 8000

Endpoints:
    GET  /health
    GET  /principles                 -> the 10 principles
    POST /measure   (multipart file) -> values + audit + dwell-time + healed
"""
from __future__ import annotations
import os
import tempfile

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .principles import PRINCIPLES
from .cv_pipeline import measure_slide
from .model import audit, dwell_time, self_heal

app = FastAPI(title="AestheticIQ API", version="1.0.0")

# allow the static front-end (any origin in dev) to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "service": "aestheticiq"}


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
