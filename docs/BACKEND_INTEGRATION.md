# Connecting the front-end to the real backend

By default the front-end measures slides with an **in-browser simulation**
(from each slide's quality seed). To measure **real uploaded images** with the
CV backend instead, follow these steps.

## 1. Run the backend
```bash
cd backend && pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## 2. Point the front-end at it
In `src/js/04-load.js`, the upload handler currently creates a simulated slide.
Replace the measurement for **uploaded images** with a call to `/measure`:

```js
async function measureViaApi(file) {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('http://localhost:8000/measure', { method: 'POST', body: fd });
  if (!res.ok) throw new Error('measure failed');
  return res.json();   // { values:{P1..P10}, dwell_time_before, healed_values, ... }
}
```

Map the returned `values` onto the slide's `vals[]` (same P-order as `P[]` in
`01-data.js`) and set `dwell` from `dwell_time_before`. The 10-step engine and
report then work unchanged on real data.

## 3. Wire the real CV models
`backend/app/cv_pipeline.py` ships OpenCV heuristics so the API runs immediately.
Swap each stub for the real engine:

| Function | Replace with |
|----------|--------------|
| `_ppocr_words` | PaddleOCR / PP-OCR word detection |
| `_yolo_objects` | YOLOv3 (Darknet) or Ultralytics, with NMS |
| `_dexined_free_space` | DexiNed edge map → whitespace ratio |

Keep each function's return contract (an int/float) and the rest of the
pipeline is unchanged.

## 4. Deploy
```bash
docker build -t aestheticiq-api backend/
docker run -p 8000:8000 aestheticiq-api
```
Then host the front-end's `dist/` on any static host (or the same container)
and set the API base URL accordingly.
