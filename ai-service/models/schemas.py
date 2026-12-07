import os
from hmac import compare_digest
from fastapi import Header, HTTPException
from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional

def verify_service_key(x_ai_service_key: Optional[str] = Header(default=None)):
    expected_key = os.getenv("AI_SERVICE_API_KEY", "").strip()
    if not expected_key:
        raise HTTPException(status_code=503, detail="AI service authentication is not configured")
    if not x_ai_service_key or not compare_digest(x_ai_service_key.encode(), expected_key.encode()):
        raise HTTPException(status_code=401, detail="Invalid or missing X-AI-Service-Key")


class DemandRequest(BaseModel):
    historical_monthly_orders: List[int] = Field(default=[120, 145, 160, 180, 175, 210])
    horizon_months: int = Field(default=3, ge=1, le=12)
    season_factor: float = Field(default=1.1, ge=0.5, le=2.5)


class MaterialForecastInput(BaseModel):
    material_id: str
    name: str
    current_stock: float
    reserved_stock: float = 0.0
    minimum_threshold: float = 50.0
    avg_daily_consumption: float = 10.0


class InventoryForecastRequest(BaseModel):
    materials: List[MaterialForecastInput]
    horizon_days: int = Field(default=14, ge=1, le=90)


class ArtisanInput(BaseModel):
    artisan_id: str
    name: str
    skills: List[str] = Field(default_factory=list)
    daily_capacity: int = 10
    max_hours: int = 8
    quality_score: float = 95.0


class TaskInput(BaseModel):
    task_id: str
    title: str
    required_skill: str = "Handloom Weaving"
    remaining_units: int = 10
    estimated_hours: float = 8.0
    priority: str = "medium"
    deadline_days: int = 7


class OptimizeProductionRequest(BaseModel):
    artisans: List[ArtisanInput]
    tasks: List[TaskInput]


class DefectDetectRequest(BaseModel):
    task_id: str
    image_url: Optional[str] = None
    image_base64: Optional[str] = None


class DeliveryPredictRequest(BaseModel):
    quantity: int = Field(ge=1)
    daily_capacity: int = Field(ge=1)
    active_backlog_units: int = Field(default=0, ge=0)
    priority: str = "medium"


class WasteRecommendRequest(BaseModel):
    material_type: str
    reusable_kg: float = Field(ge=0)
    cluster_skills: List[str] = Field(default_factory=list)


class ClusterCandidate(BaseModel):
    cluster_id: str
    name: str
    village: str = ""
    lat: float
    lng: float
    available_capacity: int
    cost_per_unit: float
    quality_rating: float = 4.5
    specialties: List[str] = Field(default_factory=list)


class MatchClustersRequest(BaseModel):
    order_id: str
    product_name: str
    total_quantity: int = Field(ge=1)
    required_skills: List[str] = Field(default_factory=list)
    lead_cluster: ClusterCandidate
    partner_clusters: List[ClusterCandidate] = Field(default_factory=list)


class DigitalTwinRequest(BaseModel):
    artisan_count: int = Field(ge=1, default=10)
    demand_units: int = Field(ge=1, default=500)
    available_material_units: int = Field(ge=0, default=600)
    daily_capacity_per_artisan: int = Field(ge=1, default=10)
    machine_availability_percent: float = Field(ge=10, le=100, default=95.0)
    artisan_absence_rate_percent: float = Field(ge=0, le=80, default=5.0)
    delay_probability_percent: float = Field(ge=0, le=80, default=5.0)
    material_shortage_units: int = Field(ge=0, default=0)
    defect_rate_percent: float = Field(ge=0, le=50, default=3.0)
    delivery_deadline_days: int = Field(ge=1, default=10)


class AnomalyDetectRequest(BaseModel):
    records: List[Dict[str, Any]] = Field(default_factory=list)
    metric_key: str = "amount"


class VoiceProcessRequest(BaseModel):
    text: str = ""
    language: str = "auto"
    role: str = "artisan"


class AgentsExecuteRequest(BaseModel):
    cluster_id: str = "all"
    trigger_event: str = "manual_orchestration"
    summary_metrics: Dict[str, Any] = Field(default_factory=dict)
