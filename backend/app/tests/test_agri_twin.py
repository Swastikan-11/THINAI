import numpy as np
from fastapi.testclient import TestClient

from app.main import app
from app.db.base import init_db
from app.services.agri_water_balance import step_water_balance, compute_stress_index
from app.services.agri_risk_optimizer import compute_cvar, optimize_farm_interventions
from app.services.agri_ml_service import get_hybrid_predictor
from app.core.agri_params import get_soil_params


init_db()
client = TestClient(app)


def test_water_balance_clamping_and_stress():
    soil = get_soil_params("Clay Loam")
    # Extreme drought: should clamp at wilting point and produce stress = 1.0
    theta_dry, info_dry = step_water_balance(
        theta_t=soil["theta_wp"] + 0.005,
        precip_mm=0.0,
        irrigation_mm=0.0,
        et0_mm=8.0,
        soil_type="Clay Loam",
        crop="Paddy (Rice)",
        stage="Tillering Stage",
    )
    assert soil["theta_wp"] <= theta_dry <= soil["theta_fc"]
    assert abs(theta_dry - soil["theta_wp"]) < 1e-6
    assert info_dry["stress_index"] == 1.0

    # Heavy rainfall + irrigation exceeding 100mm bund height: should clamp at field capacity and produce bund overflow
    theta_wet, info_wet = step_water_balance(
        theta_t=soil["theta_fc"] - 0.01,
        precip_mm=100.0,
        irrigation_mm=50.0,
        et0_mm=2.0,
        soil_type="Clay Loam",
        crop="Paddy (Rice)",
        stage="Tillering Stage",
    )
    assert soil["theta_wp"] <= theta_wet <= soil["theta_fc"]
    assert info_wet["stress_index"] == 0.0
    assert info_wet["deep_percolation_mm"] > 0.0
    assert info_wet["runoff_mm"] > 0.0


def test_cvar_monotonicity_and_tail():
    losses = np.array([100.0, 200.0, 300.0, 400.0, 500.0, 600.0, 700.0, 800.0, 900.0, 5000.0])
    var_90, cvar_90 = compute_cvar(losses, alpha=0.90)
    var_50, cvar_50 = compute_cvar(losses, alpha=0.50)
    assert cvar_90 >= var_90
    assert cvar_90 > cvar_50
    assert cvar_90 >= 4000.0


def test_hybrid_ml_conformal_intervals():
    predictor = get_hybrid_predictor(confidence_level=0.90)
    assert predictor.metrics["empirical_coverage"] >= 0.80
    assert predictor.metrics["hybrid_rmse"] <= predictor.metrics["physics_rmse"] + 0.005


def test_risk_aware_optimizer_respects_budget_and_differs_from_ev():
    zones = [
        {
            "zone_id": f"z-{i}",
            "name": f"Zone {i}",
            "soil_type": "Clay Loam",
            "crop": "Paddy (Rice)",
            "stage": "Tillering Stage",
            "moisture": 0.21 + 0.015 * (i % 4),
        }
        for i in range(4)
    ]
    wx = [{"precipitation_mm": 0.0, "et0_mm": 5.2, "tmin_c": 23.0, "tmax_c": 34.0, "humidity_pct": 60.0} for _ in range(7)]
    res = optimize_farm_interventions(
        zones_state=zones,
        weather_days=wx,
        horizon_days=7,
        water_budget_mm=50.0,
        max_zone_irrigation_mm=70.0,
        lambda_cvar=1.2,
        mu_water=40.0,
        alpha=0.90,
        n_monte_carlo=40,
    )
    best = res["best_intervention"]
    assert best["water_used_mm"] <= 50.5
    assert len(res["drivers"]) >= 2
    assert "CVaR" in res["explanation"]
    # Risk-aware and EV-only candidate plans must both be present and distinct
    cands = {c["name"]: c for c in res["candidates"]}
    assert "Risk-Aware Zone Allocation (CVaR)" in cands
    assert "Expected-Value Only Allocation" in cands
    assert (
        cands["Risk-Aware Zone Allocation (CVaR)"]["water_used_mm"]
        != cands["Expected-Value Only Allocation"]["water_used_mm"]
        or cands["Risk-Aware Zone Allocation (CVaR)"]["objective_score"]
        != cands["Expected-Value Only Allocation"]["objective_score"]
    )


def test_agri_twin_api_endpoints_end_to_end():
    r_farm = client.get("/api/v1/agri/farm")
    assert r_farm.status_code == 200
    farm_data = r_farm.json()
    assert len(farm_data["zones"]) == 16

    r_pred = client.post("/api/v1/agri/predict", json={"horizon_days": 3, "alpha": 0.10})
    assert r_pred.status_code == 200
    assert len(r_pred.json()["predictions"]) == 16

    r_sim = client.post("/api/v1/agri/simulate", json={
        "name": "Delay Irrigation 2 Days",
        "horizon_days": 7,
        "irrigation_delay_days": 2,
        "irrigation_mm_per_event": 28.0,
        "rainfall_multiplier": 1.0,
    })
    assert r_sim.status_code == 200
    assert r_sim.json()["horizon_days"] == 7

    r_risk = client.post("/api/v1/agri/risk", json={
        "scenario": {"name": "Delay 2d", "horizon_days": 7, "irrigation_delay_days": 2},
        "n_monte_carlo": 40,
        "alpha": 0.90,
    })
    assert r_risk.status_code == 200
    assert r_risk.json()["cvar_loss_inr_ha"] >= r_risk.json()["expected_loss_inr_ha"]

    r_opt = client.post("/api/v1/agri/optimize", json={
        "horizon_days": 7,
        "water_budget_mm": 60.0,
        "lambda_cvar": 0.5,
        "mu_water": 15.0,
        "alpha": 0.90,
        "n_monte_carlo": 40,
    })
    assert r_opt.status_code == 200
    assert "best_intervention" in r_opt.json()

    r_sens = client.post("/api/v1/agri/sensors/readings", json={
        "zone_id": "zone-0-0",
        "moisture": 0.27,
        "temp": 28.5,
    })
    assert r_sens.status_code == 200
    assert r_sens.json()["zone_id"] == "zone-0-0"


def test_optimize_contract_1000_mc_matches_ts_client():
    """Contract test: payload matching agriTwinService.ts (n_monte_carlo=1000, seed=42) must return 200, not 422."""
    payload = {
        "horizon_days": 7,
        "water_budget_mm": 60.0,
        "lambda_cvar": 0.5,
        "mu_water": 15.0,
        "alpha": 0.9,
        "rainfall_multiplier": 1.0,
        "n_monte_carlo": 1000,
        "seed": 42,
        "baseline_scenario": {
            "name": "Farmer Current Plan",
            "horizon_days": 7,
            "irrigation_delay_days": 0,
            "irrigation_mm_per_event": 28.0,
            "irrigation_interval_days": 3,
            "rainfall_multiplier": 1.0,
            "fertilizer_n_kg_ha": 0.0,
        },
    }
    r = client.post("/api/v1/agri/optimize", json=payload)
    assert r.status_code == 200
    data = r.json()
    for key in [
        "farm_id",
        "best_intervention",
        "candidates",
        "ev_only_intervention_name",
        "water_saved_vs_baseline_mm",
        "drivers",
        "explanation",
    ]:
        assert key in data
