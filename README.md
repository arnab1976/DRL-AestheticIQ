# AestheticIQ — Self-Healing Visual Aesthetic Framework

> Computer-vision portal that audits medical brand slides against **10 prioritised aesthetic principles**, explains each gap, **self-heals** the slide, and re-ingests it — all tied to one goal: **more doctor dwell-time**.
>
> Dr. Reddy's Laboratories · Computer-Vision POC · built by the Feuji AI Practice.

![status](https://img.shields.io/badge/build-passing-2e7d46) ![type](https://img.shields.io/badge/front--end-vanilla%20JS-e8751a) ![backend](https://img.shields.io/badge/backend-FastAPI-1d7a8c)

---

## What it does

- **40 fictional Indian medicine brands** across Fever, Diabetes, Cardio, Respiratory, Mental, Gastro, Ortho, Neuro, Derma, Antibiotic, Vitamin, Allergy — each a full detailing slide.
- **Load** 5 / 10 / 20 / 30 / 40 brand slides (or upload your own) → instant readout of all 10 variables (X) + dwell-time (Y) + an Excel-style table.
- **10-step audit engine** — one principle per step, priority-ordered (P1…P10), with input vs output, a recommendation, and a **self-heal + re-ingest** stage.
- **CV coverage matrix** — which of PPOCR / DexiNed / YOLOv3 measures which principle.
- **Report** — compliance score + before/after dwell-time uplift.
- **Export** every slide as **native editable PowerPoint (.pptx)** — single slide or the whole set.
- **3 themes** — Clinical Navy, Emerald Pharma, Midnight Slate.

## Quick start

```bash
# 1. Front-end (no dependencies)
npm run dev            # → http://localhost:4173  (modular, live-editable)
npm run build          # → dist/AestheticIQ.html  (single self-contained file)
npm test               # smoke test

# 2. Backend (optional — real CV measurement)
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000   # → http://localhost:8000/docs
```

Open `dist/AestheticIQ.html` directly in any browser, or run the dev server to
edit `src/js/*` and refresh.

## Repository layout

```
aestheticiq/
├── src/                      Front-end source (edit here)
│   ├── index.html            Page shell (links css + js modules)
│   ├── css/styles.css        All styles + the 3 themes
│   └── js/
│       ├── 01-data.js        10 principles + 40 brands  (domain data)
│       ├── 02-core.js        Nav, theme switch, state, slide model
│       ├── 03-render-slide.js Live SVG detailing-slide renderer
│       ├── 04-load.js        Upload, batches, queue, Excel table
│       ├── 05-engine.js      10-step self-healing audit engine
│       ├── 06-cv.js          CV coverage matrix + mappings
│       └── 07-pptx.js        In-browser PowerPoint (.pptx) export
├── backend/                  FastAPI + real CV pipeline (optional)
│   └── app/{principles,cv_pipeline,model,main}.py
├── scripts/                  build.js · dev-server.js · smoke-test.js
├── dist/                     Build output (generated — git-ignored)
├── docs/                     Architecture, principles, integration, modify guide
└── .github/workflows/ci.yml  Lint/build/test on push
```

## How to modify

Everything the user sees lives in `src/`. Common edits:

| Want to change…                | Edit                               |
|--------------------------------|------------------------------------|
| Brand list / molecules / colours | `src/js/01-data.js` (`SAMPLE_BRANDS`) |
| Principle targets / priority   | `src/js/01-data.js` (`P`) + `backend/app/principles.py` |
| Slide look (shapes, chart)     | `src/js/03-render-slide.js`        |
| Audit / self-heal behaviour    | `src/js/05-engine.js`              |
| Colours / themes               | `src/css/styles.css` (`:root`, `[data-theme=…]`) |
| PowerPoint export layout       | `src/js/07-pptx.js` (`slideXML`)   |

After editing, run `npm run build` to regenerate the single file.

See **[docs/](docs/)** for the full architecture, principle reference, and
backend-integration guide.

## License
Internal / UNLICENSED — Feuji AI Practice. All brand names are fictional; all
data is simulated for demonstration.
