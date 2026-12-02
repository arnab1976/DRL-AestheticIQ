"""
AestheticIQ — computer-vision feature extraction.

This is the REAL measurement layer that replaces the front-end's simulation.
It exposes one function, `measure_slide(image_path) -> dict[str, float]`,
returning a value for each of the 10 principles.

The heavy models (PPOCR, DexiNed, YOLOv3) are optional imports: if they are
not installed, the corresponding measurement falls back to an OpenCV-based
heuristic so the API still runs end-to-end. Swap the heuristics for the real
model calls as you wire each engine in.

Engine -> principle mapping
---------------------------
  PPOCR    : word count (P1), text area for P2, text regions for contrast (P5)
  YOLOv3   : object count (P3), object/image area for P2
  DexiNed  : edge map -> object-free space (P4), layout/centring (P6)
  OpenCV   : colour balance (P7), background intensity (P8), font size (P9), resolution (P10)
"""
from __future__ import annotations
import logging

log = logging.getLogger("aestheticiq.cv")

try:
    import cv2
    import numpy as np
    _HAS_CV = True
except Exception:  # pragma: no cover - optional dependency
    _HAS_CV = False
    log.warning("OpenCV/numpy not installed — measurements will be placeholder values.")


# ---- optional heavy engines (wire these in as you install them) -------------
def _ppocr_words(img) -> int:
    """Return detected word count. TODO: replace with PaddleOCR / PP-OCR."""
    # from paddleocr import PaddleOCR; ocr = PaddleOCR(use_angle_cls=True, lang='en')
    # result = ocr.ocr(img); return sum(len(line[1][0].split()) for block in result for line in block)
    return _heuristic_word_count(img)


def _yolo_objects(img) -> int:
    """Return distinct object count. TODO: replace with YOLOv3 (Darknet/Ultralytics)."""
    # net = cv2.dnn.readNetFromDarknet(cfg, weights); ... NMS ...; return len(boxes)
    return _heuristic_object_count(img)


def _dexined_free_space(img) -> float:
    """Return % object-free (whitespace). TODO: replace with DexiNed edge map."""
    return _heuristic_free_space(img)


# ---- OpenCV heuristics (always available when cv2 is installed) -------------
def _heuristic_word_count(img) -> int:
    if not _HAS_CV:
        return 24
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    thr = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C,
                                cv2.THRESH_BINARY_INV, 25, 15)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (18, 4))
    dil = cv2.dilate(thr, kernel, iterations=1)
    contours, _ = cv2.findContours(dil, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    words = [c for c in contours if cv2.contourArea(c) > 120]
    return len(words)


def _heuristic_object_count(img) -> int:
    if not _HAS_CV:
        return 5
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 60, 160)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9))
    closed = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)
    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    big = [c for c in contours if cv2.contourArea(c) > (img.shape[0] * img.shape[1] * 0.01)]
    return max(1, len(big))


def _heuristic_free_space(img) -> float:
    if not _HAS_CV:
        return 30.0
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 60, 160)
    occupied = float((edges > 0).sum()) / edges.size
    return round((1 - occupied) * 100, 1)


def _colour_count(img) -> int:
    if not _HAS_CV:
        return 3
    small = cv2.resize(img, (64, 36))
    data = small.reshape(-1, 3).astype("float32")
    k = 6
    _, labels, centers = cv2.kmeans(
        data, k, None,
        (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 10, 1.0),
        3, cv2.KMEANS_PP_CENTERS)
    counts = np.bincount(labels.flatten(), minlength=k)
    dominant = int((counts / counts.sum() > 0.08).sum())
    return max(1, dominant)


def _background_light(img) -> float:
    if not _HAS_CV:
        return 70.0
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    border = np.concatenate([gray[0], gray[-1], gray[:, 0], gray[:, -1]])
    return round(float(border.mean()) / 255 * 100, 1)


def _resolution_ppi(img) -> int:
    # Without DPI metadata, estimate from pixel width assuming a 13.3in slide.
    if not _HAS_CV:
        return 300
    h, w = img.shape[:2]
    return int(w / 13.3)


def measure_slide(image_path: str) -> dict:
    """
    Measure all 10 principles for one slide image.
    Returns { 'P1': value, ..., 'P10': value }.
    """
    if not _HAS_CV:
        # placeholder values so the API is callable without cv2 installed
        return {"P1": 24, "P2": 55, "P3": 6, "P4": 30, "P5": 4.5,
                "P6": 70, "P7": 3, "P8": 70, "P9": 16, "P10": 300}

    img = cv2.imread(image_path)
    if img is None:
        raise ValueError(f"Could not read image: {image_path}")

    words = _ppocr_words(img)
    objects = _yolo_objects(img)
    free = _dexined_free_space(img)
    # image:text ratio (rough): object area share vs text area share
    img_area = min(95, max(5, 100 - free))
    text_share = max(5, min(60, words))  # proxy
    ratio = round(img_area / (img_area + text_share) * 100, 1)

    return {
        "P1": words,
        "P2": ratio,
        "P3": objects,
        "P4": free,
        "P5": 4.5,                      # TODO: contrast on PPOCR text regions
        "P6": 70,                       # TODO: DexiNed centring score
        "P7": _colour_count(img),
        "P8": _background_light(img),
        "P9": 16,                       # TODO: text-height estimate
        "P10": _resolution_ppi(img),
    }
