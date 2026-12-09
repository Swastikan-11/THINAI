import datetime
import uuid
from typing import Dict, Any, List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.agri_params import get_soil_params, get_crop_stage_params, compute_theta_crit, UNIFIED_CROP_CATALOG
from app.core.security import get_current_user_claims
from app.db.session import get_db
from app.models.agri_twin import (
    AgriZone, AgriObservation, AgriWeather,
    AgriScenario, AgriSimulationRun, AgriRecommendation
)
from app.schemas.agri_twin import (
    FarmGridResponse, ZoneStateOut,
    WeatherIngestRequest, WeatherIngestResponse, WeatherDayOut,
    SensorReadingIn, SensorReadingResponse,
    PredictRequest, PredictResponse, ZonePredictionOut,
    ScenarioInput, SimulateResponse,
    RiskRequest, RiskResponse,
    OptimizeRequest, OptimizeResponse,
)
from app.services.agri_water_balance import (
    ensure_demo_farm_seeded,
    fetch_and_store_open_meteo,
    compute_stress_index,
)
from app.services.agri_ml_service import get_hybrid_predictor
from app.services.agri_risk_optimizer import (
    simulate_farm_scenario,
    evaluate_scenario_risk,
    optimize_farm_interventions,
)

router = APIRouter()


def _load_zones_state(db: Session, farm_id: str) -> List[Dict[str, Any]]:
    zones = (
        db.query(AgriZone)
        .filter(AgriZone.farm_id == farm_id)
        .order_by(AgriZone.row_idx.asc(), AgriZone.col_idx.asc())
        .all()
    )
    out: List[Dict[str, Any]] = []
    for z in zones:
        latest_obs = (
            db.query(AgriObservation)
            .filter(AgriObservation.zone_id == z.id)
            .order_by(AgriObservation.ts.desc())
            .first()
        )
        soil_p = get_soil_params(z.soil_type)
        crop_p = get_crop_stage_params(z.crop, z.stage)
        theta_wp = soil_p["theta_wp"]
        theta_fc = soil_p["theta_fc"]
        theta_crit = compute_theta_crit(theta_wp, theta_fc, crop_p["mad"])
        moisture = latest_obs.moisture if latest_obs else round(0.5 * (theta_wp + theta_fc), 4)
        stress = (
            latest_obs.stress_index
            if latest_obs
            else compute_stress_index(moisture, z.soil_type, z.crop, z.stage)
        )

        out.append({
            "zone_id": z.id,
            "row_idx": z.row_idx,
            "col_idx": z.col_idx,
            "name": z.name,
            "geometry": z.geometry,
            "soil_type": z.soil_type,
            "crop": z.crop,
            "stage": z.stage,
            "area_ha": z.area_ha,
            "elevation_m": z.elevation_m,
            "moisture": round(float(moisture), 4),
            "temp": round(float(latest_obs.temp if latest_obs else 29.5), 2),
            "humidity": round(float(latest_obs.humidity if latest_obs else 68.0), 1),
            "nitrogen": round(float(latest_obs.nitrogen if latest_obs else 42.0), 1),
            "phosphorus": round(float(latest_obs.phosphorus if latest_obs else 18.5), 1),
            "potassium": round(float(latest_obs.potassium if latest_obs else 145.0), 1),
            "stress_index": round(float(stress), 4),
            "theta_wp": theta_wp,
            "theta_fc": theta_fc,
            "theta_crit": round(theta_crit, 4),
        })
    return out


def _load_weather_dicts(db: Session, farm_id: str) -> List[Dict[str, float]]:
    rows = (
        db.query(AgriWeather)
        .filter(AgriWeather.farm_id == farm_id)
        .order_by(AgriWeather.ts.asc())
        .all()
    )
    # Prefer future/recent rows
    if len(rows) > 7:
        rows = rows[-14:]
    return [
        {
            "ts": r.ts.strftime("%Y-%m-%d"),
            "precipitation_mm": float(r.precipitation_mm),
            "et0_mm": float(r.et0_mm),
            "tmin_c": float(r.tmin_c),
            "tmax_c": float(r.tmax_c),
            "humidity_pct": float(r.humidity_pct),
            "wind_kmh": float(r.wind_kmh),
            "source": r.source,
        }
        for r in rows
    ]


@router.get("/farm", response_model=FarmGridResponse)
def get_agri_farm(
    db: Session = Depends(get_db),
    claims: dict = Depends(get_current_user_claims),
):
    farm = ensure_demo_farm_seeded(db, user_id=claims.get("uid", "dev-farmer-test-uid"))
    zones_state = _load_zones_state(db, farm.id)
    max_r = max((z["row_idx"] for z in zones_state), default=3) + 1
    max_c = max((z["col_idx"] for z in zones_state), default=3) + 1

    return FarmGridResponse(
        farm_id=farm.id,
        farm_name=farm.name,
        district=farm.district,
        state=farm.state,
        grid_rows=max_r,
        grid_cols=max_c,
        zones=[ZoneStateOut(**z) for z in zones_state],
        last_updated=datetime.datetime.utcnow().isoformat() + "Z",
    )


@router.post("/ingest/weather", response_model=WeatherIngestResponse)
async def ingest_weather(
    req: WeatherIngestRequest,
    db: Session = Depends(get_db),
    claims: dict = Depends(get_current_user_claims),
):
    farm = ensure_demo_farm_seeded(db, user_id=claims.get("uid", "dev-farmer-test-uid"))
    farm_id = req.farm_id or farm.id
    records, is_cached = await fetch_and_store_open_meteo(
        db=db,
        farm_id=farm_id,
        latitude=req.latitude,
        longitude=req.longitude,
        past_days=req.past_days,
        forecast_days=req.forecast_days,
    )
    return WeatherIngestResponse(
        farm_id=farm_id,
        records_stored=len(records),
        cached=is_cached,
        forecast=[
            WeatherDayOut(
                ts=r.ts.strftime("%Y-%m-%d"),
                precipitation_mm=r.precipitation_mm,
                et0_mm=r.et0_mm,
                tmin_c=r.tmin_c,
                tmax_c=r.tmax_c,
                humidity_pct=r.humidity_pct,
                wind_kmh=r.wind_kmh,
                source=r.source,
            )
            for r in records
        ],
    )


@router.post("/sensors/readings", response_model=SensorReadingResponse)
def ingest_sensor_reading(
    req: SensorReadingIn,
    db: Session = Depends(get_db),
    claims: dict = Depends(get_current_user_claims),
):
    ensure_demo_farm_seeded(db, user_id=claims.get("uid", "dev-farmer-test-uid"))
    zone = db.query(AgriZone).filter(AgriZone.id == req.zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail=f"Zone '{req.zone_id}' not found")

    stress = compute_stress_index(req.moisture, zone.soil_type, zone.crop, zone.stage)
    now = datetime.datetime.utcnow()
    obs = AgriObservation(
        id=f"obs-{uuid.uuid4().hex[:10]}",
        zone_id=zone.id,
        ts=now,
        moisture=req.moisture,
        temp=req.temp,
        humidity=req.humidity,
        nitrogen=req.nitrogen,
        phosphorus=req.phosphorus,
        potassium=req.potassium,
        stress_index=stress,
        source="sensor",
    )
    db.add(obs)
    db.commit()
    return SensorReadingResponse(
        observation_id=obs.id,
        zone_id=zone.id,
        moisture=obs.moisture,
        stress_index=obs.stress_index,
        ts=now.isoformat() + "Z",
    )


@router.post("/predict", response_model=PredictResponse)
def predict_zones(
    req: PredictRequest,
    db: Session = Depends(get_db),
    claims: dict = Depends(get_current_user_claims),
):
    farm = ensure_demo_farm_seeded(db, user_id=claims.get("uid", "dev-farmer-test-uid"))
    farm_id = req.farm_id or farm.id
    zones_state = _load_zones_state(db, farm_id)
    wx_days = _load_weather_dicts(db, farm_id)[-req.horizon_days:]

    conf_level = round(1.0 - req.alpha, 2)
    predictor = get_hybrid_predictor(confidence_level=conf_level)
    preds: List[ZonePredictionOut] = []

    for z in zones_state:
        res = predictor.predict_zone(
            theta_t=z["moisture"],
            soil_type=z["soil_type"],
            crop=z["crop"],
            stage=z["stage"],
            nitrogen=z["nitrogen"],
            weather_days=wx_days,
        )
        preds.append(ZonePredictionOut(
            zone_id=z["zone_id"],
            zone_name=z["name"],
            coverage_target=conf_level,
            **res,
        ))

    return PredictResponse(
        farm_id=farm_id,
        horizon_days=req.horizon_days,
        coverage_target=conf_level,
        model_metrics=predictor.metrics,
        predictions=preds,
    )


@router.post("/simulate", response_model=SimulateResponse)
def simulate_scenario(
    req: ScenarioInput,
    db: Session = Depends(get_db),
    claims: dict = Depends(get_current_user_claims),
):
    farm = ensure_demo_farm_seeded(db, user_id=claims.get("uid", "dev-farmer-test-uid"))
    farm_id = req.farm_id or farm.id
    zones_state = _load_zones_state(db, farm_id)
    wx_days = _load_weather_dicts(db, farm_id)
    # Repeat weather if horizon exceeds available rows
    while len(wx_days) < req.horizon_days:
        wx_days = wx_days + wx_days

    sim = simulate_farm_scenario(
        zones_state=zones_state,
        weather_days=wx_days,
        horizon_days=req.horizon_days,
        irrigation_delay_days=req.irrigation_delay_days,
        irrigation_mm_per_event=req.irrigation_mm_per_event,
        irrigation_interval_days=req.irrigation_interval_days,
        zone_irrigation_overrides=req.zone_irrigation_overrides,
        rainfall_multiplier=req.rainfall_multiplier,
        fertilizer_n_kg_ha=req.fertilizer_n_kg_ha,
        crop_override=req.crop_override,
    )

    scen_id = f"scen-{uuid.uuid4().hex[:8]}"
    db_scen = AgriScenario(
        id=scen_id,
        farm_id=farm_id,
        name=req.name,
        params_json=req.model_dump(),
    )
    db.add(db_scen)
    db_run = AgriSimulationRun(
        id=f"run-{uuid.uuid4().hex[:8]}",
        scenario_id=scen_id,
        farm_id=farm_id,
        horizon_days=req.horizon_days,
        trajectories_json={"mean_stress": sim["mean_stress"], "mean_final_moisture": sim["mean_final_moisture"]},
        expected_loss=sim["expected_loss_inr_ha"],
        water_used_mm=sim["total_water_mm"],
    )
    db.add(db_run)
    db.commit()

    return SimulateResponse(
        scenario_id=scen_id,
        scenario_name=req.name,
        horizon_days=req.horizon_days,
        **sim,
    )


@router.post("/risk", response_model=RiskResponse)
def risk_assessment(
    req: RiskRequest,
    db: Session = Depends(get_db),
    claims: dict = Depends(get_current_user_claims),
):
    farm = ensure_demo_farm_seeded(db, user_id=claims.get("uid", "dev-farmer-test-uid"))
    farm_id = req.scenario.farm_id or farm.id
    zones_state = _load_zones_state(db, farm_id)
    wx_days = _load_weather_dicts(db, farm_id)
    while len(wx_days) < req.scenario.horizon_days:
        wx_days = wx_days + wx_days

    risk = evaluate_scenario_risk(
        zones_state=zones_state,
        weather_days=wx_days,
        horizon_days=req.scenario.horizon_days,
        irrigation_delay_days=req.scenario.irrigation_delay_days,
        irrigation_mm_per_event=req.scenario.irrigation_mm_per_event,
        irrigation_interval_days=req.scenario.irrigation_interval_days,
        zone_irrigation_overrides=req.scenario.zone_irrigation_overrides,
        rainfall_multiplier=req.scenario.rainfall_multiplier,
        fertilizer_n_kg_ha=req.scenario.fertilizer_n_kg_ha,
        crop_override=req.scenario.crop_override,
        n_monte_carlo=req.n_monte_carlo,
        alpha=req.alpha,
        seed=req.seed,
    )
    return RiskResponse(
        scenario_name=req.scenario.name,
        n_monte_carlo=req.n_monte_carlo,
        alpha=req.alpha,
        expected_loss_inr_ha=risk["expected_loss_inr_ha"],
        cvar_loss_inr_ha=risk["cvar_loss_inr_ha"],
        var_loss_inr_ha=risk["var_loss_inr_ha"],
        crop_failure_prob=risk["crop_failure_prob"],
        loss_distribution=risk["loss_distribution"],
    )


@router.post("/optimize", response_model=OptimizeResponse)
def optimize_interventions(
    req: OptimizeRequest,
    db: Session = Depends(get_db),
    claims: dict = Depends(get_current_user_claims),
):
    farm = ensure_demo_farm_seeded(db, user_id=claims.get("uid", "dev-farmer-test-uid"))
    farm_id = req.farm_id or farm.id
    zones_state = _load_zones_state(db, farm_id)
    wx_days = _load_weather_dicts(db, farm_id)
    while len(wx_days) < req.horizon_days:
        wx_days = wx_days + wx_days

    base_delay = req.baseline_scenario.irrigation_delay_days if req.baseline_scenario else 0
    base_mm = req.baseline_scenario.irrigation_mm_per_event if req.baseline_scenario else 28.0

    res = optimize_farm_interventions(
        zones_state=zones_state,
        weather_days=wx_days,
        horizon_days=req.horizon_days,
        water_budget_mm=req.water_budget_mm,
        max_zone_irrigation_mm=req.max_zone_irrigation_mm,
        lambda_cvar=req.lambda_cvar,
        mu_water=req.mu_water,
        alpha=req.alpha,
        rainfall_multiplier=req.rainfall_multiplier,
        n_monte_carlo=req.n_monte_carlo,
        baseline_delay_days=base_delay,
        baseline_mm_per_event=base_mm,
    )

    rec = AgriRecommendation(
        id=f"rec-{uuid.uuid4().hex[:8]}",
        farm_id=farm_id,
        best_intervention=res["best_intervention"]["name"],
        objective_score=res["best_intervention"]["objective_score"],
        expected_loss=res["best_intervention"]["expected_loss_inr_ha"],
        cvar_loss=res["best_intervention"]["cvar_loss_inr_ha"],
        water_used_mm=res["best_intervention"]["water_used_mm"],
        explanation=res["explanation"],
        drivers_json=res["drivers"],
    )
    db.add(rec)
    db.commit()

    return OptimizeResponse(farm_id=farm_id, **res)


@router.get("/crops")
def list_unified_crops():
    """Return the unified THINAI crop catalog (68 crops with FAO-56 Kc, Zr, MAD, and 3D metadata)."""
    return {"count": len(UNIFIED_CROP_CATALOG), "crops": UNIFIED_CROP_CATALOG}
