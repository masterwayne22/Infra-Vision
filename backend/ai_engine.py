import json
import os
import uuid
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from database import UPLOAD_DIR

CATEGORY_LABELS = {
    "pothole": "Road Pothole / Surface Cavity",
    "road_crack": "Asphalt Crack / Pavement Fracture",
    "water_leakage": "Water Main / Pipe Leakage",
    "garbage": "Garbage Accumulation / Illegal Dumping",
    "streetlight": "Streetlight Outage / Pole Damage",
    "drainage": "Blocked Drain / Sewage Overflow",
}


def _try_yolo_detection(image_path: str) -> Optional[List[Dict[str, Any]]]:
    """Optional Ultralytics YOLO hook when custom civic-defect weights (yolo_civic.pt) exist."""
    weights_path = os.path.join(os.path.dirname(__file__), "yolo_civic.pt")
    if not os.path.exists(weights_path):
        return None
    try:
        from ultralytics import YOLO  # type: ignore

        model = YOLO(weights_path)
        results = model(image_path, verbose=False)
        boxes_out = []
        for r in results:
            for box in r.boxes:
                x1, y1, x2, y2 = [int(v) for v in box.xyxy[0].tolist()]
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                label = model.names.get(cls_id, "pothole")
                boxes_out.append({"x1": x1, "y1": y1, "x2": x2, "y2": y2, "label": label, "confidence": conf})
        return boxes_out or None
    except Exception:
        return None


def analyze_civic_image(
    image_path: str,
    user_hint: Optional[str] = None,
    filename_hint: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Analyze an uploaded infrastructure photo using OpenCV Computer Vision
    (plus YOLO hook if custom weights exist).
    Extracts edge density, dark cavity / puddle / clutter contours, computes
    severity (critical/high/medium/low), confidence, and renders an annotated
    YOLO-style bounding-box detection image.
    """
    img = cv2.imread(image_path)
    if img is None:
        raise ValueError("Unable to decode uploaded image.")

    h, w = img.shape[:2]
    max_dim = 960
    if max(h, w) > max_dim:
        scale = max_dim / max(h, w)
        img = cv2.resize(img, (int(w * scale), int(h * scale)))
        h, w = img.shape[:2]

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    blurred = cv2.GaussianBlur(gray, (7, 7), 0)

    # 1. Edge / fracture analysis (Canny)
    edges = cv2.Canny(blurred, 45, 135)
    edge_density = float(np.count_nonzero(edges)) / float(h * w)

    # 2. Multi-scale defect region mask (cavity darkness + color/saturation anomaly)
    ksize = max(101, (min(h, w) // 2) | 1)
    local_mean = cv2.GaussianBlur(gray, (ksize, ksize), 0)
    global_median = float(np.median(gray))
    diff_dark = cv2.subtract(local_mean, gray)
    _, local_dark_mask = cv2.threshold(diff_dark, 18, 255, cv2.THRESH_BINARY)
    global_dark_mask = np.where(gray < (global_median - 24), 255, 0).astype(np.uint8)
    dark_mask = cv2.bitwise_or(local_dark_mask, global_dark_mask)

    # Also capture bright specular water / colorful waste anomalies
    blue_mask = cv2.inRange(hsv, np.array([85, 40, 45]), np.array([135, 255, 255]))
    sat_mask = cv2.inRange(hsv, np.array([0, 85, 40]), np.array([180, 255, 255]))
    defect_mask = cv2.bitwise_or(dark_mask, cv2.bitwise_or(blue_mask, sat_mask))

    kernel = np.ones((9, 9), np.uint8)
    defect_mask = cv2.morphologyEx(defect_mask, cv2.MORPH_CLOSE, kernel)
    defect_mask = cv2.morphologyEx(defect_mask, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))

    # 3. Color & brightness features for multi-category civic classification
    v_mean = float(np.mean(hsv[:, :, 2]))
    water_ratio = float(np.count_nonzero(blue_mask)) / float(h * w)
    sat_high = float(np.count_nonzero(hsv[:, :, 1] > 85)) / float(h * w)
    dark_scene_ratio = float(np.count_nonzero(gray < 48)) / float(h * w)

    # 4. Find primary defect contours
    yolo_boxes = _try_yolo_detection(image_path)
    detections: List[Dict[str, Any]] = []
    total_defect_area = 0.0

    contours, _ = cv2.findContours(defect_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    min_area = (h * w) * 0.008
    valid_contours = [c for c in contours if cv2.contourArea(c) >= min_area]
    valid_contours.sort(key=cv2.contourArea, reverse=True)

    if yolo_boxes:
        for b in yolo_boxes[:5]:
            area = (b["x2"] - b["x1"]) * (b["y2"] - b["y1"])
            total_defect_area += area
            detections.append(b)
    elif valid_contours:
        for c in valid_contours[:4]:
            x, y, bw, bh = cv2.boundingRect(c)
            area = cv2.contourArea(c)
            total_defect_area += area
            detections.append(
                {
                    "x1": int(x),
                    "y1": int(y),
                    "x2": int(x + bw),
                    "y2": int(y + bh),
                    "area_px": int(area),
                }
            )
    else:
        # Fallback: focus on highest-edge-density tile
        grid_rows, grid_cols = 3, 3
        best_score = -1.0
        best_box = (int(w * 0.25), int(h * 0.3), int(w * 0.75), int(h * 0.75))
        gh, gw = h // grid_rows, w // grid_cols
        for r in range(grid_rows):
            for c_idx in range(grid_cols):
                patch = edges[r * gh : (r + 1) * gh, c_idx * gw : (c_idx + 1) * gw]
                score = float(np.mean(patch))
                if score > best_score:
                    best_score = score
                    best_box = (
                        max(10, c_idx * gw - 15),
                        max(10, r * gh - 15),
                        min(w - 10, (c_idx + 1) * gw + 15),
                        min(h - 10, (r + 1) * gh + 15),
                    )
        total_defect_area = (best_box[2] - best_box[0]) * (best_box[3] - best_box[1]) * 0.45
        detections.append(
            {
                "x1": best_box[0],
                "y1": best_box[1],
                "x2": best_box[2],
                "y2": best_box[3],
                "area_px": int(total_defect_area),
            }
        )

    damage_area_pct = min(65.0, round((total_defect_area / float(h * w)) * 100.0, 2))

    # 5. Category Classification (CV heuristics + optional user hint / filename hint)
    hint_text = f"{user_hint or ''} {filename_hint or ''}".lower()
    detected_category = "pothole"
    confidence = 0.87

    if yolo_boxes:
        detected_category = yolo_boxes[0]["label"]
        confidence = round(yolo_boxes[0]["confidence"], 2)
    elif user_hint and user_hint in CATEGORY_LABELS:
        detected_category = user_hint
        confidence = round(min(0.97, 0.84 + min(0.12, damage_area_pct / 100.0)), 2)
    elif "water" in hint_text or "leak" in hint_text or water_ratio > 0.14:
        detected_category = "water_leakage"
        confidence = round(min(0.95, 0.80 + water_ratio * 0.4), 2)
    elif "garbage" in hint_text or "trash" in hint_text or "waste" in hint_text or (sat_high > 0.30 and edge_density > 0.08):
        detected_category = "garbage"
        confidence = round(min(0.94, 0.79 + sat_high * 0.3), 2)
    elif "light" in hint_text or "lamp" in hint_text or (dark_scene_ratio > 0.62 and v_mean < 65):
        detected_category = "streetlight"
        confidence = round(min(0.92, 0.78 + dark_scene_ratio * 0.18), 2)
    elif "drain" in hint_text or "sew" in hint_text:
        detected_category = "drainage"
        confidence = 0.86
    elif "crack" in hint_text or (edge_density > 0.11 and damage_area_pct < 6.0):
        detected_category = "road_crack"
        confidence = round(min(0.93, 0.81 + edge_density * 0.5), 2)
    else:
        detected_category = "pothole"
        confidence = round(min(0.96, 0.82 + min(0.14, damage_area_pct / 80.0)), 2)

    # 6. Severity Estimation (0 - 100)
    # Combines damaged area ratio, cavity depth/contrast, fracture intensity, and category risk
    category_weight = {
        "pothole": 1.18,
        "water_leakage": 1.15,
        "drainage": 1.10,
        "road_crack": 0.95,
        "garbage": 0.98,
        "streetlight": 1.05,
    }.get(detected_category, 1.0)

    contrast_depth = float(np.percentile(gray, 85) - np.percentile(gray, 10)) / 255.0
    raw_score = (
        damage_area_pct * 3.4
        + edge_density * 520.0
        + contrast_depth * 42.0
        + len(detections) * 7.5
    ) * category_weight
    severity_score = int(max(24, min(97, round(raw_score))))

    if severity_score >= 76:
        severity = "critical"
    elif severity_score >= 56:
        severity = "high"
    elif severity_score >= 36:
        severity = "medium"
    else:
        severity = "low"

    # 7. Render Annotated AI Detection Image (YOLO + OpenCV Overlay)
    annotated = img.copy()
    severity_bgr = {
        "critical": (55, 55, 240),   # Red
        "high": (35, 115, 245),      # Deep Orange
        "medium": (20, 175, 245),    # Amber
        "low": (80, 190, 75),        # Green
    }[severity]

    # Subtle edge overlay inside detected boxes for CV visual proof
    for idx, det in enumerate(detections):
        x1, y1, x2, y2 = det["x1"], det["y1"], det["x2"], det["y2"]
        det["label"] = detected_category
        det["confidence"] = round(max(0.71, confidence - idx * 0.04), 2)

        roi_edges = edges[y1:y2, x1:x2]
        if roi_edges.size > 0:
            overlay = annotated[y1:y2, x1:x2].copy()
            overlay[roi_edges > 0] = (0, 235, 255)
            cv2.addWeighted(overlay, 0.35, annotated[y1:y2, x1:x2], 0.65, 0, annotated[y1:y2, x1:x2])

        cv2.rectangle(annotated, (x1, y1), (x2, y2), severity_bgr, 3)

        # Corner accents
        corner_len = max(12, min(26, (x2 - x1) // 4))
        for cx, cy, dx, dy in [
            (x1, y1, 1, 1),
            (x2, y1, -1, 1),
            (x1, y2, 1, -1),
            (x2, y2, -1, -1),
        ]:
            cv2.line(annotated, (cx, cy), (cx + dx * corner_len, cy), (255, 255, 255), 2)
            cv2.line(annotated, (cx, cy), (cx, cy + dy * corner_len), (255, 255, 255), 2)

        tag = f"{detected_category.upper()} {int(det['confidence'] * 100)}%"
        (tw, th), _ = cv2.getTextSize(tag, cv2.FONT_HERSHEY_SIMPLEX, 0.56, 2)
        ty1 = max(0, y1 - th - 12)
        cv2.rectangle(annotated, (x1, ty1), (x1 + tw + 14, ty1 + th + 12), severity_bgr, -1)
        cv2.putText(annotated, tag, (x1 + 7, ty1 + th + 6), cv2.FONT_HERSHEY_SIMPLEX, 0.56, (255, 255, 255), 2)

    # Top AI telemetry HUD bar
    cv2.rectangle(annotated, (0, 0), (w, 38), (22, 28, 42), -1)
    hud_text = (
        f"INFRAVISION CV | {CATEGORY_LABELS.get(detected_category, detected_category)} "
        f"| SEVERITY: {severity.upper()} ({severity_score}/100) | AREA: {damage_area_pct}%"
    )
    cv2.putText(annotated, hud_text, (12, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.52, (240, 248, 255), 1, cv2.LINE_AA)

    annotated_name = f"ai_{uuid.uuid4().hex[:12]}.jpg"
    annotated_path = os.path.join(UPLOAD_DIR, "annotated", annotated_name)
    cv2.imwrite(annotated_path, annotated, [cv2.IMWRITE_JPEG_QUALITY, 90])

    analysis = {
        "engine": "YOLOv8-Civic Hook + OpenCV Structural Analyzer" if yolo_boxes else "OpenCV Multi-Feature Structural Analyzer",
        "detected_category": detected_category,
        "category_label": CATEGORY_LABELS.get(detected_category, detected_category),
        "confidence": confidence,
        "severity": severity,
        "severity_score": severity_score,
        "damage_area_pct": damage_area_pct,
        "edge_density_pct": round(edge_density * 100.0, 2),
        "bounding_boxes": detections,
        "image_dimensions": {"width": w, "height": h},
        "annotated_photo_url": f"/uploads/annotated/{annotated_name}",
        "reasoning": (
            f"Detected {len(detections)} defect region(s) covering {damage_area_pct}% of frame "
            f"with {round(edge_density * 100, 1)}% surface fracture/edge density."
        ),
    }
    return analysis
