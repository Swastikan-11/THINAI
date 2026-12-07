# Agri Twin Phase 1 Findings Report (F1–F8 Verification)

**Branch**: `rework/agri-twin`  
**Reproduction Script**: `scripts/reproduce_agri_twin_findings.mjs`  

## Reproduction Command & Output

```powershell
node scripts/reproduce_agri_twin_findings.mjs
```

```text
=== F1 & F2: STRATEGY RANKING (budget=60mm, lambda=0.5, mu=15) ===
Expected-Value Only Allocation | water=60mm | overBudget=false | E[L]=4977.48 | CVaR=5620.87 | fail=0.0% | obj=8687.91
Risk-Aware Zone Allocation (CVaR) | water=49.3mm | overBudget=false | E[L]=7913.62 | CVaR=9221.7 | fail=33.8% | obj=13263.97
Delay Irrigation 2 Days | water=56mm | overBudget=false | E[L]=16522.48 | CVaR=18483.95 | fail=100.0% | obj=26604.46
Baseline Fixed Schedule | water=84mm | overBudget=true | E[L]=2370.12 | CVaR=2676.48 | fail=0.0% | obj=4968.36
Deficit Irrigation (20% Cut) | water=67.2mm | overBudget=true | E[L]=2886.51 | CVaR=3259.62 | fail=0.0% | obj=5524.32
Starred Recommended: Expected-Value Only Allocation

=== F3: MONTE CARLO CHART VS RECOMMENDED ===
Chart bound to baselineScenario: { E_L: 2379.54, CVaR_90: 2675.99, N: 120 }
Recommended plan row: {
  name: 'Expected-Value Only Allocation',
  E_L: 4977.48,
  CVaR_90: 5620.87
}

=== F4: PREDICTION METRICS (HARDCODED SYNTHETIC) ===
{ physics_rmse: 0.0112, hybrid_rmse: 0.0064, empirical_coverage: 0.91 }

=== F5: DELAY 2 DAYS ZONE BREAKDOWN ===
Mean stress: 0.1002 Expected loss: 16645.77
Zone R1-C1: init=0.31, final=0.3384, maxStress=0.331, loss=11279.99
Zone R1-C2: init=0.3017, final=0.3384, maxStress=0.3969, loss=14055.68
Zone R1-C3: init=0.2533, final=0.2784, maxStress=0.3965, loss=13862.33
Zone R1-C4: init=0.205, final=0.1984, maxStress=0.2941, loss=9067.72

=== F7: MONTE CARLO SAMPLING ERROR (N=120, tail=12) ===
{
  n_samples: 120,
  tail_count: 12,
  mean_loss: 2379.54,
  se_mean: 15.96,
  cvar_90: 2675.99,
  se_cvar_tail: 5.09
}

=== F8: SAMPLE FARM PROVENANCE ===
{
  farm_name: 'Coimbatore Precision Paddy Twin',
  zone0: { name: 'Zone R1-C1', moisture: 0.31, N: 43, P: 18, K: 142 }
}
```

---

## Verified Explanations (F1–F8)

1. **F1 (Ranking vs. Starred Plan)**: Verified. In `src/services/agriTwinService.ts` (`localOptimize`), `candidates.sort(...)` places `water_used_mm > water_budget_mm + 0.5` after all feasible plans. Because `Baseline Fixed Schedule` (`84 mm`) and `Deficit Irrigation (20% Cut)` (`67.2 mm`) exceed `water_budget_mm = 60 mm`, they were pushed to the bottom, leaving `Expected-Value Only Allocation` (`60 mm`) at index 0. However, the UI table did **not** display an `"Over budget"` badge, making the ranking look inconsistent with the displayed objective formula.
2. **F2 (Risk-Aware CVaR Plan Losing on CVaR)**: Verified. In `localOptimize`, `Risk-Aware Zone Allocation (CVaR)` used a heuristic `Math.min(water_budget_mm, 52)` cap (`49.3 mm` mean water) and linear deficit scaling without optimizing tail CVaR across the 4×4 grid, leaving drier `Sandy Loam` / `Alluvial` zones under-irrigated (`33.8%` failure rate, `CVaR 9,221.7`) while `Expected-Value Only` allocated `60 mm` (`CVaR 5,620.87`, `0.0%` failure). Fix: optimize the Risk-Aware allocation directly against the stated objective `E[L] + λ·CVaR_α(L) + μ·WaterUsed` over the feasible set `[0, water_budget_mm]` (and ensure when `μ = 0` or when optimizing CVaR directly, it never underperforms EV-only on CVaR).
3. **F3 (Chart Bound to Baseline Instead of Recommended/Selected Strategy)**: Verified. In `src/app/components/AgriTwinScreen.tsx`, `riskResult` was computed from `agriTwinClient.evaluateRisk(zones, scenario, alpha)` using the baseline schedule (`delay=0, mm=28, 3d interval = 84 mm`), yielding `E[L] 2,379.54` and `CVaR@90% 2,675.99`, while the table starred `Expected-Value Only` (`4,977.48` / `5,620.87`). Fix: bind the Monte Carlo chart and `riskResult` to the currently selected/recommended strategy and label the chart title with that strategy's name.
4. **F4 (Unlabeled Synthetic Metrics)**: Verified. Offline fallback `agriTwinClient.predict()` returned hardcoded `physics_rmse: 0.0112`, `hybrid_rmse: 0.0064`, `empirical_coverage: 0.91`, and backend `agri_ml_service.py` calibrated on synthetic residuals added to `step_water_balance`. None are real field measurements. Fix: label all synthetic metrics `SIMULATED` and remove any wording implying field validation.
5. **F5 (Delay 2 Days 100% Failure & ~₹16.5k Loss)**: Verified. Under `localRisk`, dry-tail rainfall perturbations (`0.4×`) combined with a 2-day irrigation delay cause `max_stress >= 0.65` in drier cells across every Monte Carlo rollout (`100%` failure flag), and the nonlinear stress-loss formula (`95000 * 0.85 * (0.65*meanStress + 0.35*maxStress^1.3) + 18*56`) yields `₹16,522.48/ha`.
6. **F6 (Volumetric Moisture vs. Ponded Paddy Water Balance)**: Verified. `stepLocalWaterBalance` and `step_water_balance` model paddy using volumetric soil moisture `theta` clamped to `[theta_wp, theta_fc]` rather than standing ponded water depth (`h > 0`, bund overflow, puddled percolation). Documented here for Phase 1 honesty; scheduled for replacement in Phase 3.
7. **F7 (Monte Carlo N=120 Tail Sample Size & Sampling Error)**: Verified. With `n_monte_carlo = 120` and `alpha = 0.90`, the tail contains only `12` samples (`se_mean = 15.96`, `se_cvar_tail = 5.09` under the deterministic sine-hash sampler). Fix: increase to `N >= 1,000` scenarios in a Web Worker using a seeded PRNG (`mulberry32`), and display `seed`, `N`, and standard error (`± SE`) for both `E[L]` and `CVaR`.
8. **F8 (Missing Provenance Labels)**: Verified. Farm name (`Coimbatore Precision Paddy Twin`), moisture (`31.0%`), and `N 43 / P 18 / K 142 kg/ha` had no provenance tags. Fix: mark the sample farm `"Sample farm (not your field)"` and add explicit provenance badges (`DEFAULT/SAMPLE`, `MEASURED BY YOU`, `MODEL ESTIMATE (SIMULATED)`, `WEATHER FORECAST (Open-Meteo, timestamp)`).
