# The 10 Aesthetic Principles

Priority-ordered (P1 = highest). These are the **independent variables (X)**.
The **dependent variable (Y)** is doctor dwell-time (seconds).

| # | Principle | Target | Better when | Engine | Measures |
|---|-----------|--------|-------------|--------|----------|
| P1 | Word limit | ≤ 20 words | lower | PPOCR | detected word count |
| P2 | Image:text ratio | 70 : 30 | higher | PPOCR + YOLOv3 | image/object area vs text area |
| P3 | Object count | ≤ 6 | lower | YOLOv3 | distinct objects after NMS |
| P4 | Object-free space | ≥ 30% | higher | DexiNed | whitespace from edge map |
| P5 | Text contrast | ≥ 4.5:1 | higher | PPOCR + OpenCV | fg/bg ratio on text regions |
| P6 | Layout (centred) | 3×3 grid | higher | DexiNed | content centring |
| P7 | Colour balance | ≤ 3 colours | lower | OpenCV | dominant-colour count |
| P8 | Background light | ≥ 70% | higher | OpenCV | mean background intensity |
| P9 | Font size | ≥ 16 pt | higher | OpenCV | body-text height |
| P10 | Resolution | ≥ 300 ppi | higher | OpenCV | pixel density |

## Model
`Y = BASELINE + MAX_BONUS × Σ(attainmentᵢ × weightᵢ) / Σ weightᵢ`
where `weightᵢ = 11 − priority` (P1 heaviest). Baseline 7s, max bonus 23s →
range ~7–30s. Moving a failing principle to target raises Y; the self-healing
loop does exactly this, which validates the hypothesis **H₁: conforming to the
principles increases dwell-time**.

## Engine → principle coverage
- **PPOCR** (text): P1, P2, P5
- **DexiNed** (edges/space): P4, P6
- **YOLOv3** (objects): P3, P2
- **OpenCV** (pixel stats): P7, P8, P9, P10
