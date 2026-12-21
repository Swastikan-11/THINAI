# THINAI Agri Twin v2 — Final Phase 6 Report

- **Branch**: `feature/agri-twin-v2`
- **Final Code Commit SHA**: `83c0aec3cedef80204e6b6a4de77ea` (exact: `83c0aec3cedef80204e6b52f1e18f267f89957e0`)
- **Date**: `2026-12-21`

---

## 1. Phase Commit History
| Phase | Commit SHA | Summary |
| --- | --- | --- |
| Phase 0 | `baf1b8afb030dd3beb3447d35429b959e03ed41f` | Read-only inspection report (`docs/agri_twin_v2/PHASE0.md`) |
| Phase 1 | `2f620293afd331732ea997871411410861394dc2` | Typed v2 farm schema (Dexie v6), geometry service, default 2D farm map/editor, EN/TA/UR screenshots |
| Phase 2 | `80a48c6d64e99de77878c91cd2b187f948983c83` | Optional lazy-loaded `AgriTwin3DView`, 5 layers + matching legends, WebGL/low-end 2D fallback |
| Phase 3 | `ce31471782170546cf9240fa353ae5ba0d91ca14` | Mechanistic paddy/dry-crop water balance, seeded MC (`N>=1000`), Web Worker, optimizer v2, `MODEL.md` |
| Phase 4 | `9748324b204c1743311ddac9c98d904a40b083ed` | 3-scenario side-by-side compare, single Farmer/Expert toggle, strategy cards, ₹100-rounded histogram |
| Phase 5 | `f8b0bd3cfc6e72febd33a0305b826680c51f0f89` | Template recommendations (WHAT/WHY/WHEN/CONFIDENCE/RISK/BENEFIT), central advice guard, Why-this-plan, share, offline reminders |
| Phase 6 | `83c0aec3cedef80204e6b52f1e18f267f89957e0` | Delete-my-farm-data privacy helper + profile isolation tests, axe `dl`/`dlitem` fix, 14px Recharts labels, Phase 6 screenshots |

---

## 2. Test & Audit Counts
- **`npx vitest run` (full suite)**: `48 passed (48)` test files, `280 passed (280)` tests
  - Includes v2 suites: `agri_twin_v2_geometry.test.ts` (5), `agri_twin_v2_3d.test.ts` (2), `agri_twin_v2_sim.test.ts` (5), `agri_twin_v2_risk.test.ts` (3), `agri_twin_v2_rec.test.ts` (2), `agri_twin_v2_privacy.test.ts` (2)
- **`node scripts/audit_a11y_tokens.mjs --fail`**: `sub14Count: 0`, `sub44Count: 0`
- **`node scripts/check_jsx_i18n_lint.mjs`**: `checkedFiles: 3`, `violations: []`
- **`npx tsc --noEmit`**: Passed (0 errors)
- **`npx playwright test --project=production-preview`**: `1 passed (22.0s)` (`e2e\production_smoke.spec.ts:21:3`)
- **Browser-measured accessibility + `@axe-core/playwright` (`vite preview`, 360×800, EN/TA/UR)**:
  - Before fix: `minComputedFontPx: 11`, `axeViolations`: `definition-list` (serious, 1), `dlitem` (serious, 4)
  - After fix: `buttonCount: 32`, `smallTargetsUnder44px: 0`, `minButtonHeightPx: 44`, `minComputedFontPx: 14`, `axeViolations: []`

---

## 3. Bundle Sizes (`dist/`, gzip)
| Asset | Baseline (Phase 0 / Group 7) | Final (Phase 6) |
| --- | ---: | ---: |
| `dist/index.html` | `1.35 kB` (`0.63 kB` gzip) | `1.35 kB` (`0.62 kB` gzip) |
| Initial `index-*.js` | `1,133.27 kB` (`310.41 kB` gzip) | `1,161.85 kB` (`317.98 kB` gzip) |
| `AgriTwinScreen-*.js` | `55.86 kB` (`15.64 kB` gzip) | `86.99 kB` (`24.60 kB` gzip) |
| `AgriTwin3DView-*.js` (lazy) | — | `9.89 kB` (`3.96 kB` gzip) |
| `AgriTwin3DCanvas-*.js` (lazy) | — | `19.40 kB` (`5.55 kB` gzip) |
| `vendor-three-*.js` (lazy chunk) | `915.17 kB` (`245.75 kB` gzip) | `915.17 kB` (`245.76 kB` gzip) |

Note: `vendor-three` is split into its own chunk rather than statically bundled into `index-*.js`, though Vite still emits a `modulepreload` entry in `dist/index.html`.

---

## 4. Defect Resolution Table (D1–D10)
| ID | Defect | Status | Fixed-In SHA / Evidence |
| --- | --- | --- | --- |
| D1 | Recommended plan did not minimise objective; infeasible not marked "Over budget" | Fixed | `ce31471` (`optimizeStrategiesV2` sorts feasible first, keeps `overBudget: true`) |
| D2 | CVaR-optimised strategy scored worse / tied non-risk strategy | Fixed | `ce31471` (distinct allocation weights verified in `agri_twin_v2_sim.test.ts`) |
| D3 | MC chart showed Baseline instead of selected strategy | Fixed | `9748324` (`activeStrategy` drives `buildHistogramBinsV2` directly) |
| D4 | Synthetic RMSE / MAPIE metrics shown as results | Excluded from v2 UI | `9748324` / `f8b0bd3` (v2 UI shows only `MODEL ESTIMATE`, `SE`, `N=1000`, `seed`) |
| D5 | Paddy modelled with soil-moisture percent instead of water depth | Fixed | `2f62029`, `ce31471` (`waterDepthMm` in mm via `stepPaddyDayV2`) |
| D6 | `CVaR@90%` computed from 120 scenarios (tail = 12) | Fixed | `ce31471` (`N >= 1000`, SEs for `E[L]`, `CVaR`, and `failureProb`) |
| D7 | `/api/v1/agri/optimize` HTTP 422 silent fallback leaving rows identical | Fixed | On-device default (`f4a818d` on `fix/phase-b-baseline`) + distinct v2 allocations (`ce31471`) |
| D8 | Sample-farm values shown with no label | Fixed | `2f62029`, `9748324`, `f8b0bd3` (`SAMPLE`, `ASSUMED`, `MODEL ESTIMATE`, `FORECAST`, `MEASURED`) |
| D9 | Chart labels rounded identically (`3k-3k`); clipped strategy table | Fixed | `9748324` (`buildHistogramBinsV2` distinct ₹100-rounded bins + strategy cards) |
| D10 | Jargon shown to farmers | Fixed | `9748324` (Farmer view default with plain labels + single toggle to Expert view) |

---

## 5. On-Screen Number Provenance Labels
- Farm dimensions, zone areas, sample paddy depths, canal, slope: **`SAMPLE`** (demo farm) or **`MEASURED`** (farmer-entered)
- Elevation from Open-Meteo (only when online + GPS consent): **`FORECAST`**
- Weather rain/ET0 timestamp: **`FORECAST`** (or `"Default sample weather (offline)"` when offline)
- FAO-56 stage `Kc`, percolation rates, bund height (`100 mm`), gross value (`₹65,000/ha`): **`ASSUMED`**
- Yield index, stress days, bad-year loss, likely range, water saved: **`MODEL ESTIMATE`**
- Relative nutrient availability index (optional what-if): **`ILLUSTRATIVE`** (zero doses/products)

---

## 6. NOT DONE / NOT TESTED & Open Issues
- **NOT DONE**: Native Android Share (`@capacitor/share`) and local notification alarms (`@capacitor/local-notifications`) — neither package is installed in `package.json`; web `navigator.share`/clipboard and offline `localStorage` reminders are active.
- **NOT DONE**: Offline reference comparison against `pyfao56` / `AquaCrop-OSPy` (licences documented in `docs/agri_twin_v2/MODEL.md`).
- **NOT TESTED**: Low-end Android emulator FPS, memory, Web Worker timings, APK rebuild via CI, and API 36 emulator walkthrough (`adb/emulator unavailable in this shell`).
- **NOT TESTED**: Real phone performance, real sunlight readability, real farmers, and real rural networks.
- **NOT VALIDATED**: Agronomic model is **NOT VALIDATED against field data**.
- **Open issue**: Under the automated Guest login flow, the Guest button resets the session profile language to English (`dir: "ltr"`) in the Phase 6 browser audit script; switching to Urdu inside the app's Language Selector sets `dir="rtl"`.
- **Open issue**: Vite emits a `modulepreload` tag for `vendor-three` in `dist/index.html` even though it is split out of `index-*.js`.

---

## 7. Decisions Needed From You
1. Whether to install `@capacitor/share` and `@capacitor/local-notifications` for native Android share sheet & OS notification alarms.
2. Whether to disable Vite `modulePreload` for `vendor-three` in `vite.config.ts`.
3. Whether to trigger a CI Android APK release build from `feature/agri-twin-v2`.

---

## 8. `scripts/verify_gates.mjs` Output (Unchanged)
```text
THINAI IS NOT READY - failing gates: G1, G2, G3, G4, G5, G6, G7, G8, G9, G10.
```
