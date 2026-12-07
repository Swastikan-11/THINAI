# Agri Twin — Phase 4 Ideas & Feasibility Notes

> **Status**: **novelty NOT VERIFIED** — none of the features listed below are claimed to be novel.

---

## 1. Implemented Phase 4 Features (novelty NOT VERIFIED)
1. **Template-Based "Why this plan?" Explainer (English & Tamil)** — `buildWhyThisPlanExplainer` in `src/services/agriTwinTemplates.ts`. Deterministic template built strictly from computed optimizer outputs (no LLM).
2. **Offline Local Irrigation Reminders** — `scheduleIrrigationReminder` in `src/services/agriTwinReminders.ts`. Uses Capacitor `LocalNotifications` on native builds and falls back to offline `localStorage` scheduling in browser. (**NOT TESTED on Android emulator** — no emulator running / `adb` unavailable).
3. **"Where should I measure next?" (Value of Information)** — `computeValueOfInformationZone` in `src/services/agriTwinService.ts`. Ranks zones by conformal prediction interval width divided by distance to critical moisture threshold.
4. **Canal / Tank Release Scenario Preset** — `"Canal / Tank Release"` preset in `src/app/components/AgriTwinScreen.tsx` (`delayDays: 1`, `waterBudget: 75 mm`, `irrigMm: 38 mm`).
5. **Consented Extension Officer Scenario Sharing** — `shareScenarioWithOfficer` in `src/services/agriTwinReminders.ts`. Requires explicit farmer checkbox consent before queueing a share payload in Dexie `syncQueue`.

---

## 2. Satellite Vegetation Layer (NDVI / NDWI) — Feasibility Note (Not Implemented)
**novelty NOT VERIFIED**

### Candidate Free-Tier Data Sources & Limits
| Provider / Dataset | Spatial Resolution | Revisit / Latency | Free-Tier Limits & Constraints |
| :--- | :--- | :--- | :--- |
| **Copernicus Data Space Ecosystem (Sentinel-2 L2A)** | 10 m (Bands B04, B08, B03, B11) | 5 days (2-satellite constellation) | Free registration; ~1,000–2,000 processing units/month on Sentinel Hub Process API; **cloud cover during monsoon** (June–Nov in Tamil Nadu paddy seasons) frequently obscures optical scenes. |
| **Google Earth Engine (Non-Commercial / Academic)** | 10 m (Sentinel-2) / 30 m (Landsat 8/9) | 5–16 days | Free for non-commercial research only; commercial deployment requires paid Earth Engine licensing. |
| **NASA POWER / MODIS (MOD13Q1)** | 250 m (MODIS NDVI) / 0.5° (POWER) | 16-day composite (MODIS) | Too coarse (`250 m` = 6.25 ha per pixel) to resolve sub-field `4×4` zones on typical 0.5–2 ha Indian smallholder paddy plots. |

### Feasibility Verdict for THINAI
- **Viable at 10 m resolution** (Sentinel-2 L2A) only for farms >= ~0.4 ha (4×40 m pixels), and requires **SAR (Sentinel-1 VV/VH)** or cloud-masking fallback during monsoon months when optical NDVI is unavailable.
- **Recommendation**: Keep satellite vegetation as an optional backend enrichment job rather than a blocking dependency for daily irrigation decisions.
