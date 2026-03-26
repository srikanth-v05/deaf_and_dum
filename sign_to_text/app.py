import base64
from pathlib import Path

import cv2
import numpy as np
from flask import Flask, jsonify, render_template, request

from collection_engine import DataCollectionEngine
from sign_engine import SignLanguageEngine

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "cnn8grps_rad1_model.h5"

app = Flask(__name__)
engine = SignLanguageEngine(model_path=str(MODEL_PATH))
collector_engine = DataCollectionEngine()


def _decode_image(image_data):
    if not image_data:
        return None

    if "," in image_data:
        image_data = image_data.split(",", 1)[1]

    try:
        raw = base64.b64decode(image_data)
    except Exception:
        return None

    arr = np.frombuffer(raw, dtype=np.uint8)
    if arr.size == 0:
        return None

    return cv2.imdecode(arr, cv2.IMREAD_COLOR)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/predictor")
def predictor():
    return render_template("predictor.html")


@app.route("/collector")
def collector():
    return render_template("collector.html")


@app.post("/api/predict")
def predict():
    payload = request.get_json(silent=True) or {}
    frame = _decode_image(payload.get("image", ""))

    if frame is None:
        return jsonify({"error": "Invalid image payload."}), 400

    state = engine.process_frame(frame)
    return jsonify(state)


@app.post("/api/clear")
def clear_sentence():
    return jsonify(engine.clear())


@app.post("/api/collector/process")
def collector_process():
    payload = request.get_json(silent=True) or {}
    frame = _decode_image(payload.get("image", ""))
    if frame is None:
        return jsonify({"error": "Invalid image payload."}), 400

    modes = payload.get("modes", ["skeleton"])
    if isinstance(modes, str):
        modes = [modes]

    state = collector_engine.process_frame(
        frame_bgr=frame,
        label=payload.get("label", "A"),
        dataset_dir=payload.get("dataset_dir", "collected_data"),
        save=bool(payload.get("save", False)),
        modes=modes,
    )
    return jsonify(state)


@app.post("/api/suggestion")
def apply_suggestion():
    payload = request.get_json(silent=True) or {}
    try:
        # Frontend sends 1-4; convert to 0-based index.
        idx = int(payload.get("index", 1)) - 1
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid suggestion index."}), 400

    return jsonify(engine.apply_suggestion(idx))


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
