# Agri Twin v2 — Simulation Model & Parameter Sources

> **Validation Status**: **NOT VALIDATED against field data.** Every parameter below not confirmed by a licensed agronomist is labelled **ASSUMED**.

## 1. Daily Water Balance Equations

### A. Paddy (Ponded Water Depth Model, mm)
Implemented in `stepPaddyDayV2` ([agriTwinSimV2.ts](file:///C:/Users/cswas/Documents/THINAI/src/services/agriTwinSimV2.ts)):

$$h_{t+1} = h_t + P_t + I_t - ET_{c,t} - D_{\text{perc},t} - O_{\text{bund},t}$$

- $h_t$: water depth relative to soil surface (mm); positive = standing water, negative = water table below surface in field water tube.
- $ET_{c,t} = K_c(\text{stage}) \cdot ET_{0,t}$ (FAO-56 Eq. 58, [FAO Irrigation and Drainage Paper 56](https://www.fao.org/3/x0490e/x0490e00.htm), Chapter 6).
- $D_{\text{perc},t}$: puddled percolation rate by soil type (`ASSUMED`).
- $O_{\text{bund},t} = \max(0, h_{\text{tentative}} - h_{\text{bund}})$ with $h_{\text{bund}} = 100\text{ mm}$ (`ASSUMED`).
- Safe AWD threshold: $-150\text{ mm}$ (15 cm below surface), referenced from [IRRI Rice Knowledge Bank — Alternate Wetting and Drying](http://www.knowledgebank.irri.org/training/fact-sheets/water-management/saving-water-alternate-wetting-drying-awd) and [TNAU Agritech Portal](https://agritech.tnau.ac.in/) (`UNVERIFIED` pending local agronomist sign-off).

### B. Dry Crops (Root-Zone Soil-Water Model, mm)
Implemented in `stepDryCropDayV2`:

$$S_{t+1} = S_t + P_t + I_t - R_t - ET_{c,t} - D_t$$

- $S_t = \theta_t \cdot Z_r$, clamped to $[\theta_{\text{wp}} Z_r, \theta_{\text{fc}} Z_r]$ (FAO-56 Chapter 8 soil-water balance).
- Stress index: $\max(0, (\theta_{\text{crit}} - \theta) / (\theta_{\text{crit}} - \theta_{\text{wp}}))$ where $\theta_{\text{crit}} = \theta_{\text{wp}} + 0.5(\theta_{\text{fc}} - \theta_{\text{wp}})$ (`ASSUMED`).

## 2. Parameters Table

| Parameter | Values | Status | Reference |
| --- | --- | --- | --- |
| Paddy $K_c$ by stage | Nursery 1.05, Transplanting 1.05, Tillering 1.15, Flowering 1.20, Grain Filling 1.05, Harvest 0.90 | **ASSUMED** | FAO-56 Table 12 (adapted) |
| Dry crop $K_c$ by stage | Sowing 0.40, Transplanting 0.55, Tillering 0.85, Flowering 1.15, Grain Filling 0.90, Harvest 0.55 | **ASSUMED** | FAO-56 Table 12 (generic illustrative) |
| Puddled percolation (mm/day) | Clay Loam 2.5, Alluvial 4.5, Sandy Loam 8.5, Black Cotton 1.8 | **ASSUMED** | IRRI / TNAU general texture ranges |
| Bund height (mm) | 100 | **ASSUMED** | Local paddy bund convention |
| Gross crop value (₹/ha) | 65,000 | **ASSUMED** | Illustrative loss scaling |

## 3. Monte Carlo & Objective Function
- Seeded Mulberry32 PRNG, `N >= 1000` scenarios sampling rain multiplier noise ($\sigma = 0.35$), $ET_0$ noise ($\sigma = 0.12$), $K_c$ noise ($\sigma = 0.08$), and percolation noise ($\sigma = 0.15$).
- Reports standard errors for $E[L]$, $\text{CVaR}_\alpha(L)$, and failure probability.
- Objective: $\min E[L] + \lambda \cdot \text{CVaR}_\alpha(L) + \mu \cdot \text{WaterUsed}$ over feasible plans ($\text{WaterUsed} \le \text{WaterBudget}$). Infeasible plans are retained and marked `overBudget: true`.

## 4. Fertiliser & Disease Spread Policy
- **Fertiliser what-if**: outputs **only** a relative `0..100` index labelled `ILLUSTRATIVE`. Zero doses or product names.
- **Disease spread**: **Omitted** in v2 rather than presenting an unvalidated toy simulation as a prediction.

## 5. External Reference Crop Model Licences
- `pyfao56` (USDA-ARS, Public Domain / CC0) — eligible for offline comparison. Not yet executed in this environment (`NOT DONE`).
- `AquaCrop-OSPy` (BSD-3-Clause) — eligible for offline comparison. Not yet executed in this environment (`NOT DONE`).
