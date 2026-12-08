import os
import sys
from secrets import token_hex

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)
TEST_KEY = token_hex(32)
HEADERS = {"X-AI-Service-Key": TEST_KEY}


@pytest.fixture(autouse=True)
def configure_service_key(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_API_KEY", TEST_KEY)


def test_protected_health_and_benchmarks():
    assert client.get("/ai/health", headers=HEADERS).status_code == 200
    assert client.get("/ai/health", headers={"X-AI-Service-Key": "invalid"}).status_code == 401
    response = client.post("/ai/benchmarks/run", headers=HEADERS, json={"scenarios": []})
    assert response.status_code == 200


def test_auth_fails_closed_when_unconfigured(monkeypatch):
    monkeypatch.delenv("AI_SERVICE_API_KEY", raising=False)
    assert client.get("/health").status_code == 200
    assert client.get("/ai/health", headers=HEADERS).status_code == 503


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_auth_required():
    res = client.post("/ai/predict-demand", json={"historical_monthly_orders": [100, 120, 140]})
    assert res.status_code == 401


def test_predict_demand_and_inventory():
    res = client.post(
        "/ai/predict-demand",
        headers=HEADERS,
        json={"historical_monthly_orders": [100, 120, 140, 150], "horizon_months": 3, "season_factor": 1.1},
    )
    assert res.status_code == 200
    assert len(res.json()["predicted_monthly_orders"]) == 3

    inv = client.post(
        "/ai/predict-inventory",
        headers=HEADERS,
        json={
            "horizon_days": 14,
            "materials": [
                {
                    "material_id": "m1",
                    "name": "Organic Cotton Yarn",
                    "current_stock": 100,
                    "reserved_stock": 20,
                    "minimum_threshold": 40,
                    "avg_daily_consumption": 10,
                }
            ],
        },
    )
    assert inv.status_code == 200
    assert inv.json()["forecasts"][0]["recommended_reorder_qty"] > 0


def test_cluster_collaboration_1000_garments():
    res = client.post(
        "/ai/match-clusters",
        headers=HEADERS,
        json={
            "order_id": "ord-1000",
            "product_name": "Handloom Cotton Kurta",
            "total_quantity": 1000,
            "required_skills": ["Handloom Weaving", "Tailoring"],
            "lead_cluster": {
                "cluster_id": "cA",
                "name": "Village A",
                "village": "Erode",
                "lat": 11.341,
                "lng": 77.717,
                "available_capacity": 600,
                "cost_per_unit": 180,
                "quality_rating": 4.7,
            },
            "partner_clusters": [
                {
                    "cluster_id": "cB",
                    "name": "Village B",
                    "village": "Salem",
                    "lat": 11.664,
                    "lng": 78.146,
                    "available_capacity": 250,
                    "cost_per_unit": 175,
                    "quality_rating": 4.6,
                    "specialties": ["Handloom Weaving"],
                },
                {
                    "cluster_id": "cC",
                    "name": "Village C",
                    "village": "Karur",
                    "lat": 10.960,
                    "lng": 78.076,
                    "available_capacity": 150,
                    "cost_per_unit": 185,
                    "quality_rating": 4.5,
                    "specialties": ["Tailoring"],
                },
            ],
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["lead_cluster_allocation"] == 600
    assert sum(a["allocated_quantity"] for a in data["allocations"]) == 400
    assert data["unallocated_quantity"] == 0


def test_digital_twin_and_vision_and_voice_and_agents():
    twin = client.post(
        "/ai/simulate-production",
        headers=HEADERS,
        json={"artisan_count": 10, "demand_units": 500, "available_material_units": 600, "delivery_deadline_days": 10},
    )
    assert twin.status_code == 200
    assert "simulated_result" in twin.json()

    qc = client.post("/ai/detect-defects", headers=HEADERS, json={"task_id": "t1"})
    assert qc.status_code == 200
    assert qc.json()["operating_mode"] == "demonstration_opencv_heuristic"
    assert qc.json()["ai_status"] == "Review Required"

    voice = client.post(
        "/ai/process-voice",
        headers=HEADERS,
        json={"text": "இன்று நான் 20 புடவைகள் நெய்து முடித்துவிட்டேன்.", "language": "auto"},
    )
    assert voice.status_code == 200
    assert voice.json()["detected_language"] == "ta"
    assert voice.json()["intent"] == "update_production"
    assert voice.json()["entities"]["quantity"] == 20

    agents = client.post(
        "/ai/agents/execute",
        headers=HEADERS,
        json={
            "cluster_id": "cA",
            "trigger_event": "order_created",
            "summary_metrics": {"active_orders": 5, "urgent_orders": 1, "low_stock_materials": [{"name": "Yarn"}], "queued_tasks": 2, "available_waste_kg": 18},
        },
    )
    assert agents.status_code == 200
    assert len(agents.json()["agent_results"]) == 9


def test_self_healing_feasible_and_infeasible_and_crisis_and_benchmarks():
    lead = {"cluster_id": "cA", "name": "Village A", "lat": 11.17, "lng": 77.60, "cost_per_unit": 175, "daily_capacity": 120}
    partners = [
        {"cluster_id": "cB", "name": "Village B", "lat": 12.79, "lng": 79.82, "spare_capacity": 200, "cost_per_unit": 185, "livelihood_need_score": 88},
        {"cluster_id": "cC", "name": "Village C", "lat": 10.27, "lng": 77.92, "spare_capacity": 200, "cost_per_unit": 170, "livelihood_need_score": 92},
    ]

    # Feasible 400-unit machine failure recovery (200 + 200)
    rec = client.post(
        "/ai/recovery/generate",
        headers=HEADERS,
        json={"lost_units": 400, "deadline_days": 10, "lead_cluster": lead, "partner_clusters": partners, "local_spare_units": 0},
    )
    assert rec.status_code == 200
    plans = rec.json()["plans"]
    assert len(plans) == 3
    assert plans[0]["feasible"] is True
    assert plans[0]["recovered_units"] == 400

    # Authentic infeasibility when disruption (700) exceeds spare capacity (400)
    infeasible = client.post(
        "/ai/recovery/generate",
        headers=HEADERS,
        json={"lost_units": 700, "deadline_days": 10, "lead_cluster": lead, "partner_clusters": partners, "local_spare_units": 0},
    )
    assert infeasible.status_code == 200
    assert infeasible.json()["plans"][0]["feasible"] is False
    assert infeasible.json()["plans"][0]["unrecovered_shortage_units"] == 300

    crisis = client.post("/ai/digital-twin/crisis", headers=HEADERS, json={"order_demand_units": 1000, "machine_breakdown_percent": 40})
    assert crisis.status_code == 200
    assert "ai_recovery_plan" in crisis.json()["scenarios_comparison"]

    neg = client.post("/ai/quotations/negotiate", headers=HEADERS, json={"quantity": 1000, "target_deadline_days": 10, "agreed_artisan_wage_per_unit": 150})
    assert neg.status_code == 200
    assert len(neg.json()["options"]) == 3

    bench = client.post(
        "/ai/benchmarks/run",
        headers=HEADERS,
        json={"scenarios": [{"name": "1000-Garment Test", "demand_units": 1000, "disrupted_units": 400, "lead_cluster": lead, "partner_clusters": partners, "local_spare": 0}]},
    )
    assert bench.status_code == 200
    assert bench.json()["scenarios"][0]["ortools_optimizer"]["feasible"] is True


def test_repair_comparison_endpoint():
    import base64
    import cv2
    import numpy as np

    img = np.full((64, 64, 3), 200, dtype=np.uint8)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")

    res = client.post(
        "/ai/compare-repair",
        headers=HEADERS,
        json={"pre_image_base64": b64, "post_image_base64": b64},
    )
    assert res.status_code == 200
    assert res.json()["ssim_score"] >= 0.99


@pytest.mark.parametrize("reusable_kg", [0, 0.01])
def test_waste_recommendations_require_enough_material(reusable_kg):
    response = client.post(
        "/ai/recommend-waste-products",
        headers=HEADERS,
        json={"material_type": "cotton_scraps", "reusable_kg": reusable_kg},
    )
    assert response.status_code == 200
    assert response.json()["recommendations"] == []


def test_waste_recommendations_report_material_actually_consumed():
    response = client.post(
        "/ai/recommend-waste-products",
        headers=HEADERS,
        json={"material_type": "wood_scraps", "reusable_kg": 0.61, "cluster_skills": ["Woodcraft"]},
    )
    assert response.status_code == 200
    recommendation = response.json()["recommendations"][0]
    assert recommendation["producible_quantity"] == 2
    assert recommendation["waste_reduction_kg"] == 0.5
    assert recommendation["matched_cluster_skills"] == ["Woodcraft"]


@pytest.mark.parametrize(("path", "payload", "result_field"), [
    ("optimize-production", {
        "artisans": [{"artisan_id": "a1", "name": "Artisan", "skills": ["Weaving"]}],
        "tasks": [{"task_id": "t1", "title": "Weave", "required_skill": "Weaving"}],
    }, "assignments"),
    ("predict-delivery", {"quantity": 100, "daily_capacity": 10}, "estimated_days"),
    ("detect-anomalies", {"records": [{"amount": value} for value in [1, 1, 2, 100]]}, "anomalies"),
    ("livelihood/allocate", {
        "artisans": [{"artisan_id": "a1", "name": "Artisan", "skills": ["Weaving"]}],
        "tasks": [{"task_id": "t1", "title": "Weave", "required_skill": "Weaving"}],
    }, "assignments"),
    ("circular-marketplace/match", {
        "listing": {"source_cluster_id": "origin"},
        "clusters": [{"cluster_id": "receiver", "name": "Receiving Cluster"}],
    }, "matches"),
])
def test_remaining_ai_endpoint_contracts(path, payload, result_field):
    url = "/ai/" + path
    assert client.post(url, json=payload).status_code == 401
    response = client.post(url, headers=HEADERS, json=payload)
    assert response.status_code == 200
    assert result_field in response.json()
