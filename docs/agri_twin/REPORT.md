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
