import base64
import os
from typing import Any, Dict, List, Optional

try:
    import cv2
    import numpy as np
    HAS_OPENCV = True
except ImportError:
    HAS_OPENCV = False

YOLO_WEIGHTS_PATH = os.getenv("YOLO_WEIGHTS_PATH", "")


def detect_textile_defects(task_id: str, image_url: Optional[str], image_base64: Optional[str]) -> Dict[str, Any]:
    """
    Inspects textile product images using trained YOLO weights if configured,
    or falls back to an explicitly labeled OpenCV heuristic inspection mode.
    Never fabricates bounding boxes or trained model accuracy.
    """
    img = None
    if HAS_OPENCV and image_base64:
        try:
            raw = base64.b64decode(image_base64, validate=True)
            img = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
        except (ValueError, cv2.error):
            img = None

    if img is None:
        return {
            "operating_mode": "demonstration_opencv_heuristic",
            "disclaimer": "No usable image was available for automated inspection.",
            "quality_score": 0.0,
            "ai_status": "Review Required",
            "defects": [],
            "recommended_action": "Provide a valid image or inspect the product manually.",
        }

    if YOLO_WEIGHTS_PATH and os.path.isfile(YOLO_WEIGHTS_PATH):
        try:
            from ultralytics import YOLO

            result = YOLO(YOLO_WEIGHTS_PATH).predict(img, verbose=False)[0]
            supported_labels = {
                label.lower(): label for label in (
                    "Holes", "Stains", "Improper stitching", "Fabric damage",
                    "Pattern irregularities", "Visible colour mismatch",
                )
            }
            model_labels = {index: supported_labels.get(name.lower()) for index, name in result.names.items()}
            if result.boxes is not None and model_labels and all(model_labels.values()):
                detected = []
                for box in result.boxes:
                    x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
                    detected.append({
                        "category": model_labels[int(box.cls.item())],
                        "confidence": float(box.conf.item()),
                        "bbox": {"x": x1, "y": y1, "w": x2 - x1, "h": y2 - y1},
                    })
                return {
                    "operating_mode": "yolo_trained_model",
                    "disclaimer": "Model detections require human review. No calibrated batch quality score is available.",
                    "quality_score": None,
                    "ai_status": "Review Required",
                    "defects": detected,
                    "recommended_action": "Review the detections and approve or reject the batch manually.",
                }
        except Exception:
            # Optional model errors leave the image available for the heuristic check.
            pass

    defects: List[Dict[str, Any]] = []
    quality_score = 92.0

    try:
        h, w = img.shape[:2]
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        edges = cv2.Canny(gray, 80, 180)
        edge_density = float(np.mean(edges > 0))
        _, dark_mask = cv2.threshold(gray, 45, 255, cv2.THRESH_BINARY_INV)
        contours, _ = cv2.findContours(dark_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        large_blobs = [c for c in contours if 120 < cv2.contourArea(c) < (h * w * 0.25)]
        if large_blobs:
            c = max(large_blobs, key=cv2.contourArea)
            bx, by, bw, bh = cv2.boundingRect(c)
            defects.append(
                {
                    "category": "Stains",
                    "confidence": 0.58,
                    "bbox": {"x": int(bx), "y": int(by), "w": int(bw), "h": int(bh)},
                }
            )
            quality_score -= 18.0

        if edge_density > 0.22:
            defects.append(
                {
                    "category": "Improper stitching",
                    "confidence": 0.52,
                }
            )
            quality_score -= 14.0
    except cv2.error:
        quality_score = 0.0

    ai_status = "Pass"
    if quality_score == 0:
        ai_status = "Review Required"
    elif quality_score < 70:
        ai_status = "Fail"
    elif quality_score < 85 or len(defects) > 0:
        ai_status = "Review Required"

    return {
        "operating_mode": "demonstration_opencv_heuristic",
        "disclaimer": "Heuristic inspection mode: no trained textile defect YOLO weights loaded. Output requires human quality approval.",
        "quality_score": round(quality_score, 1),
        "ai_status": ai_status,
        "defects": defects,
        "recommended_action": (
            "Human quality supervisor review required before final acceptance or rework task creation."
            if ai_status != "Pass"
            else "Heuristic check passed; proceed to standard human sign-off."
        ),
    }


def _compute_ssim_grayscale(img1: "np.ndarray", img2: "np.ndarray") -> float:
    c1 = (0.01 * 255) ** 2
    c2 = (0.03 * 255) ** 2
    f1 = img1.astype(np.float64)
    f2 = img2.astype(np.float64)
    mu1 = cv2.GaussianBlur(f1, (11, 11), 1.5)
    mu2 = cv2.GaussianBlur(f2, (11, 11), 1.5)
    mu1_sq = mu1 * mu1
    mu2_sq = mu2 * mu2
    mu1_mu2 = mu1 * mu2
    sigma1_sq = cv2.GaussianBlur(f1 * f1, (11, 11), 1.5) - mu1_sq
    sigma2_sq = cv2.GaussianBlur(f2 * f2, (11, 11), 1.5) - mu2_sq
    sigma12 = cv2.GaussianBlur(f1 * f2, (11, 11), 1.5) - mu1_mu2
    ssim_map = ((2 * mu1_mu2 + c1) * (2 * sigma12 + c2)) / ((mu1_sq + mu2_sq + c1) * (sigma1_sq + sigma2_sq + c2))
    return float(np.mean(ssim_map))


def compare_pre_post_repair_images(pre_base64: Optional[str], post_base64: Optional[str]) -> Dict[str, Any]:
    """
    Computes structural similarity (SSIM) between pre-repair and post-repair photographs
    when images are aligned and decoded. SSIM alone does NOT prove defect repair;
    human quality approval is always required.
    """
    if not HAS_OPENCV or not pre_base64 or not post_base64:
        return {
            "ssim_score": None,
            "comparable": False,
            "note": "Aligned pre-repair and post-repair images not both available; proceed with visual human inspection.",
        }

    try:
        img_pre = cv2.imdecode(np.frombuffer(base64.b64decode(pre_base64), dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
        img_post = cv2.imdecode(np.frombuffer(base64.b64decode(post_base64), dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
        if img_pre is None or img_post is None:
            return {"ssim_score": None, "comparable": False, "note": "Could not decode images for SSIM."}

        img_post_resized = cv2.resize(img_post, (img_pre.shape[1], img_pre.shape[0]))
        score = round(_compute_ssim_grayscale(img_pre, img_post_resized), 4)
        return {
            "ssim_score": score,
            "comparable": True,
            "note": f"Aligned SSIM={score}. Structural similarity supplements—but does not replace—human supervisor approval.",
        }
    except (ValueError, cv2.error):
        return {"ssim_score": None, "comparable": False, "note": "SSIM comparison failed while decoding or processing the images."}
