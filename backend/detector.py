"""
Road Damage Detection Engine (YOLOv8)
Uses a pretrained Ultralytics YOLOv8 model to detect road hazards.
"""

import cv2
import numpy as np
from PIL import Image
import io
import base64
from dataclasses import dataclass
from ultralytics import YOLO
from huggingface_hub import hf_hub_download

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

# Use a global YOLO model instance to avoid reloading it on every request
_yolo_model = None

def get_yolo_model():
    global _yolo_model
    if _yolo_model is None:
        print("Downloading/loading YOLOv8 road damage model...")
        model_path = hf_hub_download(repo_id="keremberke/yolov8n-pothole-segmentation", filename="best.pt")
        _yolo_model = YOLO(model_path)
    return _yolo_model

def detect_road_damage(image_bytes: bytes) -> DetectionResult:
    """Main detection pipeline - analyzes road image using YOLOv8."""
    
    # Check model loading
    model = get_yolo_model()
    
    # Decode image
    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        return _empty_result("Failed to decode image")

    h, w = img.shape[:2]
    annotated = img.copy()
    detections = []
    
    # Run YOLO inference with increased confidence threshold to reduce false positives
    results = model.predict(img, conf=0.40, verbose=False)
    
    # Extract YOLO bounding boxes
    if len(results) > 0 and results[0].boxes:
        boxes = results[0].boxes
        for i, box in enumerate(boxes):
            # Coordinates
            x1, y1, x2, y2 = box.xyxy[0].cpu().numpy().tolist()
            conf = float(box.conf[0].cpu().numpy())
            cls_id = int(box.cls[0].cpu().numpy())
            label_original = model.names[cls_id].lower()
            
            # Map YOLO classes to standard hazard types
            label = "pothole" if "pothole" in label_original else "crack" if "crack" in label_original else "road_damage"
            
            # Calculate box width/height
            bw = int(x2 - x1)
            bh = int(y2 - y1)
            x, y = int(x1), int(y1)
            
            # Severity based on confidence or area
            area_ratio = (bw * bh) / (w * h)
            if conf > 0.85 or area_ratio > 0.1:
                severity = "High"
            elif conf > 0.6 or area_ratio > 0.05:
                severity = "Medium"
            else:
                severity = "Low"
                
            detections.append(Detection(
                label=label,
                confidence=round(conf, 2),
                severity=severity,
                bbox=(x, y, bw, bh),
                description=f"YOLO detected {label} (conf {conf:.0%})"
            ))

    # Stage 2: OpenCV fallback for Water Clogging
    water_detections = _detect_water(img)
    detections.extend(water_detections)
    
    # Priority logic: prioritize water -> pothole -> crack -> road_damage
    def priority_score(det):
        p_map = {"water_clogging": 4, "pothole": 3, "crack": 2, "road_damage": 1}
        return (p_map.get(det.label, 0), det.confidence)
        
    detections.sort(key=priority_score, reverse=True)
    detections = detections[:5]

    if not detections:
        return _empty_result("No visible road hazard detected.")

    # Annotate image
    annotated = _draw_detections(annotated, detections)
    _, buffer = cv2.imencode('.jpg', annotated, [cv2.IMWRITE_JPEG_QUALITY, 85])
    annotated_b64 = base64.b64encode(buffer).decode('utf-8')

    primary = detections[0]
    return DetectionResult(
        detections=detections,
        annotated_image=annotated_b64,
        summary=f"Detected {len(detections)} issue(s). Primary: {primary.label} ({primary.confidence:.0%} confidence)",
        primary_type=primary.label,
        overall_confidence=primary.confidence,
        overall_severity=primary.severity,
    )

def _empty_result(summary: str) -> DetectionResult:
    return DetectionResult(
        detections=[],
        annotated_image="",
        summary=summary,
        primary_type="no_damage",
        overall_confidence=0.85,
        overall_severity="Low"
    )

def _detect_water(img):
    """Secondary detection method for waterlogging using HSV color/texture analysis."""
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    
    # Define blue color range for sky reflections in water
    lower_blue = np.array([90, 50, 50])
    upper_blue = np.array([130, 255, 255])
    mask_blue = cv2.inRange(hsv, lower_blue, upper_blue)
    
    # Define brown/muddy color range for dirty puddles
    lower_brown = np.array([10, 30, 30])
    upper_brown = np.array([30, 200, 200])
    mask_brown = cv2.inRange(hsv, lower_brown, upper_brown)
    
    # Combine masks
    mask_water = cv2.bitwise_or(mask_blue, mask_brown)
    
    # Noise removal and smoothing
    kernel = np.ones((10, 10), np.uint8)
    mask_water = cv2.morphologyEx(mask_water, cv2.MORPH_OPEN, kernel, iterations=2)
    mask_water = cv2.morphologyEx(mask_water, cv2.MORPH_CLOSE, kernel, iterations=2)
    
    contours, _ = cv2.findContours(mask_water, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    
    w_detections = []
    h, w = img.shape[:2]
    min_area = (w * h) * 0.08  # Water must cover at least 8% of image to trigger detection
    
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area > min_area:
            bx, by, bw, bh = cv2.boundingRect(cnt)
            area_ratio = area / (w * h)
            # Confidence based on size
            conf = min(0.92, 0.45 + area_ratio * 1.5)
            severity = "High" if area_ratio > 0.20 else "Medium"
            
            # Avoid detecting entire sky in background
            if by < h * 0.2 and bh < h * 0.4:
                continue # Likely sky, not water on road
                
            w_detections.append(Detection(
                label="water_clogging",
                confidence=round(conf, 2),
                severity=severity,
                bbox=(bx, by, bw, bh),
                description=f"Waterlogging detected via reflectance (conf {conf:.0%})"
            ))
            
    return w_detections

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
    "crack": "CRACK",
    "water_clogging": "WATER CLOGGING",
    "road_damage": "DAMAGE",
}

def _draw_detections(img, detections):
    """Draw bounding boxes and labels on the image."""
    annotated = img.copy()
    h, w = annotated.shape[:2]

    for det in detections:
        x, y, bw, bh = det.bbox
        x2, y2 = x + bw, y + bh
        color = COLORS.get(det.label, (0, 255, 0))
        label_text = LABEL_MAP.get(det.label, det.label.upper())

        # Draw bounding rectangle
        cv2.rectangle(annotated, (x, y), (x2, y2), color, 3)

        # Semi-transparent fill
        overlay = annotated.copy()
        cv2.rectangle(overlay, (x, y), (x2, y2), color, -1)
        cv2.addWeighted(overlay, 0.25, annotated, 0.75, 0, annotated)

        # Label background
        label = f"{label_text} {det.confidence:.0%}"
        font = cv2.FONT_HERSHEY_SIMPLEX
        font_scale = max(0.6, min(w, h) / 800)
        thickness = max(1, int(font_scale * 2))
        (tw, th), _ = cv2.getTextSize(label, font, font_scale, thickness)

        label_y = max(y - 10, th + 10)
        cv2.rectangle(annotated, (x, label_y - th - 10), (x + tw + 10, label_y + 5), color, -1)
        cv2.putText(annotated, label, (x + 5, label_y - 2), font, font_scale, (255, 255, 255), thickness)

        # Severity badge
        sev_label = f"{det.severity}"
        sev_color = (0, 0, 200) if det.severity == "High" else (0, 140, 255) if det.severity == "Medium" else (0, 180, 0)
        (sw, sh), _ = cv2.getTextSize(sev_label, font, font_scale * 0.7, thickness)
        cv2.rectangle(annotated, (x2 - sw - 12, y), (x2, y + sh + 10), sev_color, -1)
        cv2.putText(annotated, sev_label, (x2 - sw - 6, y + sh + 4), font, font_scale * 0.7, (255, 255, 255), thickness)

    # Add AI watermark
    font = cv2.FONT_HERSHEY_SIMPLEX
    text = "YOLOv8 Object Detection"
    font_scale = max(0.5, min(w, h) / 1000)
    (tw, th), _ = cv2.getTextSize(text, font, font_scale, 1)
    cv2.rectangle(annotated, (8, h - th - 16), (tw + 20, h - 4), (30, 30, 30), -1)
    cv2.putText(annotated, text, (14, h - 10), font, font_scale, (150, 130, 255), 1)

    return annotated
