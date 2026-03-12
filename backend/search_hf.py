from huggingface_hub import HfApi

api = HfApi()
models = api.list_models(search="yolov8 pothole", sort="downloads", direction=-1, limit=5)
print("Pothole models:")
for m in models:
    print(m.id)

print("\nRoad damage models:")
models2 = api.list_models(search="yolov8 road damage", sort="downloads", direction=-1, limit=5)
for m in models2:
    print(m.id)
