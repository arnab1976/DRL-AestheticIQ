# Architecture

AestheticIQ is a **vanilla-JS front-end** (no framework, no bundler) plus an
**optional FastAPI backend** for real computer-vision measurement. The default
front-end runs fully in the browser with simulated data, so the demo works with
zero setup.

## Front-end

The page is one HTML shell (`src/index.html`) that loads seven JS modules in a
fixed order via plain `<script>` tags. There is no module system — each file
adds functions/constants to the global scope, and later modules use earlier
ones. `scripts/build.js` simply concatenates them (plus the CSS) into one
self-contained `dist/AestheticIQ.html`.

```
┌─────────────────────────────────────────────────────────────┐
│ index.html  (shell: app bar, 5 views, theme swatches)        │
└───────────────┬─────────────────────────────────────────────┘
                │ loads in order
   ┌────────────┴───────────────────────────────────────────┐
   │ 01-data.js   P[] (10 principles) · SAMPLE_BRANDS[] (40) │  domain data
   │ 02-core.js   go() nav · theme · state · makeSlide()     │  core/state
   │ 03-render…   slideHTML() → SVG detailing slide          │  view: slide
   │ 04-load.js   upload · batches · queue · Excel · inspect │  view 1
   │ 05-engine.js startEngine · runStep · doHeal · report    │  view 2
   │ 06-cv.js     coverage matrix · CVMAP                     │  view 3
   │ 07-pptx.js   buildPptx() · makeZip() · downloads         │  export
   └─────────────────────────────────────────────────────────┘
```

### State
A single module-level `queue[]` (loaded slides) and `selId` (selected slide)
drive everything. Each slide object:

```js
{ id, name, mol, therapy, q,          // q = quality seed 0..1
  hue,                                 // brand accent colour
  vals: [{ p, v }, …],                 // 10 measured values (X)
  dwell }                              // predicted dwell-time (Y)
```

`q` (quality seed) is the knob: high `q` → light, clean, compliant slide; low
`q` → dark, cluttered, text-heavy. `measured()` interpolates each principle
value from `q`; `dwellOf()` computes Y from the values, priority-weighted.

### Views
Five sections toggled by `go(id)`: `home`, `load`, `engine`, `cv`, `report`.
Only one carries `.on` at a time.

## Backend (optional)

```
POST /measure (slide image)
        │
        ▼
 cv_pipeline.measure_slide()         ← PPOCR · YOLOv3 · DexiNed · OpenCV
        │  returns { P1..P10 }
        ▼
 model.audit()        → pass/fail + recommendation per principle
 model.dwell_time()   → Y before
 model.self_heal()    → rectify failing → model.dwell_time() → Y after
        │
        ▼
 JSON { values, audit, dwell_time_before/after, uplift_pct, healed_values }
```

The front-end and backend share the **same 10 principles and the same model
math** (mirrored in `src/js/01-data.js` ↔ `backend/app/principles.py` and
`05-engine.js` ↔ `backend/app/model.py`). Keep them in sync when you change
targets or weights.

## Why no framework / bundler?
The deliverable must open as a single `.html` with no server, no install, no
CDN. Vanilla JS + a concat build is the simplest thing that guarantees that,
and it's trivial to push to any editor and modify. If you later want React/Vite,
the module boundaries already map cleanly to components.
