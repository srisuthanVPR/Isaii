from typing import Any, Dict
from fastapi import APIRouter, Depends
from models.schemas import (
    AgentsExecuteRequest,
    AnomalyDetectRequest,
    DefectDetectRequest,
    DeliveryPredictRequest,
    DemandRequest,
    DigitalTwinRequest,
    InventoryForecastRequest,
    MatchClustersRequest,
    OptimizeProductionRequest,
    VoiceProcessRequest,
    WasteRecommendRequest,
    verify_service_key,
)
from services.forecasting_service import (
    detect_anomalies,
    predict_delivery,
    predict_demand,
    predict_inventory,
)
from services.optimization_service import match_clusters_ortools, optimize_production_tasks
from services.waste_service import recommend_waste_products
from services.simulation_service import simulate_cluster_des
from services.vision_service import compare_pre_post_repair_images, detect_textile_defects
from services.voice_service import process_multilingual_voice
from services.self_healing_service import generate_self_healing_plans
from services.innovation_engines import (
    fairness_aware_livelihood_allocate,
    match_circular_marketplace,
    negotiate_order_quotations,
    run_benchmark_comparison,
    simulate_three_scenario_crisis,
)
from agents.multi_agent import execute_multi_agent_workflow

router = APIRouter(prefix="/ai", dependencies=[Depends(verify_service_key)])


@router.get("/health")
def authenticated_health_check():
    return {"status": "ok", "service": "gramaforge-ai-service"}


@router.post("/predict-demand")
def api_predict_demand(req: DemandRequest):
    return predict_demand(req.historical_monthly_orders, req.horizon_months, req.season_factor)


@router.post("/predict-inventory")
def api_predict_inventory(req: InventoryForecastRequest):
    return predict_inventory([m.model_dump() for m in req.materials], req.horizon_days)


@router.post("/optimize-production")
def api_optimize_production(req: OptimizeProductionRequest):
    return optimize_production_tasks(
        [a.model_dump() for a in req.artisans],
        [t.model_dump() for t in req.tasks],
    )


@router.post("/detect-defects")
def api_detect_defects(req: DefectDetectRequest):
    return detect_textile_defects(req.task_id, req.image_url, req.image_base64)


@router.post("/compare-repair")
def api_compare_repair(payload: Dict[str, Any]):
    return compare_pre_post_repair_images(payload.get("pre_image_base64"), payload.get("post_image_base64"))


@router.post("/predict-delivery")
def api_predict_delivery(req: DeliveryPredictRequest):
    return predict_delivery(req.quantity, req.daily_capacity, req.active_backlog_units, req.priority)


@router.post("/recommend-waste-products")
def api_recommend_waste(req: WasteRecommendRequest):
    return recommend_waste_products(req.material_type, req.reusable_kg, req.cluster_skills)


@router.post("/match-clusters")
def api_match_clusters(req: MatchClustersRequest):
    return match_clusters_ortools(
        req.total_quantity,
        req.lead_cluster.model_dump(),
        [p.model_dump() for p in req.partner_clusters],
        req.required_skills,
    )


@router.post("/simulate-production")
def api_simulate_production(req: DigitalTwinRequest):
    return simulate_cluster_des(req.model_dump())


@router.post("/detect-anomalies")
def api_detect_anomalies(req: AnomalyDetectRequest):
    return detect_anomalies(req.records, req.metric_key)


@router.post("/process-voice")
def api_process_voice(req: VoiceProcessRequest):
    return process_multilingual_voice(req.text, req.language, req.role)


@router.post("/agents/execute")
def api_execute_agents(req: AgentsExecuteRequest):
    return execute_multi_agent_workflow(req.cluster_id, req.trigger_event, req.summary_metrics)


@router.post("/recovery/generate")
def api_generate_recovery(payload: Dict[str, Any]):
    return generate_self_healing_plans(
        lost_units=int(payload.get("lost_units", 400)),
        deadline_days=int(payload.get("deadline_days", 10)),
        lead_cluster=payload.get("lead_cluster", {}),
        partner_clusters=payload.get("partner_clusters", []),
        local_spare_units=int(payload.get("local_spare_units", 0)),
        priority=payload.get("priority", "balanced"),
    )


@router.post("/livelihood/allocate")
def api_livelihood_allocate(payload: Dict[str, Any]):
    return fairness_aware_livelihood_allocate(
        payload.get("artisans", []),
        payload.get("tasks", []),
        float(payload.get("fairness_weight", 0.6)),
    )


@router.post("/digital-twin/crisis")
def api_crisis_simulator(payload: Dict[str, Any]):
    return simulate_three_scenario_crisis(payload)


@router.post("/quotations/negotiate")
def api_negotiate_quotations(payload: Dict[str, Any]):
    return negotiate_order_quotations(payload)


@router.post("/circular-marketplace/match")
def api_circular_match(payload: Dict[str, Any]):
    return match_circular_marketplace(payload.get("listing", {}), payload.get("clusters", []))


@router.post("/benchmarks/run")
def api_run_benchmarks(payload: Dict[str, Any]):
    return run_benchmark_comparison(payload.get("scenarios", []))
