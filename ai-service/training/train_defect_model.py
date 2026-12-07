"""
Separate training pipeline for textile defect detection (YOLO) and demand forecasting.
Does NOT run inside request handlers and does NOT fabricate model accuracy.
Usage:
  python training/train_defect_model.py --data path/to/textile_defects.yaml --epochs 50
"""
import argparse
import os


def train_yolo_textile_detector(data_yaml: str, epochs: int = 50, base_model: str = "yolov8n.pt"):
    if not os.path.exists(data_yaml):
        raise FileNotFoundError(
            f"Dataset YAML not found: {data_yaml}. Supply a labeled textile defect dataset (Holes, Stains, Improper stitching, Fabric damage, Pattern irregularities, Colour mismatch)."
        )
    try:
        from ultralytics import YOLO  # type: ignore
    except ImportError as exc:
        raise RuntimeError("Install ultralytics (`pip install ultralytics`) to train YOLO defect weights.") from exc

    model = YOLO(base_model)
    results = model.train(data=data_yaml, epochs=epochs, imgsz=640, project="models/weights", name="textile_defect_yolo")
    metrics = model.val()
    print("Training & evaluation completed:", results, metrics)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train YOLO Textile Defect Detector")
    parser.add_argument("--data", required=True, help="Path to YOLO dataset YAML")
    parser.add_argument("--epochs", type=int, default=50)
    args = parser.parse_args()
    train_yolo_textile_detector(args.data, args.epochs)
