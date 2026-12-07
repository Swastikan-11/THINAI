"""
Evaluation Script for THINAI Risk-Aware Spatial Digital Twin (IEEE-Style Benchmark).

Outputs:
1. Zone-level Moisture Prediction: Physics-Only vs. Hybrid (Physics + ML Residual)
   - RMSE, MAE, and MAPIE 90% Split-Conformal Empirical Coverage.
2. Strategy Comparison across 100 Monte Carlo Weather Rollouts:
   - Fixed Schedule (28mm / 3 days)
   - Threshold-Based Irrigation (irrigate when theta < theta_crit)
   - Expected-Value Only Optimizer (lambda=0, mu=0)
   - Risk-Aware Spatial Optimizer (lambda=0.8, mu=20, alpha=0.90)
   Metrics: Expected Loss (INR/ha), CVaR@90%, Regret vs. Best, Water Used (mm), Water Saved (%).

Run from `backend/`:
    python -m app.ml.evaluate_agri_twin
"""

import json
import numpy as np

from app.core.agri_params import get_soil_params, get_crop_stage_params, compute_theta_crit
from app.services.agri_ml_service import get_hybrid_predictor
from app.services.agri_water_balance import step_water_balance
from app.services.agri_risk_optimizer import (
    compute_cvar,
    evaluate_scenario_risk,
    optimize_farm_interventions,
    simulate_zone_horizon,
)


def build_benchmark_zones():
    soils = ["Clay Loam", "Clay Loam", "Alluvial", "Sandy Loam"]
    zones = []
    for r in range(4):
        for c in range(4):
            soil_type = soils[(r + c) % len(soils)]
            sp = get_soil_params(soil_type)
            grad = 0.05 * (1.0 - (r + c) / 6.0)
            m = round(min(sp["theta_fc"], max(sp["theta_wp"] + 0.02, sp["theta_wp"] + 0.06 + grad)), 4)
            zones.append({
                "zone_id": f"zone-{r}-{c}",
                "name": f"Zone R{r+1}-C{c+1}",
                "soil_type": soil_type,
                "crop": "Paddy (Rice)",
                "stage": "Tillering Stage",
                "moisture": m,
            })
    return zones


def eval_threshold_strategy(zones, weather_days, n_mc=100, alpha=0.90):
    rng = np.random.default_rng(77)
    losses = []
    waters = []
    for _ in range(n_mc):
        rain_shock = float(max(0.2, rng.lognormal(mean=-0.05, sigma=0.42)))
        et0_shock = float(max(0.7, rng.normal(loc=1.0, scale=0.14)))
        z_losses = []
        z_waters = []
        for z in zones:
            sp = get_soil_params(z["soil_type"])
            cp = get_crop_stage_params(z["crop"], z["stage"])
            theta_crit = compute_theta_crit(sp["theta_wp"], sp["theta_fc"], cp["mad"])
            theta = z["moisture"]
            sched = []
            for w in weather_days:
                irrig = 24.0 if theta < theta_crit else 0.0
                sched.append(irrig)
                theta, _ = step_water_balance(
                    theta, w["precipitation_mm"] * rain_shock, irrig, w["et0_mm"] * et0_shock,
                    z["soil_type"], z["crop"], z["stage"]
                )
            sim = simulate_zone_horizon(
                z["moisture"], z["soil_type"], z["crop"], z["stage"],
                [{**w, "precipitation_mm": w["precipitation_mm"] * rain_shock, "et0_mm": w["et0_mm"] * et0_shock} for w in weather_days],
                sched,
            )
            z_losses.append(sim["estimated_loss_inr_ha"])
            z_waters.append(sim["total_irrigation_mm"])
        losses.append(float(np.mean(z_losses)))
        waters.append(float(np.mean(z_waters)))

    losses_arr = np.array(losses)
    _, cvar_val = compute_cvar(losses_arr, alpha=alpha)
    return {
        "name": "Threshold-Based Irrigation",
        "expected_loss_inr_ha": round(float(np.mean(losses_arr)), 2),
        "cvar_loss_inr_ha": cvar_val,
        "water_used_mm": round(float(np.mean(waters)), 2),
    }


def main():
    predictor = get_hybrid_predictor(confidence_level=0.90)
    zones = build_benchmark_zones()
    wx_days = [
        {"precipitation_mm": 6.0 if d == 3 else 0.0, "et0_mm": 4.9 + 0.4 * np.sin(d), "tmin_c": 22.5, "tmax_c": 33.0, "humidity_pct": 64.0}
        for d in range(7)
    ]

    opt = optimize_farm_interventions(
        zones_state=zones,
        weather_days=wx_days,
        horizon_days=7,
        water_budget_mm=60.0,
        max_zone_irrigation_mm=80.0,
        lambda_cvar=0.8,
        mu_water=20.0,
        alpha=0.90,
        n_monte_carlo=100,
    )
    thresh = eval_threshold_strategy(zones, wx_days, n_mc=100, alpha=0.90)

    cands = {c["name"]: c for c in opt["candidates"]}
    fixed = cands["Baseline Fixed Schedule"]
    ev_only = cands["Expected-Value Only Allocation"]
    risk_aware = cands["Risk-Aware Zone Allocation (CVaR)"]

    strategies = [fixed, thresh, ev_only, risk_aware]
    min_loss = min(s["expected_loss_inr_ha"] for s in strategies)
    base_water = max(1e-6, fixed["water_used_mm"])

    report = {
        "prediction_metrics": predictor.metrics,
        "strategies": [
            {
                "name": s["name"],
                "expected_loss_inr_ha": s["expected_loss_inr_ha"],
                "cvar_90_inr_ha": s["cvar_loss_inr_ha"],
                "regret_inr_ha": round(s["expected_loss_inr_ha"] - min_loss, 2),
                "water_used_mm": s["water_used_mm"],
                "water_saved_vs_fixed_pct": round((1.0 - s["water_used_mm"] / base_water) * 100.0, 2),
            }
            for s in strategies
        ],
    }
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
