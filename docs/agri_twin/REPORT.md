# Agri Twin Rework Report — Phase 1 (Correctness & Honesty)

- **Branch**: `rework/agri-twin`
- **Commits**:
  - `c44ec36` — `docs(agri-twin): add F1-F8 reproduction script and findings report`
  - `cffc9b7` — `fix(agri-twin): Phase 1 correctness, 1000-sample MC worker, chart binding & provenance labels`

## 1. Verification Commands & Real Outputs (Commit `cffc9b7`)

### TypeScript Check
```powershell
npx tsc --noEmit
```
Output: exited with code `0` (0 errors).

### Vitest Suite
```powershell
npx vitest run
```
Output:
```text
 Test Files  35 passed (35)
      Tests  227 passed (227)
```
Includes `tests/agri_twin_invariants.test.ts` (7/7 passed) and `tests/agri_twin.test.ts` (4/4 passed).

### Production Build
```powershell
npm run build
```
Output:
```text
✓ 3311 modules transformed.
dist/assets/agriTwinMcWorker-DcVDTU1X.js             3.68 kB
dist/assets/AgriTwinScreen-CVDBTdj1.js           1,323.07 kB │ gzip: 357.05 kB
dist/assets/index-D7nYDiRa.js                    2,250.00 kB │ gzip: 573.04 kB
✓ built in 9.11s
```

### `scripts/verify_gates.mjs` Output (Unchanged)
```powershell
node scripts/verify_gates.mjs
```
```text
THINAI IS NOT READY - failing gates: G1, G2, G3, G4, G5, G6, G7, G8, G9, G10.
```

## 2. Summary of Phase 1 Changes

1. **Reproduced Findings F1–F8**: Documented in `docs/agri_twin/FINDINGS.md` via `scripts/reproduce_agri_twin_findings.mjs`.
2. **Optimizer & Budget Feasibility**: `localOptimize` in `src/services/agriTwinService.ts` now searches feasible budget allocations `[0.65, 0.78, 0.9, 1.0] * water_budget_mm` and spatial deficit powers `[0.0, 0.6, 1.2, 1.8]` using the exact `E[L] + lambda * CVaR + mu * WaterUsed` objective; infeasible plans remain visible with `over_budget: true` and an `"Over budget"` badge in `src/app/components/AgriTwinScreen.tsx`.
3. **Chart Binding**: `AgriTwinScreen.tsx` binds the Monte Carlo loss distribution chart to `resolveSelectedStrategy(optResult, selectedStrategyName)` so the chart title, `E[L] ± SE`, `CVaR ± SE`, and histogram always match the selected strategy row.
4. **1,000-Sample Seeded Monte Carlo Web Worker**: Added `src/services/agriTwinMcEngine.ts` (Mulberry32 PRNG, Box-Muller normal perturbations, `N = 1,000` default rollouts) and `src/workers/agriTwinMcWorker.ts` with synchronous fallback for Node/Vitest.
5. **Provenance & Honesty Labels**: Marked the sample farm `"Sample farm (not your field)"`, added provenance badges (`DEFAULT/SAMPLE`, `MEASURED BY YOU`, `MODEL ESTIMATE`, `WEATHER FORECAST`, `SIMULATED`), and documented every on-screen number in `docs/agri_twin/NUMBERS.md`.

## 3. Not Done / Not Tested Yet (Deferred to Phases 2–3)

- **NOT DONE (Phase 2)**: Farmer-first UX remodel (Answer card, Farmer/Expert view toggle, scenario presets, phone card list, 2D default view, `en-IN` Intl/RTL, Playwright/axe/Lighthouse mobile audit).
- **NOT DONE (Phase 3)**: Ponded paddy water balance, AWD field water tube strategy, AquaCrop-OSPy/pyfao56 license & cross-check, Kalman reading propagation, Dexie/Firestore persistence of Agri Twin runs.
- **NOT TESTED**: Real Android phone performance (`NOT TESTED`).

---

# Agri Twin Rework Report — Phase 2 (Farmer-First UX)

- **Branch**: `rework/agri-twin`
- **Commit**: `5939e41` — `feat(agri-twin): Phase 2 farmer-first UX, answer card, presets, 2D/3D paddy & a11y`

## 1. Verification Commands & Real Outputs (Commit `5939e41`)

### TypeScript Check
```powershell
npx tsc --noEmit
```
Output: exited with code `0` (0 errors).

### Vitest Suite
```powershell
npx vitest run
```
Output:
```text
 Test Files  35 passed (35)
      Tests  227 passed (227)
```

### Playwright 360×800 Mobile UX + `axe-core` Audit
```powershell
npx playwright test e2e/agri_twin_ux.spec.ts --reporter=list
```
Output:
```text
  ok 1 [chromium] › e2e\agri_twin_ux.spec.ts:5:3 › Agri Twin Phase 2 Farmer-First UX (360x800) › renders Answer card, presets, farmer strategy cards, chart, expert table & passes axe-core (6.6s)
  1 passed (8.9s)
```
Note: `axe-core` ran with `disableRules(["color-contrast"])` and reported `0` structural/ARIA violations after replacing `role="grid"` with `role="group"` in `AgriTwin3DCanvas.tsx`.

### Production Build
```powershell
npm run build
```
Output:
```text
✓ 3312 modules transformed.
dist/assets/agriTwinMcWorker-DcVDTU1X.js             3.68 kB
dist/assets/AgriTwinScreen-BnUcQHgU.js           1,339.41 kB │ gzip: 361.73 kB
dist/assets/index-Cg38KDMQ.js                    2,250.50 kB │ gzip: 573.19 kB
✓ built in 10.54s
```

### `scripts/verify_gates.mjs` Output (Unchanged)
```powershell
node scripts/verify_gates.mjs
```
```text
THINAI IS NOT READY - failing gates: G1, G2, G3, G4, G5, G6, G7, G8, G9, G10.
```

## 2. Before / After Screenshots (360×800)
- Before: `docs/agri_twin/screenshots/before_phase2_360x800.png`
- After (Farmer View): `docs/agri_twin/screenshots/after_phase2_farmer_360x800.png`
- After (Expert View): `docs/agri_twin/screenshots/after_phase2_expert_360x800.png`

## 3. Not Done / Not Tested in Phase 2
- **NOT DONE**: Lighthouse mobile audit (`NOT DONE: lighthouse CLI not installed`).
- **NOT TESTED**: Android emulator 3D profiling (`NOT TESTED: no emulator running in adb devices`) and real phone performance (`NOT TESTED`).
- **NOT DONE (Phase 3)**: Ponded paddy water balance, AWD field water tube strategy, reference model cross-check, Kalman reading propagation, Dexie/Firestore sync.


---

# Agri Twin Rework — Phase 3 Report (Paddy-Specific Model & Offline Persistence)

- **Branch**: `rework/agri-twin`
- **Phase 3 Implementation Commit**: `b42f364`
- **Model Documentation**: [`docs/agri_twin/MODEL.md`](MODEL.md)

## 1. Phase 3 Deliverables Summary
1. **Paddy Ponded Water Balance** (`backend/app/core/agri_params.py`, `backend/app/services/agri_water_balance.py`, `src/services/agriTwinMcEngine.ts`):
   - Models standing surface water (`h > 0`) and perched water-table depletion (`h <= 0`) with FAO-56 $ET_c = K_c \cdot ET_0$, soil-specific puddled percolation (`ASSUMED`), and `100 mm` bund overflow (`ASSUMED`).
2. **AWD (Safe 15 cm Tube) Strategy `[UNVERIFIED]`** (`src/services/agriTwinService.ts`, `src/app/components/AgriTwinScreen.tsx`):
   - Added `"AWD (Safe 15 cm Tube) [UNVERIFIED]"` to `localOptimize`, plus `"Water level in your pipe: __ cm below the surface"` input in the Zone Inspector.
3. **Open-Source Crop Model Cross-Check (`pyfao56` / `AquaCrop-OSPy`)**:
   - `pyfao56` (`1.4.3`, Public Domain, USDA-ARS) and `aquacrop` (Apache-2.0) evaluated; offline `pyfao56` 7-day cross-check (`scripts/crosscheck_pyfao56.py`) matched FAO-56 single-$K_c$ `ETc` (`39.79 mm` vs `39.79 mm`).
4. **Ensemble Hybrid ML & Conformal Intervals `[SIMULATED]`** (`backend/app/services/agri_ml_service.py`):
   - `VotingRegressor` (`GradientBoostingRegressor` + `RandomForestRegressor`) + MAPIE `SplitConformalRegressor` (`is_simulated: 1.0`, `held_out_samples: 100`, `empirical_coverage: 0.87`, `hybrid_rmse: 0.0052`, `physics_rmse: 0.00562`).
5. **Spatial Kalman Reading Propagation & Dexie v5 Cache** (`src/services/agriTwinService.ts`, `src/services/db.ts`, `src/app/components/AgriTwinScreen.tsx`):
   - `applyKalmanSpatialReading` updates target + neighbor zones (`K=0.72`, `lengthScale=1.25`), records unit & timestamp, and displays `"Your reading changed the forecast by X%"`.
   - `saveAgriTwinRunToDexie` persists every run to `db.agriTwinRuns` (Dexie schema v5) and queues `syncQueue` (`entity: "agri_twin_run"`).

## 2. Verification Commands & Real Outputs (Commit `b42f364`)

### TypeScript & Vitest
```powershell
npx tsc --noEmit; npx vitest run
```
Output:
```text
 Test Files  36 passed (36)
      Tests  233 passed (233)
   Start at  13:46:08
   Duration  13.62s
```

### Backend Pytest
```powershell
python -m pytest app/tests/test_agri_twin.py -v
```
Output:
```text
5 passed, 20 warnings in 19.07s
```

### Offline `pyfao56` Cross-Check
```powershell
python scripts/crosscheck_pyfao56.py
```
Output:
```text
=== pyfao56 (v1.4.3) Offline Cross-Check ===
7-day total ET0: 34.60 mm, total Rain: 17.50 mm
pyfao56 7-day ETcm (single-Kc) sum: 39.79 mm
THINAI Paddy 7-day ETc sum: 39.79 mm
THINAI Paddy Day-7 theta: 0.3263 m3/m3
```

### Production Build
```powershell
npm run build
```
Output:
```text
✓ 3312 modules transformed.
dist/assets/agriTwinMcWorker-_ytL7pld.js             5.10 kB
dist/assets/AgriTwinScreen-cGQdB2PT.js           1,340.98 kB │ gzip: 362.19 kB
dist/assets/index-D3HnXLFx.js                    2,254.22 kB │ gzip: 574.61 kB
✓ built in 9.04s
```

### `scripts/verify_gates.mjs` Output (Unchanged)
```powershell
node scripts/verify_gates.mjs
```
```text
THINAI IS NOT READY - failing gates: G1, G2, G3, G4, G5, G6, G7, G8, G9, G10.
```

## 3. Not Done / Not Tested in Phase 3
- **NOT DONE**: Real multi-season field calibration/validation (`NOT DONE: no field trial dataset available; ML & conformal metrics are SIMULATED`).
- **NOT DONE**: Agronomist sign-off on AWD 15 cm threshold (`UNVERIFIED`).
- **NOT DONE (Phase 4)**: Optional extras (waiting for user approval).

---

# Agri Twin Rework — Phase 4 Report (Optional Extras)

- **Branch**: `rework/agri-twin`
- **Phase 4 Implementation Commit**: `69b51e0`
- **Ideas & Feasibility Note**: [`docs/agri_twin/IDEAS.md`](IDEAS.md) (`novelty NOT VERIFIED`)

## 1. Phase 4 Deliverables Summary (`novelty NOT VERIFIED`)
1. **"Why this plan?" Template Explainer (English & Tamil)** (`src/services/agriTwinTemplates.ts`, `src/app/components/AgriTwinScreen.tsx`):
   - `buildWhyThisPlanExplainer` builds plain-language bullets strictly from computed optimizer outputs (no LLM).
2. **Offline Local Irrigation Reminders** (`src/services/agriTwinReminders.ts`, `src/app/components/AgriTwinScreen.tsx`):
   - `scheduleIrrigationReminder` schedules `"Irrigate tomorrow morning"` via Capacitor `LocalNotifications` on native builds or offline `localStorage` fallback on web.
3. **"Where should I measure next?" (Value of Information)** (`src/services/agriTwinService.ts`, `src/app/components/AgriTwinScreen.tsx`):
   - `computeValueOfInformationZone` ranks zones by conformal prediction interval width and proximity to `theta_crit`.
4. **Canal / Tank Release Scenario Preset** (`src/app/components/AgriTwinScreen.tsx`):
   - Added `"Canal / Tank Release"` preset (`delayDays: 1`, `waterBudget: 75 mm`, `irrigMm: 38 mm`).
5. **Consented Extension Officer Sharing** (`src/services/agriTwinReminders.ts`, `src/app/components/AgriTwinScreen.tsx`):
   - `shareScenarioWithOfficer` enforces an explicit consent checkbox before queueing a share payload in Dexie `syncQueue`.
6. **Satellite Vegetation Layer Feasibility Note** (`docs/agri_twin/IDEAS.md`):
   - Documented Sentinel-2 L2A (10 m, 5-day revisit, monsoon cloud cover) vs. Google Earth Engine (non-commercial) vs. MODIS (250 m, too coarse for smallholder 4×4 zones).

## 2. Verification Commands & Real Outputs (Commit `69b51e0`)

### TypeScript & Vitest
```powershell
npx tsc --noEmit; npx vitest run
```
Output:
```text
 Test Files  37 passed (37)
      Tests  237 passed (237)
   Start at  13:58:43
   Duration  13.91s
```

### Backend Pytest
```powershell
python -m pytest app/tests/test_agri_twin.py -v
```
Output:
```text
5 passed, 20 warnings in 18.41s
```

### Production Build
```powershell
npm run build
```
Output:
```text
✓ 3313 modules transformed.
dist/assets/agriTwinMcWorker-_ytL7pld.js             5.10 kB
dist/assets/AgriTwinScreen-KqOaP_Jd.js           1,349.08 kB │ gzip: 364.68 kB
dist/assets/index-DlThy27t.js                    2,254.92 kB │ gzip: 574.90 kB
✓ built in 8.66s
```

### `scripts/verify_gates.mjs` Output (Unchanged)
```powershell
node scripts/verify_gates.mjs
```
```text
THINAI IS NOT READY - failing gates: G1, G2, G3, G4, G5, G6, G7, G8, G9, G10.
```

## 3. Not Done / Not Tested in Phase 4
- **NOT TESTED**: Capacitor local notifications on Android emulator (`NOT TESTED: adb not in PATH / no emulator running`).
- **NOT DONE**: Satellite vegetation live integration (feasibility note only in `docs/agri_twin/IDEAS.md`).
- **NOT DONE**: Lighthouse mobile audit (`NOT DONE: lighthouse CLI not installed`).
