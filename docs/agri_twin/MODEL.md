# Agri Twin: Paddy-Specific Hydrological, ML, and Decision Model

> **Honesty & Validation Notice**: All ML calibration, conformal prediction intervals, and loss parameters in this module are **SIMULATED** or **ASSUMED** until calibrated against real multi-season field measurements. No field validation is claimed.

---

## 1. Paddy Ponded Water Balance

Unlike upland crops modelled purely with root-zone volumetric moisture, irrigated lowland paddy (rice) maintains a bunded surface water layer (`h > 0` standing water in mm; `h <= 0` perched water-table depth below soil surface in mm).

### Governing Daily Equation
Implemented in `backend/app/services/agri_water_balance.py` (`step_paddy_ponded_balance`) and `src/services/agriTwinMcEngine.ts` (`stepPaddyPondedBalance`):

$$h_{t+1} = \min\left(h_{\max},\; \max\left(h_{\min},\; h_t + P_t + I_t - ET_{c,t} - Perc_t - Overflow_t\right)\right)$$

- **Inflows**:
  - $P_t$: Daily precipitation (mm/day) from Open-Meteo FAO Penman-Monteith weather feed (`https://open-meteo.com/en/docs`).
  - $I_t$: Scheduled or counterfactual irrigation depth (mm/day).
- **Outflows**:
  - $ET_{c,t} = K_c \cdot ET_{0,t}$: Crop evapotranspiration following **FAO Irrigation and Drainage Paper No. 56** (`https://www.fao.org/3/x0490e/x0490e00.htm`).
  - $Perc_t$: Puddled-layer vertical percolation (`ASSUMED` soil-specific rates: Clay `1.5 mm/day`, Clay Loam `3.0 mm/day`, Loamy Sand `6.5 mm/day`, Sandy Loam `4.5 mm/day`, Silty Clay `2.0 mm/day`), tapered linearly when $h_t < 0$ down to the AWD threshold.
  - $Overflow_t = \max(0,\; h_{\text{tentative}} - h_{\max})$: Bund spill-over when water exceeds `max_bund_height_mm = 100.0 mm` (`ASSUMED`).

### Mapping Water Level to Volumetric Moisture & Stress
- When $h_{t+1} \ge 0$ (standing water): $\theta_{t+1} = \theta_{fc}$, stress $= 0$.
- When $-150\,\text{mm} \le h_{t+1} < 0$ (Safe AWD window): gentle linear stress ramp up to `0.12` (`ASSUMED`).
- When $h_{t+1} < -150\,\text{mm}$ (below Safe AWD threshold, down to `-250 mm` `ASSUMED`): rapid stress escalation toward `1.0`.

---

## 2. Alternate Wetting and Drying (AWD) Strategy `[UNVERIFIED]`

- **Source Guidance**: IRRI Safe AWD (`https://www.knowledgebank.irri.org/training/fact-sheets/water-management/saving-water-alternate-wetting-and-drying-awd`) and TNAU Rice Water Management (`https://agritech.tnau.ac.in/agriculture/agri_irrigation_rice.html`).
- **Rule Implemented**: Irrigate (`45 mm` `ASSUMED`) when the perforated field water tube reading drops to **15 cm below the soil surface** (`awd_safe_threshold_mm = -150.0 mm`).
- **UI Integration**: Zone Inspector accepts `"Water level in your pipe: __ cm below the surface"` (`-5` to `25 cm`) and converts via `tubeCmToMoisture`.
- **Status**: Marked **`[UNVERIFIED]`** in strategy outputs and `MODEL.md` until local agronomist sign-off.

---

## 3. Open-Source Crop Model Evaluation (`pyfao56` & `AquaCrop-OSPy`)

| Package | Repository / PyPI | License | Usability for THINAI |
| :--- | :--- | :--- | :--- |
| **`pyfao56`** (`1.4.3`) | `https://github.com/kthorp/pyfao56` | **Public Domain** (USDA-ARS, US Gov Work) | **Usable** offline & commercially. Implements FAO-56 single/dual-$K_c$ root-zone water balance (`ETcm`, `ETc`, `ETa`, `TAW`, `Dr`). Does not natively model surface bund ponding for paddy. |
| **`aquacrop`** (AquaCrop-OSPy) | `https://github.com/aquacropos/aquacrop` | **Apache-2.0** | **Usable** under Apache-2.0. Models biomass/yield response to water, suitable for future yield-loss calibration once local paddy trials exist. |

### Offline `pyfao56` Cross-Check (7-Day Paddy Weather Scenario)
Executed via `scripts/crosscheck_pyfao56.py` (`pyfao56==1.4.3`, `ET0` sum `34.60 mm`, `Rain` sum `17.50 mm`, `Kc=1.15`):
- `pyfao56` 7-day `ETcm` (single-$K_c$) sum: **`39.79 mm`**
- THINAI Paddy 7-day `ETc` sum: **`39.79 mm`**
- Scope note: This verifies exact alignment on the FAO-56 single-$K_c$ evapotranspiration term; `pyfao56` does not model paddy bund overflow or puddled percolation, and this is **not** field validation.

---

## 4. Ensemble Hybrid ML & Conformal Intervals `[SIMULATED]`

- **Model**: `VotingRegressor` combining `GradientBoostingRegressor` and `RandomForestRegressor` (`backend/app/services/agri_ml_service.py`) predicting the residual $\hat{r} = \theta_{\text{obs}} - \theta_{\text{physics}}$, wrapped in MAPIE `SplitConformalRegressor` ($\alpha = 0.10$, 90% nominal coverage).
- **Calibration Data**: **SIMULATED** synthetic dataset generated with bounded process + measurement noise (`is_simulated = 1.0`).
- **Observed Held-Out Metrics** (`held_out_samples = 100`, `SIMULATED`):
  - Physics RMSE: `0.00562` | Hybrid Ensemble RMSE: `0.0052`
  - Physics MAE: `0.00413` | Hybrid Ensemble MAE: `0.00394`
  - Empirical 90% Conformal Coverage: `0.87` (`87.0%` on `N = 100` held-out simulated samples)

---

## 5. Spatial Reading Assimilation (Kalman-Style Update)

Implemented in `src/services/agriTwinService.ts` (`applyKalmanSpatialReading`):
- Accepts `% vol` or AWD tube `cm below surface`, records timestamp and unit, and updates target + neighbor zones with Kalman gain $K = 0.72$ (`ASSUMED`) and Gaussian spatial kernel $\exp(-d^2 / (2 \ell^2))$, $\ell = 1.25$ grid cells (`ASSUMED`).
- Computes and displays `"Your reading changed the forecast by X% (Y zones updated)"` comparing pre- and post-assimilation mean moisture.

---

## 6. Offline Persistence & Sync Queue

Implemented in `src/services/db.ts` (`ThinaiDatabase` schema `v5`, table `agriTwinRuns`) and `saveAgriTwinRunToDexie`:
- Every analysis run stores `farmId`, `scenarioInputs`, `userReadings` (with timestamp and unit), `bestStrategyName`, `candidates` summary, and `createdAt` in IndexedDB (`Dexie`), and enqueues a `syncQueue` item (`entity: "agri_twin_run"`) for Firestore sync when online.
