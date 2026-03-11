"""
FastAPI Backend — AI Road Damage Detection API
Provides endpoints for analyzing road images using computer vision.
"""

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn
from detector import detect_road_damage

app = FastAPI(
    title="RoadSafe AI Detection API",
    description="AI-powered road damage detection using computer vision",
    version="1.0.0"
)

# CORS — allow frontend to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root():
    return {"message": "RoadSafe AI Detection API", "status": "running"}


@app.get("/api/health")
async def health():
    return {"status": "healthy", "model": "OpenCV Road Damage Detector v1.0"}


@app.post("/api/detect")
async def detect(file: UploadFile = File(...)):
    """
    Analyze a road image for damage.
    
    Accepts: image file (JPEG, PNG)
    Returns: detection results with annotated image
    """
    # Validate file type
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image (JPEG, PNG)")

    # Read image bytes
    try:
        image_bytes = await file.read()
        if len(image_bytes) > 10 * 1024 * 1024:  # 10MB limit
            raise HTTPException(status_code=400, detail="Image must be less than 10MB")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to read file: {str(e)}")

    # Run AI detection
    try:
        result = detect_road_damage(image_bytes)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Detection failed: {str(e)}")

    # Format response
    detections_list = []
    for det in result.detections:
        detections_list.append({
            "label": det.label,
            "confidence": det.confidence,
            "severity": det.severity,
            "bbox": {
                "x": det.bbox[0],
                "y": det.bbox[1],
                "width": det.bbox[2],
                "height": det.bbox[3],
            },
            "description": det.description,
        })

    return JSONResponse(content={
        "success": True,
        "detections": detections_list,
        "annotated_image": f"data:image/jpeg;base64,{result.annotated_image}",
        "summary": result.summary,
        "primary_type": result.primary_type,
        "overall_confidence": result.overall_confidence,
        "overall_severity": result.overall_severity,
        "detection_count": len(result.detections),
    })


if __name__ == "__main__":
    print("\n🤖 RoadSafe AI Detection Server")
    print("=" * 40)
    print("📡 API: http://localhost:8000")
    print("📋 Docs: http://localhost:8000/docs")
    print("=" * 40 + "\n")
    uvicorn.run(app, host="0.0.0.0", port=8000)
