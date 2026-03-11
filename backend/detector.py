"""
Road Damage Detection Engine
Uses OpenCV for real computer vision analysis:
- Contour detection for finding damaged regions
- Color analysis for classification
- Edge detection for crack identification
- Bounding box generation around damage areas
"""

import cv2
import numpy as np
from PIL import Image
import io
import base64
from dataclasses import dataclass


@dataclass
class Detection:
    label: str           # pothole, crack, water_clogging, road_damage
    confidence: float    # 0.0 - 1.0
    severity: str        # Low, Medium, High
    bbox: tuple          # (x, y, w, h) in pixels
    description: str


@dataclass
class DetectionResult:
    detections: list       # List of Detection objects
    annotated_image: str   # Base64 encoded annotated image
    summary: str           # Overall summary
    primary_type: str      # Main detected issue
    overall_confidence: float
    overall_severity: str


def detect_road_damage(image_bytes: bytes) -> DetectionResult:
    """Main detection pipeline - analyzes road image for damage."""

    # Decode image
    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        return DetectionResult(
            detections=[], annotated_image="", summary="Failed to decode image",
            primary_type="unknown", overall_confidence=0, overall_severity="Low"
        )

    h, w = img.shape[:2]
    annotated = img.copy()
    detections = []

    # ── 1. Pothole Detection (dark region analysis) ────────────────
    pothole_dets = _detect_potholes(img, w, h)
    detections.extend(pothole_dets)

    # ── 2. Crack Detection (edge/line analysis) ───────────────────
    crack_dets = _detect_cracks(img, w, h)
    detections.extend(crack_dets)

    # ── 3. Water/Flooding Detection (blue/reflective analysis) ────
    water_dets = _detect_water(img, w, h)
    detections.extend(water_dets)

    # ── 4. General Road Damage (texture analysis) ─────────────────
    if not detections:
        damage_dets = _detect_general_damage(img, w, h)
        detections.extend(damage_dets)

    # Sort by confidence (highest first)
    detections.sort(key=lambda d: d.confidence, reverse=True)

    # Limit to top 5 detections
    detections = detections[:5]

    # Draw bounding boxes on annotated image
    annotated = _draw_detections(annotated, detections)

    # Encode annotated image to base64
    _, buffer = cv2.imencode('.jpg', annotated, [cv2.IMWRITE_JPEG_QUALITY, 85])
    annotated_b64 = base64.b64encode(buffer).decode('utf-8')

    # Determine overall results
    if detections:
        primary = detections[0]
        primary_type = primary.label
        overall_confidence = primary.confidence
        overall_severity = primary.severity
        summary = f"Detected {len(detections)} issue(s). Primary: {primary.label} ({primary.confidence:.0%} confidence, {primary.severity} severity)"
    else:
        primary_type = "no_damage"
        overall_confidence = 0.85
        overall_severity = "Low"
        summary = "No significant road damage detected in this image."

    return DetectionResult(
        detections=detections,
        annotated_image=annotated_b64,
        summary=summary,
        primary_type=primary_type,
        overall_confidence=overall_confidence,
        overall_severity=overall_severity,
    )


# ══════════════════════════════════════════════════════════════════
# Detection Functions
# ══════════════════════════════════════════════════════════════════

def _detect_potholes(img, w, h):
    """Detect potholes using dark region + contour analysis."""
    detections = []

    # Convert to grayscale and apply adaptive threshold
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (11, 11), 0)

    # Focus on road area (bottom 70% of image typically)
    road_region_start = int(h * 0.3)
    road_gray = blurred[road_region_start:, :]

    # Adaptive threshold to find dark regions
    thresh = cv2.adaptiveThreshold(
        road_gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV, 21, 10
    )

    # Morphological operations to clean up
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    thresh = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel)
    thresh = cv2.morphologyEx(thresh, cv2.MORPH_OPEN, kernel)

    # Find contours
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    min_area = (w * h) * 0.005  # Minimum 0.5% of image
    max_area = (w * h) * 0.4    # Maximum 40% of image

    for cnt in contours:
        area = cv2.contourArea(cnt)
        if min_area < area < max_area:
            x, y, bw, bh = cv2.boundingRect(cnt)
            y += road_region_start  # Offset to full image coords

            # Calculate confidence based on darkness and area
            roi = gray[max(0, y):min(h, y + bh), max(0, x):min(w, x + bw)]
            if roi.size == 0:
                continue

            mean_val = np.mean(roi)
            darkness_score = max(0, (100 - mean_val) / 100)

            # Aspect ratio check (potholes are roughly circular)
            aspect = bw / max(bh, 1)
            shape_score = 1.0 - abs(aspect - 1.0) * 0.3

            confidence = min(0.95, darkness_score * 0.5 + shape_score * 0.3 + (area / max_area) * 0.2)
            confidence = max(0.55, confidence)

            # Severity based on area
            area_ratio = area / (w * h)
            if area_ratio > 0.08:
                severity = "High"
            elif area_ratio > 0.03:
                severity = "Medium"
            else:
                severity = "Low"

            if confidence > 0.5:
                detections.append(Detection(
                    label="pothole",
                    confidence=round(confidence, 2),
                    severity=severity,
                    bbox=(x, y, bw, bh),
                    description=f"Dark region detected ({mean_val:.0f} avg brightness, {area_ratio:.1%} of image)"
                ))

    return detections[:3]  # Top 3


def _detect_cracks(img, w, h):
    """Detect road cracks using edge detection."""
    detections = []

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)

    # Canny edge detection
    edges = cv2.Canny(blurred, 50, 150)

    # Focus on road area
    road_start = int(h * 0.3)
    road_edges = edges[road_start:, :]

    # Dilate to connect nearby edges
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
    dilated = cv2.dilate(road_edges, kernel, iterations=2)

    # Find contours of edge clusters
    contours, _ = cv2.findContours(dilated, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    min_area = (w * h) * 0.003
    max_area = (w * h) * 0.3

    for cnt in contours:
        area = cv2.contourArea(cnt)
        if min_area < area < max_area:
            x, y, bw, bh = cv2.boundingRect(cnt)
            y += road_start

            # Cracks tend to be elongated
            aspect = max(bw, bh) / max(min(bw, bh), 1)
            if aspect < 1.5:
                continue  # Too circular, likely not a crack

            # Calculate edge density in region
            roi_edges = edges[max(0, y):min(h, y + bh), max(0, x):min(w, x + bw)]
            if roi_edges.size == 0:
                continue
            edge_density = np.sum(roi_edges > 0) / roi_edges.size

            if edge_density < 0.05:
                continue

            confidence = min(0.90, edge_density * 2.0 + 0.4)
            confidence = max(0.55, confidence)

            area_ratio = area / (w * h)
            if area_ratio > 0.06:
                severity = "High"
            elif area_ratio > 0.02:
                severity = "Medium"
            else:
                severity = "Low"

            detections.append(Detection(
                label="crack",
                confidence=round(confidence, 2),
                severity=severity,
                bbox=(x, y, bw, bh),
                description=f"Edge pattern detected ({edge_density:.1%} edge density, elongation ratio {aspect:.1f})"
            ))

    return detections[:2]


def _detect_water(img, w, h):
    """Detect water clogging/flooding using color analysis."""
    detections = []

    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)

    # Water has blue-ish hue with moderate saturation and reflective surfaces
    lower_blue = np.array([90, 30, 50])
    upper_blue = np.array([130, 255, 200])
    blue_mask = cv2.inRange(hsv, lower_blue, upper_blue)

    # Also detect brownish water
    lower_brown = np.array([10, 50, 50])
    upper_brown = np.array([30, 200, 180])
    brown_mask = cv2.inRange(hsv, lower_brown, upper_brown)

    # Combine masks
    water_mask = cv2.bitwise_or(blue_mask, brown_mask)

    # Clean up
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    water_mask = cv2.morphologyEx(water_mask, cv2.MORPH_CLOSE, kernel)
    water_mask = cv2.morphologyEx(water_mask, cv2.MORPH_OPEN, kernel)

    # Focus on road area
    road_start = int(h * 0.3)
    water_mask[:road_start, :] = 0

    contours, _ = cv2.findContours(water_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    min_area = (w * h) * 0.02  # Water regions tend to be larger

    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area > min_area:
            x, y, bw, bh = cv2.boundingRect(cnt)
            area_ratio = area / (w * h)

            confidence = min(0.88, 0.55 + area_ratio * 3)
            confidence = max(0.55, confidence)

            if area_ratio > 0.15:
                severity = "High"
            elif area_ratio > 0.05:
                severity = "Medium"
            else:
                severity = "Low"

            detections.append(Detection(
                label="water_clogging",
                confidence=round(confidence, 2),
                severity=severity,
                bbox=(x, y, bw, bh),
                description=f"Water/flooding detected ({area_ratio:.1%} of road area)"
            ))

    return detections[:2]


def _detect_general_damage(img, w, h):
    """Fallback: detect general road damage using texture analysis."""
    detections = []

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # Laplacian for texture variance
    laplacian = cv2.Laplacian(gray, cv2.CV_64F)
    lap_var = laplacian.var()

    # High variance = rough/damaged texture
    if lap_var > 500:
        # Find the roughest region
        road_start = int(h * 0.3)
        block_h = (h - road_start) // 3
        block_w = w // 3

        max_var = 0
        max_pos = (0, road_start)

        for by in range(3):
            for bx in range(3):
                y1 = road_start + by * block_h
                x1 = bx * block_w
                block = laplacian[y1:y1 + block_h, x1:x1 + block_w]
                var = block.var() if block.size > 0 else 0
                if var > max_var:
                    max_var = var
                    max_pos = (x1, y1)

        confidence = min(0.82, 0.5 + (lap_var / 5000))
        confidence = max(0.55, confidence)

        detections.append(Detection(
            label="road_damage",
            confidence=round(confidence, 2),
            severity="Medium" if lap_var > 1000 else "Low",
            bbox=(max_pos[0], max_pos[1], block_w, block_h),
            description=f"Surface damage detected (texture variance: {lap_var:.0f})"
        ))

    return detections


# ══════════════════════════════════════════════════════════════════
# Drawing & Visualization
# ══════════════════════════════════════════════════════════════════

COLORS = {
    "pothole": (0, 0, 255),        # Red
    "crack": (0, 165, 255),        # Orange
    "water_clogging": (255, 100, 0),  # Blue
    "road_damage": (0, 255, 255),  # Yellow
}

LABEL_MAP = {
    "pothole": "POTHOLE",
    "crack": "ROAD CRACK",
    "water_clogging": "WATER CLOGGING",
    "road_damage": "ROAD DAMAGE",
}


def _draw_detections(img, detections):
    """Draw bounding boxes and labels on the image."""
    annotated = img.copy()
    h, w = annotated.shape[:2]

    for det in detections:
        x, y, bw, bh = det.bbox
        color = COLORS.get(det.label, (0, 255, 0))
        label_text = LABEL_MAP.get(det.label, det.label.upper())

        # Draw rounded-corner rectangle (approximation)
        cv2.rectangle(annotated, (x, y), (x + bw, y + bh), color, 3)

        # Semi-transparent fill
        overlay = annotated.copy()
        cv2.rectangle(overlay, (x, y), (x + bw, y + bh), color, -1)
        cv2.addWeighted(overlay, 0.15, annotated, 0.85, 0, annotated)

        # Label background
        label = f"{label_text} {det.confidence:.0%}"
        font = cv2.FONT_HERSHEY_SIMPLEX
        font_scale = max(0.5, min(w, h) / 800)
        thickness = max(1, int(font_scale * 2))
        (tw, th), baseline = cv2.getTextSize(label, font, font_scale, thickness)

        # Draw label bg
        label_y = max(y - 8, th + 10)
        cv2.rectangle(annotated, (x, label_y - th - 8), (x + tw + 10, label_y + 4), color, -1)
        cv2.putText(annotated, label, (x + 5, label_y - 2), font, font_scale, (255, 255, 255), thickness)

        # Severity badge
        sev_label = f"{det.severity}"
        sev_color = (0, 0, 200) if det.severity == "High" else (0, 140, 255) if det.severity == "Medium" else (0, 180, 0)
        (sw, sh), _ = cv2.getTextSize(sev_label, font, font_scale * 0.7, thickness)
        cv2.rectangle(annotated, (x + bw - sw - 12, y), (x + bw, y + sh + 10), sev_color, -1)
        cv2.putText(annotated, sev_label, (x + bw - sw - 6, y + sh + 4), font, font_scale * 0.7, (255, 255, 255), thickness)

    # Add AI watermark
    font = cv2.FONT_HERSHEY_SIMPLEX
    text = "AI Road Damage Detection"
    font_scale = max(0.4, min(w, h) / 1200)
    (tw, th), _ = cv2.getTextSize(text, font, font_scale, 1)
    cv2.rectangle(annotated, (8, h - th - 16), (tw + 20, h - 4), (30, 30, 30), -1)
    cv2.putText(annotated, text, (14, h - 10), font, font_scale, (150, 130, 255), 1)

    return annotated
