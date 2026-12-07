from datetime import datetime, timedelta
from typing import Any, Dict, List
import math

try:
    import numpy as np
    from sklearn.linear_model import Ridge
    from sklearn.ensemble import IsolationForest
    HAS_SKLEARN = True
except ImportError:
    HAS_SKLEARN = False


def predict_demand(historical: List[int], horizon_months: int, season_factor: float) -> Dict[str, Any]:
    if not historical:
        historical = [100, 120, 130]

    baseline_avg = sum(historical[-3:]) / min(3, len(historical))
    baseline_forecast = [max(1, int(round(baseline_avg * season_factor))) for _ in range(horizon_months)]
    eval_metrics = {"insufficient_history": True}

    if HAS_SKLEARN and len(historical) >= 6:
        # Holdout evaluation against moving-average baseline on last 2 points
        train_y = np.array(historical[:-2], dtype=float)
        train_x = np.arange(len(train_y)).reshape(-1, 1)
        val_x = np.arange(len(train_y), len(historical)).reshape(-1, 1)
        val_y = np.array(historical[-2:], dtype=float)

        ridge_eval = Ridge(alpha=1.0).fit(train_x, train_y)
        ridge_preds = ridge_eval.predict(val_x)
        ma_pred = np.full_like(val_y, float(np.mean(train_y[-3:])))
        ridge_mae = round(float(np.mean(np.abs(val_y - ridge_preds))), 2)
        ma_mae = round(float(np.mean(np.abs(val_y - ma_pred))), 2)
        eval_metrics = {"insufficient_history": False, "ridge_holdout_mae": ridge_mae, "moving_avg_baseline_mae": ma_mae}

        full_x = np.arange(len(historical)).reshape(-1, 1)
        full_y = np.array(historical, dtype=float)
        model = Ridge(alpha=1.0).fit(full_x, full_y)
        future_x = np.arange(len(historical), len(historical) + horizon_months).reshape(-1, 1)
        preds = model.predict(future_x) * season_factor
        forecast = [max(1, int(round(v))) for v in preds]
        mode = "scikit_learn_ridge_regression"
    else:
        avg = sum(historical) / len(historical)
        trend = (historical[-1] - historical[0]) / max(1, len(historical) - 1)
        forecast = [max(1, int(round((avg + trend * (i + 1)) * season_factor))) for i in range(horizon_months)]
        mode = "rule_based_moving_trend"

    return {
        "operating_mode": mode,
        "historical_points": len(historical),
        "predicted_monthly_orders": forecast,
        "moving_average_baseline": baseline_forecast,
        "baseline_comparison": eval_metrics,
        "note": "Forecast trained on historical order counts with moving-average baseline comparison.",
    }


def predict_inventory(materials: List[Dict[str, Any]], horizon_days: int) -> Dict[str, Any]:
    forecasts = []
    for m in materials:
        daily = max(0.5, float(m.get("avg_daily_consumption", 5.0)))
        current = float(m.get("current_stock", 0.0))
        reserved = float(m.get("reserved_stock", 0.0))
        threshold = float(m.get("minimum_threshold", 50.0))

        available = max(0.0, current - reserved)
        projected_consumption = round(daily * horizon_days, 2)
        days_until_stockout = int(math.floor(available / daily))
        reorder_qty = max(0, int(math.ceil(projected_consumption + threshold - available)))

        forecasts.append(
            {
                "material_id": m["material_id"],
                "name": m["name"],
                "available_stock": available,
                "projected_consumption": projected_consumption,
                "days_until_stockout": days_until_stockout,
                "recommended_reorder_qty": reorder_qty,
                "risk": "Critical" if days_until_stockout <= 3 else ("Reorder Recommended" if reorder_qty > 0 else "Sufficient"),
            }
        )

    return {
        "operating_mode": "consumption_velocity_projection",
        "horizon_days": horizon_days,
        "forecasts": forecasts,
    }


def predict_delivery(quantity: int, daily_capacity: int, active_backlog_units: int, priority: str) -> Dict[str, Any]:
    priority_boost = {"urgent": 1.2, "high": 1.1, "medium": 1.0, "low": 0.9}.get(priority, 1.0)
    effective_daily = max(1.0, daily_capacity * 0.85 * priority_boost)
    queue_days = active_backlog_units / max(1.0, daily_capacity)
    production_days = quantity / effective_daily
    total_days = max(2, int(math.ceil(queue_days * 0.35 + production_days + 1)))
    est_date = (datetime.utcnow() + timedelta(days=total_days)).isoformat()

    return {
        "operating_mode": "capacity_queue_estimator",
        "estimated_days": total_days,
        "estimated_completion_date": est_date,
        "risk_level": "High" if total_days > 14 else ("Medium" if total_days > 7 else "Low"),
    }


def detect_anomalies(records: List[Dict[str, Any]], metric_key: str) -> Dict[str, Any]:
    values = [float(r.get(metric_key, 0)) for r in records if isinstance(r.get(metric_key), (int, float))]
    if len(values) < 4:
        return {"operating_mode": "insufficient_samples", "anomalies": [], "sample_count": len(values)}

    anomalies = []
    if HAS_SKLEARN:
        arr = np.array(values).reshape(-1, 1)
        iso = IsolationForest(contamination=0.15, random_state=42)
        labels = iso.fit_predict(arr)
        mean_val = float(np.mean(arr))
        for idx, lbl in enumerate(labels):
            if lbl == -1:
                anomalies.append(
                    {
                        "index": idx,
                        "value": values[idx],
                        "record": records[idx],
                        "reason": f"Outlier vs mean {round(mean_val, 2)}",
                    }
                )
        mode = "scikit_learn_isolation_forest"
    else:
        mean_val = sum(values) / len(values)
        std_val = max(1e-6, math.sqrt(sum((v - mean_val) ** 2 for v in values) / len(values)))
        for idx, v in enumerate(values):
            if abs(v - mean_val) / std_val > 2.0:
                anomalies.append({"index": idx, "value": v, "record": records[idx], "reason": "Z-score > 2.0"})
        mode = "z_score_fallback"

    return {"operating_mode": mode, "sample_count": len(values), "anomalies": anomalies}
