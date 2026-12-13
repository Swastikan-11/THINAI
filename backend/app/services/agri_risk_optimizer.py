"""
Counterfactual Simulation, Monte Carlo Risk (CVaR), and Multi-Objective Optimizer.
"""

from typing import Dict, Any, List, Optional, Tuple
import numpy as np
from scipy.optimize import minimize

from app.core.agri_params import get_crop_stage_params, get_soil_params
from app.services.agri_water_balance import step_water_balance, compute_stress_index


def compute_cvar(losses: np.ndarray, alpha: float = 0.90) -> Tuple[float, float]:
    """
    Computes VaR_alpha and CVaR_alpha using Rockafellar-Uryasev formulation:
      CVaR_alpha(L) = min_t { t + (1 / (1 - alpha)) * E[(L - t)+] }
    """
    if len(losses) == 0:
        return 0.0, 0.0
    sorted_l = np.sort(losses)
    var_val = float(np.quantile(sorted_l, alpha))
    tail = np.maximum(0.0, sorted_l - var_val)
    cvar_val = float(var_val + np.mean(tail) / max(1e-6, 1.0 - alpha))
    return round(var_val, 2), round(cvar_val, 2)


def _zone_daily_schedule(
    horizon_days: int,
    delay_days: int,
    interval_days: int,
    mm_per_event: float,
    zone_override_total_mm: Optional[float] = None,
) -> List[float]:
    sched = [0.0] * horizon_days
    if zone_override_total_mm is not None:
        # Split optimized water across 2 events (day delay and day delay+3) to avoid single-day percolation loss
        first_day = min(horizon_days - 1, max(0, delay_days))
        second_day = min(horizon_days - 1, first_day + max(1, interval_days))
        if second_day != first_day:
            sched[first_day] = round(float(zone_override_total_mm) * 0.55, 2)
            sched[second_day] = round(float(zone_override_total_mm) * 0.45, 2)
        else:
            sched[first_day] = float(zone_override_total_mm)
        return sched

    for d in range(delay_days, horizon_days, max(1, interval_days)):
        sched[d] = float(mm_per_event)
    return sched


def simulate_zone_horizon(
    init_moisture: float,
    soil_type: str,
    crop: str,
    stage: str,
    weather_days: List[Dict[str, float]],
    irrigation_schedule: List[float],
    rainfall_multiplier: float = 1.0,
    fertilizer_n_kg_ha: float = 0.0,
) -> Dict[str, Any]:
    theta = float(init_moisture)
    crop_p = get_crop_stage_params(crop, stage)
    trajectory = []
    stresses = []

    for day_idx, wx in enumerate(weather_days):
        precip = float(wx.get("precipitation_mm", 0.0)) * rainfall_multiplier
        et0 = float(wx.get("et0_mm", 4.5))
        irrig = irrigation_schedule[day_idx] if day_idx < len(irrigation_schedule) else 0.0

        theta, info = step_water_balance(theta, precip, irrig, et0, soil_type, crop, stage)
        # Small nitrogen stress mitigation bonus if moderate fertilizer applied
        fert_relief = min(0.04, 0.0005 * fertilizer_n_kg_ha)
        stress = round(max(0.0, info["stress_index"] - fert_relief), 4)
        stresses.append(stress)

        trajectory.append({
            "day": day_idx + 1,
            "moisture": round(theta, 4),
            "stress_index": stress,
            "et_c_mm": info["et_c_mm"],
            "irrigation_mm": round(irrig, 2),
            "precipitation_mm": round(precip, 2),
        })

    mean_stress = float(np.mean(stresses)) if stresses else 0.0
    max_stress = float(np.max(stresses)) if stresses else 0.0
    total_irrig = float(np.sum(irrigation_schedule))

    # Economic loss (INR/ha): yield penalty from cumulative water stress + irrigation cost
    max_rev = float(crop_p["max_revenue_inr_per_ha"])
    penalty_coef = float(crop_p["yield_stress_penalty"])
    water_cost = float(crop_p["water_cost_inr_per_mm_ha"]) * total_irrig

    # Nonlinear stress loss: severe stress (> 0.5) accelerates yield loss
    yield_loss_frac = min(1.0, penalty_coef * (0.65 * mean_stress + 0.35 * (max_stress ** 1.3)))
    loss_inr_ha = max_rev * yield_loss_frac + water_cost

    return {
        "initial_moisture": round(init_moisture, 4),
        "final_moisture": round(theta, 4),
        "mean_stress": round(mean_stress, 4),
        "max_stress": round(max_stress, 4),
        "total_irrigation_mm": round(total_irrig, 2),
        "estimated_loss_inr_ha": round(loss_inr_ha, 2),
        "trajectory": trajectory,
    }


def simulate_farm_scenario(
    zones_state: List[Dict[str, Any]],
    weather_days: List[Dict[str, float]],
    horizon_days: int = 7,
    irrigation_delay_days: int = 0,
    irrigation_mm_per_event: float = 28.0,
    irrigation_interval_days: int = 3,
    zone_irrigation_overrides: Optional[Dict[str, float]] = None,
    rainfall_multiplier: float = 1.0,
    fertilizer_n_kg_ha: float = 0.0,
    crop_override: Optional[str] = None,
) -> Dict[str, Any]:
    wx_slice = weather_days[:horizon_days]
    zone_results = []

    for z in zones_state:
        zid = z["zone_id"]
        override_mm = zone_irrigation_overrides.get(zid) if zone_irrigation_overrides else None
        sched = _zone_daily_schedule(
            horizon_days=len(wx_slice),
            delay_days=irrigation_delay_days,
            interval_days=irrigation_interval_days,
            mm_per_event=irrigation_mm_per_event,
            zone_override_total_mm=override_mm,
        )
        crop = crop_override or z["crop"]
        res = simulate_zone_horizon(
            init_moisture=z["moisture"],
            soil_type=z["soil_type"],
            crop=crop,
            stage=z["stage"],
            weather_days=wx_slice,
            irrigation_schedule=sched,
            rainfall_multiplier=rainfall_multiplier,
            fertilizer_n_kg_ha=fertilizer_n_kg_ha,
        )
        zone_results.append({
            "zone_id": zid,
            "zone_name": z["name"],
            **res,
        })

    mean_final_m = float(np.mean([r["final_moisture"] for r in zone_results])) if zone_results else 0.0
    mean_stress = float(np.mean([r["mean_stress"] for r in zone_results])) if zone_results else 0.0
    mean_water = float(np.mean([r["total_irrigation_mm"] for r in zone_results])) if zone_results else 0.0
    mean_loss = float(np.mean([r["estimated_loss_inr_ha"] for r in zone_results])) if zone_results else 0.0

    return {
        "mean_final_moisture": round(mean_final_m, 4),
        "mean_stress": round(mean_stress, 4),
        "total_water_mm": round(mean_water, 2),
        "expected_loss_inr_ha": round(mean_loss, 2),
        "zones": zone_results,
    }


def evaluate_scenario_risk(
    zones_state: List[Dict[str, Any]],
    weather_days: List[Dict[str, float]],
    horizon_days: int = 7,
    irrigation_delay_days: int = 0,
    irrigation_mm_per_event: float = 28.0,
    irrigation_interval_days: int = 3,
    zone_irrigation_overrides: Optional[Dict[str, float]] = None,
    rainfall_multiplier: float = 1.0,
    fertilizer_n_kg_ha: float = 0.0,
    crop_override: Optional[str] = None,
    n_monte_carlo: int = 200,
    alpha: float = 0.90,
    seed: int = 42,
) -> Dict[str, Any]:
    """
    Runs Monte Carlo weather perturbations (rainfall & ET0) to quantify:
    - Expected Loss E[L]
    - VaR_alpha(L) and CVaR_alpha(L)
    - Crop-failure probability P(max_stress > 0.65)
    """
    rng = np.random.default_rng(seed)
    wx_base = weather_days[:horizon_days]
    losses = np.zeros(n_monte_carlo, dtype=float)
    failures = 0

    for mc in range(n_monte_carlo):
        # Perturb rainfall (gamma/lognormal-like factor) and ET0 (normal)
        rain_shock = float(max(0.15, rng.lognormal(mean=-0.05, sigma=0.45)))
        et0_shock = float(max(0.65, rng.normal(loc=1.0, scale=0.14)))
        wx_mc = [
            {
                **w,
                "precipitation_mm": float(w.get("precipitation_mm", 0.0)) * rain_shock,
                "et0_mm": float(w.get("et0_mm", 4.5)) * et0_shock,
            }
            for w in wx_base
        ]
        sim = simulate_farm_scenario(
            zones_state=zones_state,
            weather_days=wx_mc,
            horizon_days=horizon_days,
            irrigation_delay_days=irrigation_delay_days,
            irrigation_mm_per_event=irrigation_mm_per_event,
            irrigation_interval_days=irrigation_interval_days,
            zone_irrigation_overrides=zone_irrigation_overrides,
            rainfall_multiplier=rainfall_multiplier,
            fertilizer_n_kg_ha=fertilizer_n_kg_ha,
            crop_override=crop_override,
        )
        losses[mc] = sim["expected_loss_inr_ha"]
        if any(z["max_stress"] >= 0.65 for z in sim["zones"]):
            failures += 1

    expected_loss = float(np.mean(losses))
    var_val, cvar_val = compute_cvar(losses, alpha=alpha)
    p10 = float(np.quantile(losses, 0.05))
    p90 = float(np.quantile(losses, 0.95))

    return {
        "expected_loss_inr_ha": round(expected_loss, 2),
        "var_loss_inr_ha": var_val,
        "cvar_loss_inr_ha": cvar_val,
        "interval_90_lower": round(p10, 2),
        "interval_90_upper": round(p90, 2),
        "crop_failure_prob": round(failures / max(1, n_monte_carlo), 4),
        "loss_distribution": [round(float(x), 2) for x in losses.tolist()],
    }


def optimize_farm_interventions(
    zones_state: List[Dict[str, Any]],
    weather_days: List[Dict[str, float]],
    horizon_days: int = 7,
    water_budget_mm: float = 60.0,
    max_zone_irrigation_mm: float = 80.0,
    lambda_cvar: float = 0.5,
    mu_water: float = 15.0,
    alpha: float = 0.90,
    rainfall_multiplier: float = 1.0,
    n_monte_carlo: int = 120,
    baseline_delay_days: int = 0,
    baseline_mm_per_event: float = 28.0,
) -> Dict[str, Any]:
    """
    1. Solves continuous per-zone irrigation allocation via SciPy SLSQP minimizing:
         E[L] + lambda * CVaR_alpha(L) + mu * WaterUsed
       subject to average water <= water_budget_mm and 0 <= u_z <= max_zone_irrigation_mm.
    2. Compares discrete realistic farmer strategies + the SciPy risk-aware zone plan
       and returns the ranked list, EV-only baseline, and sensitivity drivers.
    """
    n_zones = max(1, len(zones_state))
    wx_base = weather_days[:horizon_days]

    # Pre-sample Monte Carlo weather scenarios so SciPy objective is deterministic
    rng = np.random.default_rng(101)
    mc_weather_sets = []
    n_opt_mc = min(40, n_monte_carlo)
    for _ in range(n_opt_mc):
        rain_shock = float(max(0.2, rng.lognormal(mean=-0.05, sigma=0.42)))
        et0_shock = float(max(0.7, rng.normal(loc=1.0, scale=0.14)))
        mc_weather_sets.append([
            {
                **w,
                "precipitation_mm": float(w.get("precipitation_mm", 0.0)) * rain_shock * rainfall_multiplier,
                "et0_mm": float(w.get("et0_mm", 4.5)) * et0_shock,
            }
            for w in wx_base
        ])

    zone_loss_cache: Dict[Tuple[int, float], np.ndarray] = {}

    def _get_zone_losses(idx: int, u_val: float) -> np.ndarray:
        key = (idx, round(float(u_val), 3))
        cached = zone_loss_cache.get(key)
        if cached is not None:
            return cached
        z = zones_state[idx]
        arr = np.empty(n_opt_mc, dtype=float)
        for m, wx_m in enumerate(mc_weather_sets):
            sched = _zone_daily_schedule(
                horizon_days=len(wx_m),
                delay_days=0,
                interval_days=len(wx_m),
                mm_per_event=0.0,
                zone_override_total_mm=float(u_val),
            )
            r = simulate_zone_horizon(
                z["moisture"], z["soil_type"], z["crop"], z["stage"],
                wx_m, sched, rainfall_multiplier=1.0,
            )
            arr[m] = r["estimated_loss_inr_ha"]
        zone_loss_cache[key] = arr
        return arr

    def eval_zone_vector(u_vec: np.ndarray, lam: float, mu: float) -> float:
        losses = np.mean([_get_zone_losses(idx, u_vec[idx]) for idx in range(n_zones)], axis=0)
        exp_l = float(np.mean(losses))
        _, cvar_l = compute_cvar(losses, alpha=alpha)
        water_mean = float(np.mean(u_vec))
        return exp_l + lam * cvar_l + mu * water_mean

    x0 = np.full(n_zones, min(water_budget_mm * 0.85, max_zone_irrigation_mm * 0.6))
    bounds = [(0.0, max_zone_irrigation_mm) for _ in range(n_zones)]
    constraints = [{"type": "ineq", "fun": lambda u: water_budget_mm - float(np.mean(u))}]

    opt_res = minimize(
        lambda u: eval_zone_vector(u, lambda_cvar, mu_water),
        x0,
        method="SLSQP",
        bounds=bounds,
        constraints=constraints,
        options={"maxiter": 40, "eps": 1.0, "ftol": 1e-2},
    )
    opt_u = np.clip(opt_res.x, 0.0, max_zone_irrigation_mm)
    # Enforce budget strictly
    if float(np.mean(opt_u)) > water_budget_mm and float(np.mean(opt_u)) > 0:
        opt_u = opt_u * (water_budget_mm / float(np.mean(opt_u)))

    # Also compute EV-only (lambda=0, mu=0) optimal allocation starting from full budget
    x0_ev = np.full(n_zones, min(water_budget_mm, max_zone_irrigation_mm))
    ev_res = minimize(
        lambda u: eval_zone_vector(u, 0.0, 0.0),
        x0_ev,
        method="SLSQP",
        bounds=bounds,
        constraints=constraints,
        options={"maxiter": 30, "eps": 1.0, "ftol": 1e-2},
    )
    ev_u = np.clip(ev_res.x, 0.0, max_zone_irrigation_mm)
    if float(np.mean(ev_u)) > water_budget_mm and float(np.mean(ev_u)) > 0:
        ev_u = ev_u * (water_budget_mm / float(np.mean(ev_u)))

    zone_opt_plan = {zones_state[i]["zone_id"]: round(float(opt_u[i]), 1) for i in range(n_zones)}
    zone_ev_plan = {zones_state[i]["zone_id"]: round(float(ev_u[i]), 1) for i in range(n_zones)}

    candidate_specs = [
        {
            "name": "Risk-Aware Zone Allocation (CVaR)",
            "description": f"SciPy-optimized per-zone irrigation prioritizing driest/high-risk zones (λ={lambda_cvar:.2f}, μ={mu_water:.1f}).",
            "delay": 0,
            "mm_per_event": 0.0,
            "overrides": zone_opt_plan,
        },
        {
            "name": "Expected-Value Only Allocation",
            "description": "Ignores tail CVaR & water penalty (λ=0, μ=0); maximizes average moisture.",
            "delay": 0,
            "mm_per_event": 0.0,
            "overrides": zone_ev_plan,
        },
        {
            "name": "Baseline Fixed Schedule",
            "description": f"Uniform {baseline_mm_per_event:.0f} mm every 3 days (delay {baseline_delay_days}d).",
            "delay": baseline_delay_days,
            "mm_per_event": baseline_mm_per_event,
            "overrides": None,
        },
        {
            "name": "Delay Irrigation 2 Days",
            "description": "Counterfactual: postpone irrigation by 48 hours to conserve water.",
            "delay": 2,
            "mm_per_event": baseline_mm_per_event,
            "overrides": None,
        },
        {
            "name": "Deficit Irrigation (20% Cut)",
            "description": "Uniform 20% volume reduction across all zones.",
            "delay": 0,
            "mm_per_event": round(baseline_mm_per_event * 0.8, 1),
            "overrides": None,
        },
    ]

    evaluated_candidates = []
    baseline_water = 0.0
    for spec in candidate_specs:
        risk = evaluate_scenario_risk(
            zones_state=zones_state,
            weather_days=weather_days,
            horizon_days=horizon_days,
            irrigation_delay_days=spec["delay"],
            irrigation_mm_per_event=spec["mm_per_event"],
            irrigation_interval_days=3,
            zone_irrigation_overrides=spec["overrides"],
            rainfall_multiplier=rainfall_multiplier,
            n_monte_carlo=n_monte_carlo,
            alpha=alpha,
        )
        # Deterministic water used
        det_sim = simulate_farm_scenario(
            zones_state=zones_state,
            weather_days=weather_days,
            horizon_days=horizon_days,
            irrigation_delay_days=spec["delay"],
            irrigation_mm_per_event=spec["mm_per_event"],
            irrigation_interval_days=3,
            zone_irrigation_overrides=spec["overrides"],
            rainfall_multiplier=rainfall_multiplier,
        )
        water_used = det_sim["total_water_mm"]
        if spec["name"] == "Baseline Fixed Schedule":
            baseline_water = water_used

        budget_penalty = max(0.0, water_used - water_budget_mm) * 2000.0
        obj_score = round(
            risk["expected_loss_inr_ha"] + lambda_cvar * risk["cvar_loss_inr_ha"] + mu_water * water_used + budget_penalty,
            2,
        )
        evaluated_candidates.append({
            "name": spec["name"],
            "description": spec["description"],
            "irrigation_delay_days": spec["delay"],
            "irrigation_mm_per_event": spec["mm_per_event"],
            "zone_irrigation_plan": spec["overrides"] or {z["zone_id"]: round(water_used, 1) for z in zones_state},
            "expected_loss_inr_ha": risk["expected_loss_inr_ha"],
            "cvar_loss_inr_ha": risk["cvar_loss_inr_ha"],
            "interval_90_lower": risk["interval_90_lower"],
            "interval_90_upper": risk["interval_90_upper"],
            "crop_failure_prob": risk["crop_failure_prob"],
            "water_used_mm": water_used,
            "objective_score": obj_score,
        })

    evaluated_candidates.sort(key=lambda c: (c["water_used_mm"] > water_budget_mm + 0.5, c["objective_score"]))
    best = evaluated_candidates[0]
    water_saved = round(max(0.0, baseline_water - best["water_used_mm"]), 2)

    # Sensitivity-based explainability drivers
    base_risk = evaluate_scenario_risk(
        zones_state, weather_days, horizon_days,
        zone_irrigation_overrides=best["zone_irrigation_plan"],
        rainfall_multiplier=rainfall_multiplier, n_monte_carlo=40, alpha=alpha,
    )
    low_rain_risk = evaluate_scenario_risk(
        zones_state, weather_days, horizon_days,
        zone_irrigation_overrides=best["zone_irrigation_plan"],
        rainfall_multiplier=max(0.2, rainfall_multiplier * 0.6), n_monte_carlo=40, alpha=alpha,
    )
    high_et0_wx = [{**w, "et0_mm": w.get("et0_mm", 4.5) * 1.25} for w in weather_days]
    high_et0_risk = evaluate_scenario_risk(
        zones_state, high_et0_wx, horizon_days,
        zone_irrigation_overrides=best["zone_irrigation_plan"],
        rainfall_multiplier=rainfall_multiplier, n_monte_carlo=40, alpha=alpha,
    )

    rain_sens = abs(low_rain_risk["cvar_loss_inr_ha"] - base_risk["cvar_loss_inr_ha"])
    et0_sens = abs(high_et0_risk["cvar_loss_inr_ha"] - base_risk["cvar_loss_inr_ha"])
    moisture_spread = max(z["moisture"] for z in zones_state) - min(z["moisture"] for z in zones_state)
    spatial_sens = moisture_spread * 35000.0
    total_s = max(1e-6, rain_sens + et0_sens + spatial_sens)

    drivers = [
        {
            "feature": "Rainfall Deficit Tail Risk",
            "importance": round(rain_sens / total_s, 3),
            "direction": "increases_risk" if low_rain_risk["cvar_loss_inr_ha"] > base_risk["cvar_loss_inr_ha"] else "stabilizes",
            "detail": f"40% rainfall drop shifts {int(alpha*100)}% CVaR by ₹{low_rain_risk['cvar_loss_inr_ha'] - base_risk['cvar_loss_inr_ha']:+.0f}/ha.",
        },
        {
            "feature": "Evapotranspiration (ET0) Demand",
            "importance": round(et0_sens / total_s, 3),
            "direction": "increases_risk",
            "detail": f"+25% ET0 heatwave shifts {int(alpha*100)}% CVaR by ₹{high_et0_risk['cvar_loss_inr_ha'] - base_risk['cvar_loss_inr_ha']:+.0f}/ha.",
        },
        {
            "feature": "Zone Spatial Moisture Heterogeneity",
            "importance": round(spatial_sens / total_s, 3),
            "direction": "targets_driest_zones",
            "detail": f"Moisture varies by {moisture_spread*100:.1f}% across the 4×4 grid; allocation targets drier upper-right zones.",
        },
    ]

    explanation = (
        f"Recommended '{best['name']}': achieves expected loss ₹{best['expected_loss_inr_ha']:,.0f}/ha "
        f"(90% interval ₹{best['interval_90_lower']:,.0f}–₹{best['interval_90_upper']:,.0f}/ha) and "
        f"CVaR@{int(alpha*100)}% of ₹{best['cvar_loss_inr_ha']:,.0f}/ha using {best['water_used_mm']:.1f} mm water "
        f"(saving {water_saved:.1f} mm vs. fixed baseline)."
    )

    return {
        "best_intervention": best,
        "candidates": evaluated_candidates,
        "ev_only_intervention_name": "Expected-Value Only Allocation",
        "water_saved_vs_baseline_mm": water_saved,
        "drivers": drivers,
        "explanation": explanation,
    }
