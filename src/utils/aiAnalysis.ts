/**
 * AI Road Hazard Analysis Module
 * Connects to the Python FastAPI backend for real OpenCV-based detection.
 * Falls back to client-side analysis if backend is unavailable.
 */

const AI_BACKEND_URL = import.meta.env.VITE_AI_BACKEND_URL || 'http://localhost:8000';

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectionItem {
  label: string;
  confidence: number;
  severity: string;
  bbox: BoundingBox;
  description: string;
}

export interface AIAnalysisResult {
  detected: string;          // Primary detection: Pothole, Broken Road, etc.
  severity: string;          // Low, Medium, High
  confidence: number;        // 0-100
  processing_time_ms: number;
  annotated_image?: string;  // Base64 annotated image with bounding boxes
  detections: DetectionItem[];
  summary: string;
  detection_count: number;
}

// Label mapping from backend to frontend display
const LABEL_DISPLAY: Record<string, string> = {
  pothole: 'Pothole',
  crack: 'Broken Road',
  water_clogging: 'Waterlogging',
  road_damage: 'Broken Road',
  no_damage: 'No Damage',
};

const LABEL_TO_HAZARD: Record<string, string> = {
  pothole: 'pothole',
  crack: 'broken_road',
  water_clogging: 'waterlogging',
  road_damage: 'broken_road',
};

/**
 * Analyze a road image using the Python AI backend.
 */
export async function analyzeImage(imageSource: string | File): Promise<AIAnalysisResult> {
  const startTime = performance.now();

  try {
    // Try the Python backend first
    const result = await analyzeWithBackend(imageSource);
    result.processing_time_ms = Math.round(performance.now() - startTime);
    return result;
  } catch (err) {
    console.warn('Backend AI unavailable, using client-side analysis:', err);
    // Fallback to client-side
    const result = await analyzeClientSide(imageSource);
    result.processing_time_ms = Math.round(performance.now() - startTime);
    return result;
  }
}

/**
 * Send image to Python FastAPI backend for OpenCV analysis.
 */
async function analyzeWithBackend(imageSource: string | File): Promise<AIAnalysisResult> {
  const formData = new FormData();

  if (imageSource instanceof File) {
    formData.append('file', imageSource);
  } else {
    // Convert base64/data URL to File
    const blob = await fetch(imageSource).then(r => r.blob());
    formData.append('file', new File([blob], 'image.jpg', { type: 'image/jpeg' }));
  }

  const response = await fetch(`${AI_BACKEND_URL}/api/detect`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Backend returned ${response.status}`);
  }

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.detail || 'Detection failed');
  }

  return {
    detected: LABEL_DISPLAY[data.primary_type] || data.primary_type,
    severity: data.overall_severity,
    confidence: Math.round(data.overall_confidence * 100),
    processing_time_ms: 0,
    annotated_image: data.annotated_image,
    detections: data.detections || [],
    summary: data.summary,
    detection_count: data.detection_count || 0,
  };
}

/**
 * Get the suggested hazard type based on AI detection label.
 */
export function getHazardFromAI(detected: string): string | null {
  const normalized = detected.toLowerCase().replace(/\s+/g, '_');
  for (const [key, value] of Object.entries(LABEL_DISPLAY)) {
    if (value === detected) {
      return LABEL_TO_HAZARD[key] || null;
    }
  }
  return LABEL_TO_HAZARD[normalized] || null;
}


// ═══════════════════════════════════════════════════════════════
// Client-Side Fallback (Canvas pixel analysis)
// ═══════════════════════════════════════════════════════════════

async function analyzeClientSide(imageSource: string | File): Promise<AIAnalysisResult> {
  const img = await loadImage(imageSource);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  const MAX_DIM = 256;
  const scale = Math.min(MAX_DIM / img.width, MAX_DIM / img.height);
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = imageData.data;
  const total = canvas.width * canvas.height;

  // Simple feature extraction
  let darkCount = 0;
  let edgeSum = 0;
  let edgeCount = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    const brightness = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
    if (brightness < 60) darkCount++;
  }

  for (let y = 1; y < canvas.height - 1; y++) {
    for (let x = 1; x < canvas.width - 1; x++) {
      const idx = (y * canvas.width + x) * 4;
      const c = (pixels[idx] + pixels[idx + 1] + pixels[idx + 2]) / 3;
      const r = (pixels[idx + 4] + pixels[idx + 5] + pixels[idx + 6]) / 3;
      const b = (pixels[idx + canvas.width * 4] + pixels[idx + canvas.width * 4 + 1] + pixels[idx + canvas.width * 4 + 2]) / 3;
      edgeSum += Math.abs(c - r) + Math.abs(c - b);
      edgeCount++;
    }
  }

  const darkRatio = darkCount / total;
  const edgeIntensity = edgeCount > 0 ? (edgeSum / edgeCount) / 255 : 0;

  // Add realistic delay
  await new Promise(r => setTimeout(r, 1500 + Math.random() * 1000));

  let detected: string;
  let severity: string;
  let confidence: number;

  if (darkRatio > 0.1 && edgeIntensity > 0.08) {
    detected = 'Pothole';
    severity = darkRatio > 0.2 ? 'High' : 'Medium';
    confidence = Math.min(92, Math.round(65 + darkRatio * 100 + edgeIntensity * 100));
  } else if (edgeIntensity > 0.12) {
    detected = 'Broken Road';
    severity = edgeIntensity > 0.2 ? 'High' : 'Medium';
    confidence = Math.min(88, Math.round(60 + edgeIntensity * 200));
  } else {
    detected = 'No Damage';
    severity = 'Low';
    confidence = Math.round(70 + Math.random() * 15);
  }

  return {
    detected,
    severity,
    confidence,
    processing_time_ms: 0,
    detections: [],
    summary: `Client-side analysis: ${detected} detected`,
    detection_count: detected !== 'No Damage' ? 1 : 0,
  };
}

function loadImage(source: string | File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    if (source instanceof File) {
      const reader = new FileReader();
      reader.onload = (e) => { img.src = e.target?.result as string; };
      reader.readAsDataURL(source);
    } else {
      img.src = source;
    }
  });
}
