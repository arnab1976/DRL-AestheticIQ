"""
AestheticIQ — the 10 aesthetic principles (priority-ordered).

Single source of truth for the backend. The front-end carries an identical
list in src/js/01-data.js; keep the two in sync (or generate one from the
other in a future iteration).
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class Principle:
    pr: str          # priority id, P1 = highest
    key: str         # short name
    target: float    # threshold value
    invert: bool     # True => lower is better (<= target), else higher is better (>= target)
    engine: str      # which CV engine measures it
    unit: str
    how: str


# Priority order: the engine audits and self-heals in this sequence.
PRINCIPLES = [
    Principle("P1",  "Word limit",        20,  True,  "PPOCR",          " words",   "Counts detected words; flags text-heavy slides."),
    Principle("P2",  "Image:text ratio",  70,  False, "PPOCR+YOLOv3",   "% img",    "Image/object area (YOLO) vs text area (PPOCR)."),
    Principle("P3",  "Object count",      6,   True,  "YOLOv3",         "",         "Distinct objects after NMS de-duplication."),
    Principle("P4",  "Object-free space", 30,  False, "DexiNed",        "%",        "Share of slide outside detected edges = whitespace."),
    Principle("P5",  "Text contrast",     4.5, False, "PPOCR+OpenCV",   ":1",       "Foreground vs background ratio on text regions."),
    Principle("P6",  "Layout (centred)",  70,  False, "DexiNed",        "%",        "Content alignment to the central 3x3 grid cells."),
    Principle("P7",  "Colour balance",    3,   True,  "OpenCV",         " colours", "Count of dominant colours in the palette."),
    Principle("P8",  "Background light",  70,  False, "OpenCV",         "%",        "Mean background-pixel intensity."),
    Principle("P9",  "Font size",         16,  False, "OpenCV",         "pt",       "Estimated body-text height in points."),
    Principle("P10", "Resolution",        300, False, "OpenCV",         " ppi",     "Pixel density read from the image."),
]


def passes(p: Principle, value: float) -> bool:
    """Does `value` satisfy principle `p`?"""
    return value <= p.target if p.invert else value >= p.target
