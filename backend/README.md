# AestheticIQ — Backend (FastAPI + Computer Vision + Report DB)

Real measurement layer that replaces the front-end's in-browser simulation.
**Phase C** adds PostgreSQL (or SQLite) persistence for Journey / Regression report iterations.

## Run locally (SQLite POC — no Postgres required)
```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Open http://localhost:8000/docs. Tables are created on startup into `aestheticiq_reports.db`.

## Run with PostgreSQL (Docker Compose)
From the repo root:
```bash
docker compose up -d
```
API: http://localhost:8000 · DB: `postgresql://aestheticiq:aestheticiq@localhost:5432/aestheticiq`

Or API only against a local Postgres:
```bash
export DATABASE_URL=postgresql+psycopg://aestheticiq:aestheticiq@localhost:5432/aestheticiq
uvicorn app.main:app --reload --port 8000
```

## Report persistence API (Phase C)
| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/reports/iterations` | Create iteration ID |
| `GET` | `/reports/iterations` | List recent iterations |
| `GET` | `/reports/iterations/{id}` | Load both runs if present |
| `POST` | `/reports/runs` | Upsert canonical report by `(iteration_id, source)` |
| `GET` | `/reports/compare/{id}` | Server-side MATCH/DIFF summary |

Tables: `report_iterations`, `report_runs` (JSONB/JSON payload + kpis), `report_brand_rows`.

## Front-end Save / Load
The Report page calls this API at `http://localhost:8000`. If the API is down, it falls back to **localStorage** offline drafts. Override the base URL with `localStorage.aestheticiq_api` or `window.AESTHETICIQ_API`.

## Phase D — Harden
- **Tolerances:** client Compare tab edits `|ΔY|`, uplift abs/% (persisted in browser). Server compare accepts `?tol_y_after=&tol_uplift_abs=&tol_uplift_pct=`.
- **Iteration linking:** front-end **Link reports** assigns one `iteration_id` to Journey + Regression when `sample_key` matches.
- **Compare PDF:** Report → Compare → **Compare PDF**.
- **Auth (optional):** set `AESTHETICIQ_API_KEY`; clients send `X-API-Key`. Unset = open POC. Store key in the Report bar (**Key** button) / `localStorage.aestheticiq_api_key`.

## Wiring the real CV engines
`app/cv_pipeline.py` ships with OpenCV heuristics so the API runs out of the box.
Replace the `_ppocr_words`, `_yolo_objects`, `_dexined_free_space` functions with
real model calls (PaddleOCR, YOLOv3/Ultralytics, DexiNed) — the mapping of each
engine to each principle is documented at the top of that file.
