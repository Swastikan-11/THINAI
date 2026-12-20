# Agri Twin v2 — Phase 0 Inspection Report (Read-Only)

- **Branch**: `feature/agri-twin-v2` (branched from `fix/phase-b-baseline`)
- **Commit SHA**: `485ac14cf1dfb4e1d8798a69168006b6a4de77ea`
- **Commit Date**: `2026-12-17 13:47:16 +0530`
- **Inspection Date**: `2026-12-20`
- **Mode**: Read-only (no source code changed)

---

## 1. Existing Agri Twin Inventory

### Frontend Components & Services
- `src/app/components/AgriTwinScreen.tsx` (1,084 lines) — lazy-loaded screen mounted at `screen === "whatif"` in `src/app/App.tsx` (lines 101, 3258–3260)
- `src/app/components/AgriTwin3DCanvas.tsx` — Three.js / React Three Fiber 3D scene
- `src/app/components/WhatIfLabScreen.tsx` — lazy-loaded legacy What-If Lab component
- `src/services/agriTwinService.ts` — on-device client (`agriTwinClient`), `localOptimize`, `applyKalmanSpatialReading`, `saveAgriTwinRunToDexie`, `computeValueOfInformationZone`, Web Worker runner (`runMonteCarloAsync`)
- `src/services/agriTwinMcEngine.ts` (331 lines) — deterministic seeded PRNG, `SOIL_CFG`, `PADDY_PONDING`, `tubeCmToMoisture`, `moistureToWaterLevelMm`, `stepPaddyPondedBalance`, `stepLocalWaterBalance`, `runMonteCarloRisk`
- `src/services/agriTwinTemplates.ts` — template-based farmer recommendation text
- `src/services/agriTwinReminders.ts` — reminder scheduling stub
- `src/workers/agriTwinMcWorker.ts` — Web Worker wrapper for Monte Carlo risk engine
- `src/services/cropCatalog.ts` & `src/data/unifiedCropCatalog.json` — unified crop catalog (68–69 crops with FAO-56 parameters)

### Tests, Scripts & Docs
- `tests/agri_twin.test.ts` (4 tests)
- `tests/agri_twin_invariants.test.ts` (10 tests)
- `tests/agri_twin_phase3.test.ts` (6 tests)
- `tests/agri_twin_phase4.test.ts` (4 tests)
- `e2e/agri_twin_ux.spec.ts`
- `scripts/reproduce_agri_twin_findings.mjs`
- `docs/agri_twin/` (`FINDINGS.md`, `IDEAS.md`, `MODEL.md`, `NUMBERS.md`, `REPORT.md`, `screenshots/`)

### Data Schemas (`src/services/db.ts`)
Dexie database `"thinai_offline_db"` is currently at **version 5**:
- v3: `profiles`, `farms`, `fields`, `soilObservations`, `feedbacks`, `scans`, `verdicts`, `cachedWeather`, `cachedMarket`, `cachedRecommendations`, `cachedARFI`, `cachedSchemes`, `syncQueue`
- v4: `plots`, `sprayLogs`, `farmExpenses`
- v5: `agriTwinRuns` (`id, schemaVersion, userId, timestamp, synced`)

### Routes & i18n
- Route in `src/app/App.tsx`: `screen === "whatif"` renders lazy-loaded `<AgriTwinScreen />` (lines 101, 1074, 1305, 1318, 3258–3260).
- Relevant keys in `locales/en.json`: `navDigitalTwin` (`"Digital Twin"`), `whatIfLab` (`"What-If Lab"`). Most Agri Twin screen strings are currently inline EN/TA ternaries inside `AgriTwinScreen.tsx` rather than `locales/*.json`.

### 3D & Core Libraries (`package.json`)
- `three`: `^0.187.0` (isolated in lazy chunk `vendor-three`: ~245.75 kB gzip in `dist/`)
- `@react-three/fiber`: `^8.18.0`
- `@react-three/drei`: `^9.122.0`
- `dexie`: `^4.4.6`
- `recharts`: `^2.15.2` (isolated in `vendor-charts`: ~151.95 kB gzip)
- `@capacitor/android`, `@capacitor/camera`, `@capacitor/cli`, `@capacitor/core`: `^8.x`
- **Not installed**: `@capacitor/share`, `@capacitor/local-notifications` (needed in Phase 5 for native Android share & offline local reminders)

---

## 2. Existing Test Baseline

Command: `npx vitest run tests/agri_twin_invariants.test.ts tests/agri_twin.test.ts tests/agri_twin_phase3.test.ts tests/agri_twin_phase4.test.ts`

```text
Test Files  4 passed (4)
     Tests  24 passed (24)
  Duration  17.54s
```

---

## 3. Reuse vs. Replace Assessment

| Area | Decision | Reason |
| --- | --- | --- |
| `src/services/agriTwinMcEngine.ts` + `src/workers/agriTwinMcWorker.ts` | **Reuse & Extend** | Deterministic seeded PRNG, `stepPaddyPondedBalance`, and `N=1000` Web Worker already work. Extend with explicit dry-crop vs paddy water-depth state, canal-release schedule, mass-balance assertions, and distinct CVaR vs EV-only allocation parameters. |
| `src/services/chemicalSafetyGuard.ts` | **Reuse** | Central guard already enforces no chemical names/doses while `IS_G4_FIELD_VALIDATED` is false. |
| `src/services/cropCatalog.ts` + `unifiedCropCatalog.json` | **Reuse** | Unified crop catalog already exists with FAO-56 parameters. |
| `src/services/farmerUXService.ts` | **Reuse** | Area unit setting (`acre` / `cent` / `hectare`), shared-phone profile switcher, and `navigator.share` fallback already exist. |
| `src/services/db.ts` | **Extend (v6)** | Add typed, versioned v2 farm/zone schema (polygons or `rows x cols`, crop/variety, stage, sowing date, soil, optional slope, irrigation source/method, water budget, profile id) with clean migration from v5. |
| `src/app/components/AgriTwinScreen.tsx` | **Replace / Rework** | Currently mixes inline EN/TA strings, lacks a 2D farm creation/zone editor as default view, lacks a single Farmer/Expert toggle, and shows `predict()` hardcoded synthetic metrics (`physics_rmse: 0.0112`, `hybrid_rmse: 0.0064`). |
| `src/app/components/AgriTwin3DCanvas.tsx` | **Reuse & Refactor** | Move into its own lazy-loaded 3D route/chunk, driven strictly by the v2 2D farm schema, with WebGL fallback to 2D and explicit layer provenance. |
| `src/app/components/WhatIfLabScreen.tsx` | **Retire / Leave Unused** | Superseded by Agri Twin v2. |
| `@capacitor/share`, `@capacitor/local-notifications` | **Add in Phase 5** | Currently absent from `package.json`. |

---

## 4. Defect Reproduction Status (D1–D10)

Command: `node scripts/reproduce_agri_twin_findings.mjs`

| ID | Description | Status at `485ac14` | Observed Evidence / Numbers |
| --- | --- | --- | --- |
| D1 | Recommended plan did not minimise displayed objective; infeasible not marked "Over budget" | **Fixed in engine** (re-verify in v2) | `Risk-Aware Zone Allocation (CVaR)` starred (`obj=11189.14`); `Baseline Fixed Schedule` (`water=84mm`, `overBudget=true`) and `Deficit Irrigation (20% Cut)` (`water=67.2mm`, `overBudget=true`) marked over budget. |
| D2 | CVaR-optimised strategy scored worse on CVaR than non-risk strategy | **Tie / identical rows** | Both `Risk-Aware Zone Allocation (CVaR)` and `Expected-Value Only Allocation` return `water=59.6mm`, `E[L]=6730.44`, `CVaR=7129.39`, `obj=11189.14`. |
| D3 | MC chart showed another strategy's distribution (Baseline instead of selected) | **Fixed in UI** (`reproduce` script shows old binding) | `reproduce_agri_twin_findings.mjs` prints baseline `{ E_L: 8200.3, CVaR_90: 9008.26, N: 1000 }` vs recommended `{ E_L: 6730.44, CVaR_90: 7129.39 }`; `tests/agri_twin_invariants.test.ts` confirms UI selector `resolveSelectedStrategy` tracks the selected row. |
| D4 | Synthetic metrics (`RMSE`, `MAPIE coverage`) displayed as results | **Reproduced** | `reproduce_agri_twin_findings.mjs` prints hardcoded `{ physics_rmse: 0.0112, hybrid_rmse: 0.0064, empirical_coverage: 0.91 }`. |
| D5 | Paddy modelled with soil-moisture percent instead of water depth | **Partially reproduced** | `stepPaddyPondedBalance` exists in `agriTwinMcEngine.ts`, but `ZoneState` and `AgriTwinScreen.tsx` still display primary state as moisture `%` (`0.31` / `31.0%`). |
| D6 | `CVaR@90%` computed from 120 scenarios (tail = 12) | **Fixed** | Current run uses `n_samples: 1000`, `tail_count: 100`, `mean_loss: 8200.3`, `se_mean: 13.77`, `cvar_90: 9008.26`, `se_cvar_tail: 16.71`. |
| D7 | `/api/v1/agri/optimize` HTTP 422 silent fallback leaving Risk-Aware & EV identical | **Half fixed** | FastAPI call removed from client user path & schema raised to `le=5000` in Group 4, **but** in the local engine `Risk-Aware` and `Expected-Value Only` still emit identical rows (`6730.44` / `7129.39`). |
| D8 | Sample-farm values (`N, P, K, moisture, farm name`) shown with no label | **Fixed in header/card** (expand to every metric in v2) | `AgriTwinScreen.tsx` displays `Sample farm (not your field)`, `Computed on this phone`, `Sample data`, `DEFAULT/SAMPLE`. |
| D9 | Chart axis labels rounded identically (`3k-3k`); clipped strategy table on phones | **Needs Phase 4 re-verification** | Will verify bin-edge rounding, Rs 100 rounding, and 360x800 card layout / RTL chart in Phase 4. |
| D10 | Jargon (`CVaR`, `conformal PI`, `hybrid forecast`) shown to farmers | **Partially fixed** | Farmer view uses `"Bad year (1 in 10)"`, but `AgriTwinScreen.tsx` still lacks a clean single Farmer/Expert toggle and uses inline non-i18n strings. |

---

## 5. `scripts/verify_gates.mjs` Output (Unchanged)

```text
THINAI IS NOT READY - failing gates: G1, G2, G3, G4, G5, G6, G7, G8, G9, G10.
```

---

## 6. NOT TESTED / NOT DONE in Phase 0
- **NOT DONE**: No code changes in Phase 0 (by specification).
- **NOT TESTED**: Emulator measurements, Playwright visual snapshots, axe checks, and real device performance (scheduled in Phases 1–6).
