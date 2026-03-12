import requests
import cv2
import numpy as np

print("Generating dummy image...")
img = np.zeros((500, 500, 3), dtype=np.uint8)
cv2.rectangle(img, (100, 100), (400, 400), (255, 255, 255), -1)
cv2.imwrite("dummy.jpg", img)

print("Sending to API...")
with open("dummy.jpg", "rb") as f:
    files = {"file": ("dummy.jpg", f, "image/jpeg")}
    resp = requests.post("http://localhost:8000/api/detect", files=files)

print("Status Code:", resp.status_code)
if resp.status_code == 200:
    data = resp.json()
    print("Detections found:", data["detection_count"])
    print("Primary label:", data["primary_type"])
    print("Summary:", data["summary"])
else:
    print("Error:", resp.text)
