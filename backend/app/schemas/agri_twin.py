from typing import List, Dict, Optional, Any
from pydantic import BaseModel, Field


class ZoneStateOut(BaseModel):
    zone_id: str
    row_idx: int
    col_idx: int
    name: str
    geometry: Dict[str, Any]
    soil_type: str
    crop: str
    stage: str
    area_ha: float
    elevation_m: float
    moisture: float
    temp: float
    humidity: float
    nitrogen: float
    phosphorus: float
    potassium: float
    stress_index: float
    theta_wp: float
    theta_fc: float
    theta_crit: float


class FarmGridResponse(BaseModel):
    farm_id: str
    farm_name: str
    district: str
    state: str
    grid_rows: int
    grid_cols: int
    zones: List[ZoneStateOut]
    last_updated: str


class WeatherIngestRequest(BaseModel):
    farm_id: Optional[str] = None
    latitude: float = Field(default=11.0168, ge=-90.0, le=90.0)
    longitude: float = Field(default=76.9558, ge=-180.0, le=180.0)
    past_days: int = Field(default=7, ge=1, le=30)
    forecast_days: int = Field(default=7, ge=1, le=14)


class WeatherDayOut(BaseModel):
    ts: str
    precipitation_mm: float
    et0_mm: float
    tmin_c: float
    tmax_c: float
    humidity_pct: float
    wind_kmh: float
    source: str


class WeatherIngestResponse(BaseModel):
    farm_id: str
    records_stored: int
    cached: bool
    forecast: List[WeatherDayOut]


class SensorReadingIn(BaseModel):
    zone_id: str
    moisture: float = Field(..., ge=0.0, le=0.65)
    temp: float = Field(default=29.0, ge=-10.0, le=60.0)
    humidity: float = Field(default=68.0, ge=0.0, le=100.0)
    nitrogen: float = Field(default=42.0, ge=0.0, le=500.0)
    phosphorus: float = Field(default=18.5, ge=0.0, le=500.0)
    potassium: float = Field(default=145.0, ge=0.0, le=800.0)


class SensorReadingResponse(BaseModel):
    observation_id: str
    zone_id: str
    moisture: float
    stress_index: float
    ts: str


class PredictRequest(BaseModel):
    farm_id: Optional[str] = None
    horizon_days: int = Field(default=3, ge=1, le=14)
    alpha: float = Field(default=0.10, gt=0.0, lt=0.5)  # 1 - alpha = 90% interval


class ZonePredictionOut(BaseModel):
    zone_id: str
    zone_name: str
    physics_moisture: float
    ml_residual: float
    hybrid_moisture: float
    interval_lower: float
    interval_upper: float
    predicted_stress: float
    coverage_target: float


class PredictResponse(BaseModel):
    farm_id: str
    horizon_days: int
    coverage_target: float
    model_metrics: Dict[str, float]
    predictions: List[ZonePredictionOut]


class ScenarioInput(BaseModel):
    farm_id: Optional[str] = None
    name: str = "Custom Scenario"
    horizon_days: int = Field(default=7, ge=1, le=21)
    irrigation_delay_days: int = Field(default=0, ge=0, le=10)
    irrigation_mm_per_event: float = Field(default=28.0, ge=0.0, le=120.0)
    irrigation_interval_days: int = Field(default=3, ge=1, le=14)
    zone_irrigation_overrides: Optional[Dict[str, float]] = None
    rainfall_multiplier: float = Field(default=1.0, ge=0.0, le=3.0)
    fertilizer_n_kg_ha: float = Field(default=0.0, ge=0.0, le=150.0)
    crop_override: Optional[str] = None


class ZoneTrajectoryPoint(BaseModel):
    day: int
    moisture: float
    stress_index: float
    et_c_mm: float
    irrigation_mm: float
    precipitation_mm: float


class ZoneSimulationSummary(BaseModel):
    zone_id: str
    zone_name: str
    initial_moisture: float
    final_moisture: float
    mean_stress: float
    max_stress: float
    total_irrigation_mm: float
    estimated_loss_inr_ha: float
    trajectory: List[ZoneTrajectoryPoint]


class SimulateResponse(BaseModel):
    scenario_id: str
    scenario_name: str
    horizon_days: int
    mean_final_moisture: float
    mean_stress: float
    total_water_mm: float
    expected_loss_inr_ha: float
    zones: List[ZoneSimulationSummary]


class RiskRequest(BaseModel):
    scenario: ScenarioInput
    n_monte_carlo: int = Field(default=1000, ge=20, le=5000)
    alpha: float = Field(default=0.90, ge=0.5, le=0.99)
    seed: int = Field(default=42)


class RiskResponse(BaseModel):
    scenario_name: str
    n_monte_carlo: int
    alpha: float
    expected_loss_inr_ha: float
    cvar_loss_inr_ha: float
    var_loss_inr_ha: float
    crop_failure_prob: float
    loss_distribution: List[float]


class OptimizeRequest(BaseModel):
    farm_id: Optional[str] = None
    horizon_days: int = Field(default=7, ge=1, le=21)
    water_budget_mm: float = Field(default=60.0, ge=0.0, le=250.0)
    max_zone_irrigation_mm: float = Field(default=80.0, ge=10.0, le=150.0)
    lambda_cvar: float = Field(default=0.5, ge=0.0, le=5.0)
    mu_water: float = Field(default=15.0, ge=0.0, le=200.0)
    alpha: float = Field(default=0.90, ge=0.5, le=0.99)
    rainfall_multiplier: float = Field(default=1.0, ge=0.0, le=3.0)
    n_monte_carlo: int = Field(default=1000, ge=20, le=5000)
    seed: int = Field(default=42)
    baseline_scenario: Optional[ScenarioInput] = None


class InterventionCandidateOut(BaseModel):
    name: str
    description: str
    irrigation_delay_days: int
    irrigation_mm_per_event: float
    zone_irrigation_plan: Dict[str, float]
    expected_loss_inr_ha: float
    cvar_loss_inr_ha: float
    interval_90_lower: float
    interval_90_upper: float
    crop_failure_prob: float
    water_used_mm: float
    objective_score: float


class DriverOut(BaseModel):
    feature: str
    importance: float
    direction: str
    detail: str


class OptimizeResponse(BaseModel):
    farm_id: str
    best_intervention: InterventionCandidateOut
    candidates: List[InterventionCandidateOut]
    ev_only_intervention_name: str
    water_saved_vs_baseline_mm: float
    drivers: List[DriverOut]
    explanation: str
