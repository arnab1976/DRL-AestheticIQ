# AestheticIQ — Backend (FastAPI + Computer Vision)

Real measurement layer that replaces the front-end's in-browser simulation.

## Run locally
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Open http://localhost:8000/docs for the interactive API.

## Run with Docker
```bash
docker build -t aestheticiq-api backend/
docker run -p 8000:8000 aestheticiq-api
```

## Wiring the real CV engines
`app/cv_pipeline.py` ships with OpenCV heuristics so the API runs out of the box.
Replace the `_ppocr_words`, `_yolo_objects`, `_dexined_free_space` functions with
real model calls (PaddleOCR, YOLOv3/Ultralytics, DexiNed) — the mapping of each
engine to each principle is documented at the top of that file.

## Connect the front-end
The front-end runs standalone with simulated data. To use this API instead,
point its upload handler at `POST /measure` (see docs/BACKEND_INTEGRATION.md).
