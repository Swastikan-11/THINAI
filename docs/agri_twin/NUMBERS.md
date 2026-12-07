# Agri Twin Screen Numbers Provenance (`NUMBERS.md`)

Every numeric value displayed on the **Agri Twin: 3D Precision Farm** screen is cataloged below with its strict provenance classification:
- **MEASURED**: Direct physical sensor or field measurement (none on sample farm by default).
- **USER-ENTERED**: Value entered directly by the farmer/user (including moisture sensor overrides and scenario sliders).
- **SIMULATED**: Output from the mathematical water-balance, synthetic residual ML/MAPIE, Monte Carlo weather perturbations, or CVaR optimizer.
- **ASSUMED**: Literature/engineering default parameters or synthetic initial grid values.

| Screen Element | Displayed Number / Metric | Label | Source / Origin |
| :--- | :--- | :--- | :--- |
| Farm Header | `4×4 Zones`, `Coimbatore Precision Paddy Twin` | **ASSUMED** | Default sample farm seed (`Sample farm (not your field)`) in `buildLocalSeededFarm()` / `ensure_demo_farm_seeded()` |
| Zone NPK | `N 43 • P 18 • K 142 kg/ha` (varies by cell) | **ASSUMED** | Synthetic initial soil nutrient seed (`DEFAULT/SAMPLE`) |
| Zone Current Moisture (initial) | `e.g. 31.0%` | **ASSUMED** | Synthetic initial moisture gradient (`DEFAULT/SAMPLE`) |
| Zone Current Moisture (after "Update Reading") | User-entered `%` (`5%–60%`) | **USER-ENTERED** | Farmer/sensor input via `"Update Reading"` (`MEASURED BY YOU`) |
| Zone Stress Index | `0%–100%` | **SIMULATED** | `computeLocalStress()` using parameterized `theta_wp`, `theta_fc`, `MAD` (`MODEL ESTIMATE`) |
| 3d Hybrid Forecast | `e.g. 29.4%` | **SIMULATED** | Physics water balance + synthetic ML residual (`SIMULATED ESTIMATE`) |
| 90% Conformal PI | `e.g. 28.0–30.8%` | **SIMULATED** | Split conformal interval calibrated on synthetic residuals (`SIMULATED`) |
| Physics RMSE / Hybrid ML RMSE / Coverage | `0.0112`, `0.0064`, `91.0%` (or backend metrics) | **SIMULATED** | Synthetic residual benchmark (`SIMULATED`, not field-validated) |
| Scenario Sliders & Inputs | Delay `0–7d`, Rain `0.5–1.5×`, Volume `0–80mm`, Budget `20–120mm`, `λ`, `μ`, `α`, `N` | **USER-ENTERED** | Interactive scenario & risk preference controls |
| Weather Source | Precipitation, `ET0`, `Tmin`, `Tmax` | **ASSUMED** (cached seed) or **MEASURED** (Open-Meteo regional grid forecast/reanalysis when synced live) | Open-Meteo API or synthetic offline seed (`WEATHER FORECAST`) |
| Strategy Table (`E[Loss]`, `90% Interval`, `CVaR`, `Water`, `Obj`, `Fail %`) | e.g. `₹4,977`, `₹5,621`, `60 mm`, `0.0%` | **SIMULATED** | Seeded `N=1,000` Monte Carlo rollouts (`seed=42`) & water-balance loss model |
| Recommended Plan & Water Saved | e.g. `Water saved vs. fixed baseline: 24.0 mm` | **SIMULATED** | Multi-objective comparison over feasible strategies |
| Top Risk & Decision Drivers | `%` importance bars | **SIMULATED** | Sensitivity perturbation of CVaR to rainfall, `ET0`, and spatial spread |
| Loss Distribution Chart | Histogram bin counts, `E[L] ± SE`, `CVaR ± SE`, `N=1000`, `seed=42` | **SIMULATED** | Bound to the currently selected strategy row's `N=1,000` Monte Carlo loss vector |
