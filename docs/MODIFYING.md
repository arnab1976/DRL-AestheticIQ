# How to modify AestheticIQ

All UI source is in `src/`. After any edit, run `npm run build` to regenerate
`dist/AestheticIQ.html` (the single-file deliverable), or `npm run dev` to
preview live.

## Add / change a brand
`src/js/01-data.js` → `SAMPLE_BRANDS`. Each entry:
```js
{ br:"Brandname", mol:"Molecule 50mg", th:"Therapy", q:0.72, hue:"#2e7d46" }
```
`q` is the design-quality seed (0 = poor/cluttered/dark, 1 = clean/light/compliant).
`hue` is the brand accent colour. The 5/10/20/30/40 batch buttons load the first
N brands in this array.

## Change a principle target or priority
`src/js/01-data.js` → `P` array (order = priority). Also update
`backend/app/principles.py` to match. Example — make the word limit 15:
```js
{ k:"Word limit", … target:15, … }
```

## Restyle / add a theme
`src/css/styles.css`:
- `:root { … }` is the default (Clinical Navy).
- `body[data-theme="emerald"] { … }` and `body[data-theme="slate"] { … }` are the others.
- Add a new theme by copying a block and adding a swatch in `src/index.html`.

## Change the slide design
`src/js/03-render-slide.js` (`slideHTML`) draws the on-screen SVG slide.
`src/js/07-pptx.js` (`slideXML`) draws the exported PowerPoint. Keep the two in
visual sync if you change the layout.

## Change audit / self-heal logic
`src/js/05-engine.js`: `runStep` (per-step UI + recommendation), `doHeal`
(the self-healing), `buildReport` (final uplift). The `_GOOD` heal targets and
dwell-time math live in `02-core.js` (`dwellOf`) and the backend `model.py`.
