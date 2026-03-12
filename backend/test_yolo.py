from ultralytics import YOLO
from huggingface_hub import hf_hub_download
import os

print("Downloading model via huggingface_hub...")
try:
    model_path = hf_hub_download(repo_id="keremberke/yolov8n-pothole-segmentation", filename="best.pt")
    print(f"Model downloaded to: {model_path}")
    
    print("Loading model...")
    model = YOLO(model_path)
    print("Model classes: ", model.names)
except Exception as e:
    print(f"Error: {e}")
