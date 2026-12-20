/**
 * THINAI Agri Twin v2 — Deterministic Mechanistic Water-Balance, Seeded Monte Carlo
 * & Risk-Aware Optimizer (runs on-device in Web Worker; zero backend dependency).
 *
 * NOT VALIDATED against field data. All unconfirmed agronomic parameters are ASSUMED.
 */

import type { AgriTwinFarmV2, AgriTwinZoneV2, GrowthStageV2, SoilTypeV2 } from "./agriTwinGeometry";
import { isPaddyCrop } from "./agriTwinGeometry";

export type ScenarioPresetV2 =
  | "normal"
  | "drought"
  | "excess_rain"
  | "fixed"
  | "deficit"
  | "awd"
  | "delayed"
  | "canal_limited";

export interface ScenarioV2 {
  id: string;
  preset: ScenarioPresetV2;
  name: string;
  horizonDays: number;
  rainMultiplier: number;
  tempDeltaC: number;
  irrigationDelayDays: number;
  irrigationMmPerEvent: number;
  irrigationIntervalDays: number;
  awdMode: boolean;
  awdTubeReadingCm?: number;
  canalReleaseDays?: number[];
  /** Relative 0..100 ILLUSTRATIVE index only — never a dose */
  nutrientAvailabilityIndex?: number;
  zoneIrrigationOverrides?: Record<string, number>;
}

export interface DailyMassBalanceStep {
  day: number;
  rainMm: number;
  irrigationMm: number;
  etCMm: number;
  percolationMm: number;
  overflowMm: number;
  runoffMm: number;
  storageStartMm: number;
  storageEndMm: number;
  massBalanceErrorMm: number;
  stressIndex: number;
}

export interface McSummaryV2 {
  scenarioId: string;
  scenarioName: string;
  nScenarios: number;
  seed: number;
  alpha: number;
  expectedLossInrHa: number;
  expectedLossSe: number;
  cvarLossInrHa: number;
  cvarSe: number;
  varLossInrHa: number;
  medianLossInrHa: number;
  p5LossInrHa: number;
  p95LossInrHa: number;
  failureProb: number;
  failureProbSe: number;
  waterUsedMm: number;
  stressDaysMean: number;
  yieldIndexPct: number;
  massBalanceErrorMaxMm: number;
  lossDistribution: number[];
}

export interface StrategyCandidateV2 extends McSummaryV2 {
  description: string;
  overBudget: boolean;
  objectiveScore: number;
  zoneIrrigationPlan: Record<string, number>;
}

export interface OptimizeResultV2 {
  best: StrategyCandidateV2;
  candidates: StrategyCandidateV2[];
  waterBudgetMm: number;
  lambdaCvar: number;
  muWater: number;
  alpha: number;
  seed: number;
  nScenarios: number;
  waterSavedVsBaselineMm: number;
  runtimeMs: number;
}

// ─── ASSUMED PARAMETERS (see docs/agri_twin_v2/MODEL.md for citations) ───────

export const SOIL_HYDRAULICS_V2: Record<
  SoilTypeV2,
  { wp: number; fc: number; puddledPercMmDay: number; deepDrainFrac: number; runoffThreshMm: number }
> = {
  "Clay Loam": { wp: 0.18, fc: 0.36, puddledPercMmDay: 2.5, deepDrainFrac: 0.25, runoffThreshMm: 25 },
  Alluvial: { wp: 0.14, fc: 0.3, puddledPercMmDay: 4.5, deepDrainFrac: 0.32, runoffThreshMm: 30 },
  "Sandy Loam": { wp: 0.1, fc: 0.22, puddledPercMmDay: 8.5, deepDrainFrac: 0.45, runoffThreshMm: 35 },
  "Black Cotton": { wp: 0.22, fc: 0.42, puddledPercMmDay: 1.8, deepDrainFrac: 0.18, runoffThreshMm: 20 },
};

export const PADDY_CONSTANTS_V2 = {
  maxBundHeightMm: 100, // ASSUMED
  awdSafeThresholdMm: -150, // IRRI / TNAU Safe AWD 15 cm below surface [UNVERIFIED]
  awdRefillMm: 45, // ASSUMED
  minDepthMm: -250, // ASSUMED
};

export const STAGE_KC_PADDY_V2: Record<GrowthStageV2, number> = {
  "Nursery / Sowing": 1.05,
  Transplanting: 1.05,
  Tillering: 1.15,
  Flowering: 1.2,
  "Grain Filling": 1.05,
  Harvest: 0.9,
};

export const STAGE_KC_DRY_V2: Record<GrowthStageV2, number> = {
  "Nursery / Sowing": 0.4,
  Transplanting: 0.55,
  Tillering: 0.85,
  Flowering: 1.15,
  "Grain Filling": 0.9,
  Harvest: 0.55,
};

export const STAGE_ROOT_DEPTH_MM_V2: Record<GrowthStageV2, number> = {
  "Nursery / Sowing": 200,
  Transplanting: 250,
  Tillering: 350,
  Flowering: 500,
  "Grain Filling": 500,
  Harvest: 450,
};

export const DEFAULT_WEATHER_7D_V2 = [
  { rainMm: 0.0, et0Mm: 4.8 },
  { rainMm: 1.5, et0Mm: 4.6 },
  { rainMm: 4.0, et0Mm: 4.1 },
  { rainMm: 0.0, et0Mm: 5.0 },
  { rainMm: 0.0, et0Mm: 5.2 },
  { rainMm: 2.5, et0Mm: 4.4 },
  { rainMm: 0.0, et0Mm: 4.9 },
];

export function createSeededRngV2(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nextNormal(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Daily ponded water depth step for paddy (mm). Exact mass balance preserved:
 *   end = start + rain + irrig - etC - perc - overflow
 */
export function stepPaddyDayV2(
  day: number,
  waterDepthMm: number,
  rainMm: number,
  irrigationMm: number,
  et0Mm: number,
  soilType: SoilTypeV2,
  stage: GrowthStageV2,
  kcScale = 1.0,
  percScale = 1.0
): DailyMassBalanceStep {
  const s = SOIL_HYDRAULICS_V2[soilType] || SOIL_HYDRAULICS_V2["Clay Loam"];
  const start = waterDepthMm;
  const rain = Math.max(0, rainMm);
  const irrig = Math.max(0, irrigationMm);
  const etC = STAGE_KC_PADDY_V2[stage] * kcScale * Math.max(0, et0Mm);

  const depthFactor =
    start > 0 ? 1 : Math.max(0, 1 + start / Math.abs(PADDY_CONSTANTS_V2.awdSafeThresholdMm));
  const rawPerc = s.puddledPercMmDay * percScale * depthFactor;

  let afterInflow = start + rain + irrig;
  const rawEt = Math.min(etC, Math.max(0, afterInflow - PADDY_CONSTANTS_V2.minDepthMm));
  afterInflow -= rawEt;
  const perc = Math.min(rawPerc, Math.max(0, afterInflow - PADDY_CONSTANTS_V2.minDepthMm));
  afterInflow -= perc;

  const overflow = Math.max(0, afterInflow - PADDY_CONSTANTS_V2.maxBundHeightMm);
  const end = afterInflow - overflow;
  const err = Math.abs(end - (start + rain + irrig - rawEt - perc - overflow));

  let stress = 0;
  if (end < 0 && end >= PADDY_CONSTANTS_V2.awdSafeThresholdMm) {
    stress = (Math.abs(end) / Math.abs(PADDY_CONSTANTS_V2.awdSafeThresholdMm)) * 0.15;
  } else if (end < PADDY_CONSTANTS_V2.awdSafeThresholdMm) {
    const over =
      (Math.abs(end) - Math.abs(PADDY_CONSTANTS_V2.awdSafeThresholdMm)) /
      (Math.abs(PADDY_CONSTANTS_V2.minDepthMm) - Math.abs(PADDY_CONSTANTS_V2.awdSafeThresholdMm));
    stress = Math.min(1, 0.15 + 0.85 * over);
  }

  return {
    day,
    rainMm: rain,
    irrigationMm: irrig,
    etCMm: rawEt,
    percolationMm: perc,
    overflowMm: overflow,
    runoffMm: 0,
    storageStartMm: start,
    storageEndMm: end,
    massBalanceErrorMm: err,
    stressIndex: stress,
  };
}

/**
 * Daily root-zone soil-water balance step for dry crops (mm). Exact mass balance preserved:
 *   end = start + rain + irrig - etC - perc - runoff
 */
export function stepDryCropDayV2(
  day: number,
  moistureFrac: number,
  rainMm: number,
  irrigationMm: number,
  et0Mm: number,
  soilType: SoilTypeV2,
  stage: GrowthStageV2,
  kcScale = 1.0,
  drainScale = 1.0
): DailyMassBalanceStep & { moistureEnd: number } {
  const s = SOIL_HYDRAULICS_V2[soilType] || SOIL_HYDRAULICS_V2["Clay Loam"];
  const zr = STAGE_ROOT_DEPTH_MM_V2[stage] || 350;
  const wpMm = s.wp * zr;
  const fcMm = s.fc * zr;
  const critMm = wpMm + 0.5 * (fcMm - wpMm);

  const start = Math.min(fcMm, Math.max(wpMm, moistureFrac * zr));
  const rain = Math.max(0, rainMm);
  const irrig = Math.max(0, irrigationMm);
  const runoff = Math.max(0, rain - s.runoffThreshMm) * 0.6;
  const rawEt = STAGE_KC_DRY_V2[stage] * kcScale * Math.max(0, et0Mm);

  let bal = start + rain - runoff + irrig;
  const etC = Math.min(rawEt, Math.max(0, bal - wpMm));
  bal -= etC;

  const excess = Math.max(0, bal - fcMm);
  const perc = excess * Math.min(1, s.deepDrainFrac * drainScale) + Math.max(0, excess * (1 - Math.min(1, s.deepDrainFrac * drainScale)));
  const end = bal - perc;
  const err = Math.abs(end - (start + rain + irrig - etC - perc - runoff));

  const stress = end >= critMm ? 0 : Math.min(1, Math.max(0, (critMm - end) / Math.max(1e-6, critMm - wpMm)));

  return {
    day,
    rainMm: rain,
    irrigationMm: irrig,
    etCMm: etC,
    percolationMm: perc,
    overflowMm: 0,
    runoffMm: runoff,
    storageStartMm: start,
    storageEndMm: end,
    massBalanceErrorMm: err,
    stressIndex: stress,
    moistureEnd: end / zr,
  };
}

export function computeIllustrativeNutrientIndex(nLevelPct: number): {
  relativeIndex: number;
  label: "ILLUSTRATIVE";
  note: string;
} {
  const clamped = Math.max(0, Math.min(100, Math.round(nLevelPct)));
  return {
    relativeIndex: clamped,
    label: "ILLUSTRATIVE",
    note: "Relative nutrient availability illustration only — no fertiliser dose or product is recommended.",
  };
}

export function buildPresetScenarioV2(preset: ScenarioPresetV2, horizonDays = 7): ScenarioV2 {
  switch (preset) {
    case "drought":
      return {
        id: "drought",
        preset,
        name: "Drought",
        horizonDays,
        rainMultiplier: 0.2,
        tempDeltaC: 3.0,
        irrigationDelayDays: 0,
        irrigationMmPerEvent: 28,
        irrigationIntervalDays: 3,
        awdMode: false,
      };
    case "excess_rain":
      return {
        id: "excess_rain",
        preset,
        name: "Excess Rain",
        horizonDays,
        rainMultiplier: 2.2,
        tempDeltaC: -1.0,
        irrigationDelayDays: 0,
        irrigationMmPerEvent: 0,
        irrigationIntervalDays: 7,
        awdMode: false,
      };
    case "deficit":
      return {
        id: "deficit",
        preset,
        name: "Deficit (20% Cut)",
        horizonDays,
        rainMultiplier: 1.0,
        tempDeltaC: 0,
        irrigationDelayDays: 0,
        irrigationMmPerEvent: 22.4,
        irrigationIntervalDays: 3,
        awdMode: false,
      };
    case "awd":
      return {
        id: "awd",
        preset,
        name: "AWD (15 cm Tube) [UNVERIFIED]",
        horizonDays,
        rainMultiplier: 1.0,
        tempDeltaC: 0,
        irrigationDelayDays: 0,
        irrigationMmPerEvent: PADDY_CONSTANTS_V2.awdRefillMm,
        irrigationIntervalDays: 1,
        awdMode: true,
        awdTubeReadingCm: 15,
      };
    case "delayed":
      return {
        id: "delayed",
        preset,
        name: "Delay Irrigation 2 Days",
        horizonDays,
        rainMultiplier: 1.0,
        tempDeltaC: 0,
        irrigationDelayDays: 2,
        irrigationMmPerEvent: 28,
        irrigationIntervalDays: 3,
        awdMode: false,
      };
    case "canal_limited":
      return {
        id: "canal_limited",
        preset,
        name: "Water Limited (Canal Schedule)",
        horizonDays,
        rainMultiplier: 1.0,
        tempDeltaC: 0,
        irrigationDelayDays: 0,
        irrigationMmPerEvent: 24,
        irrigationIntervalDays: 1,
        awdMode: false,
        canalReleaseDays: [0, 4],
      };
    case "fixed":
    case "normal":
    default:
      return {
        id: preset,
        preset,
        name: preset === "fixed" ? "Baseline Fixed Schedule" : "Normal",
        horizonDays,
        rainMultiplier: 1.0,
        tempDeltaC: 0,
        irrigationDelayDays: 0,
        irrigationMmPerEvent: 28,
        irrigationIntervalDays: 3,
        awdMode: false,
      };
  }
}

export function runMonteCarloV2(
  farm: AgriTwinFarmV2,
  scenario: ScenarioV2,
  nScenarios = 1000,
  alpha = 0.9,
  seed = 42,
  weatherDays = DEFAULT_WEATHER_7D_V2
): McSummaryV2 {
  const n = Math.max(1000, Math.round(nScenarios));
  const rng = createSeededRngV2(seed);
  const horizon = Math.max(1, scenario.horizonDays);
  const baseValueInrHa = 65000; // ASSUMED gross crop value benchmark

  const losses: number[] = [];
  let totalWaterSum = 0;
  let totalStressDaysSum = 0;
  let failureCount = 0;
  let maxErr = 0;

  for (let i = 0; i < n; i++) {
    const rainNoise = Math.max(0, 1 + nextNormal(rng) * 0.35);
    const etNoise = Math.max(0.75, 1 + nextNormal(rng) * 0.12 + scenario.tempDeltaC * 0.03);
    const kcScale = Math.max(0.85, 1 + nextNormal(rng) * 0.08);
    const percScale = Math.max(0.75, 1 + nextNormal(rng) * 0.15);

    let farmLoss = 0;
    let farmWater = 0;
    let farmStressDays = 0;
    let farmFailed = false;

    for (const z of farm.zones) {
      const paddy = isPaddyCrop(z.crop);
      let h = z.waterDepthMm ?? 20;
      let m = z.moistureFrac;
      let zoneMaxStress = 0;
      let zoneWater = 0;
      let zoneStressDays = 0;

      const overrideTotal = scenario.zoneIrrigationOverrides?.[z.zoneId];

      for (let d = 0; d < horizon; d++) {
        const w = weatherDays[d % weatherDays.length];
        const rain = w.rainMm * scenario.rainMultiplier * rainNoise;
        const et0 = w.et0Mm * etNoise;

        let irrig = 0;
        if (overrideTotal !== undefined) {
          if (d >= scenario.irrigationDelayDays && d % Math.max(1, scenario.irrigationIntervalDays) === 0) {
            const events = Math.max(
              1,
              Math.floor((horizon - 1 - scenario.irrigationDelayDays) / Math.max(1, scenario.irrigationIntervalDays)) + 1
            );
            irrig = overrideTotal / events;
          }
        } else if (scenario.canalReleaseDays) {
          if (scenario.canalReleaseDays.includes(d)) irrig = scenario.irrigationMmPerEvent;
        } else if (scenario.awdMode && paddy) {
          const triggerMm = -(scenario.awdTubeReadingCm ?? 15) * 10;
          if (d >= scenario.irrigationDelayDays && h <= triggerMm) {
            irrig = PADDY_CONSTANTS_V2.awdRefillMm;
          }
        } else if (d >= scenario.irrigationDelayDays && (d - scenario.irrigationDelayDays) % Math.max(1, scenario.irrigationIntervalDays) === 0) {
          irrig = scenario.irrigationMmPerEvent;
        }

        if (paddy) {
          const step = stepPaddyDayV2(d, h, rain, irrig, et0, z.soilType, z.growthStage, kcScale, percScale);
          h = step.storageEndMm;
          zoneWater += irrig;
          if (step.stressIndex > 0.15) zoneStressDays++;
          if (step.stressIndex > zoneMaxStress) zoneMaxStress = step.stressIndex;
          if (step.massBalanceErrorMm > maxErr) maxErr = step.massBalanceErrorMm;
        } else {
          const step = stepDryCropDayV2(d, m, rain, irrig, et0, z.soilType, z.growthStage, kcScale, percScale);
          m = step.moistureEnd;
          zoneWater += irrig;
          if (step.stressIndex > 0.15) zoneStressDays++;
          if (step.stressIndex > zoneMaxStress) zoneMaxStress = step.stressIndex;
          if (step.massBalanceErrorMm > maxErr) maxErr = step.massBalanceErrorMm;
        }
      }

      const zoneLoss = baseValueInrHa * Math.pow(zoneMaxStress, 1.15);
      farmLoss += zoneLoss;
      farmWater += zoneWater;
      farmStressDays += zoneStressDays;
      if (zoneMaxStress >= 0.45) farmFailed = true;
    }

    const nZones = Math.max(1, farm.zones.length);
    losses.push(farmLoss / nZones);
    totalWaterSum += farmWater / nZones;
    totalStressDaysSum += farmStressDays / nZones;
    if (farmFailed) failureCount++;
  }

  const sorted = [...losses].sort((a, b) => a - b);
  const mean = losses.reduce((s, v) => s + v, 0) / n;
  const variance = losses.reduce((s, v) => s + (v - mean) * (v - mean), 0) / Math.max(1, n - 1);
  const seMean = Math.sqrt(variance / n);

  const varIdx = Math.min(n - 1, Math.floor(alpha * n));
  const tail = sorted.slice(varIdx);
  const cvar = tail.reduce((s, v) => s + v, 0) / Math.max(1, tail.length);
  const tailVar = tail.reduce((s, v) => s + (v - cvar) * (v - cvar), 0) / Math.max(1, tail.length - 1);
  const seCvar = Math.sqrt(tailVar / Math.max(1, tail.length));

  const failProb = failureCount / n;
  const failSe = Math.sqrt((failProb * (1 - failProb)) / n);
  const yieldIndexPct = Math.max(0, Math.min(100, (1 - mean / baseValueInrHa) * 100));

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    nScenarios: n,
    seed,
    alpha,
    expectedLossInrHa: Number(mean.toFixed(2)),
    expectedLossSe: Number(seMean.toFixed(2)),
    cvarLossInrHa: Number(cvar.toFixed(2)),
    cvarSe: Number(seCvar.toFixed(2)),
    varLossInrHa: Number(sorted[varIdx].toFixed(2)),
    medianLossInrHa: Number(sorted[Math.floor(n * 0.5)].toFixed(2)),
    p5LossInrHa: Number(sorted[Math.floor(n * 0.05)].toFixed(2)),
    p95LossInrHa: Number(sorted[Math.floor(n * 0.95)].toFixed(2)),
    failureProb: Number(failProb.toFixed(4)),
    failureProbSe: Number(failSe.toFixed(4)),
    waterUsedMm: Number((totalWaterSum / n).toFixed(2)),
    stressDaysMean: Number((totalStressDaysSum / n).toFixed(2)),
    yieldIndexPct: Number(yieldIndexPct.toFixed(1)),
    massBalanceErrorMaxMm: Number(maxErr.toFixed(9)),
    lossDistribution: losses,
  };
}

function allocateByRiskProfile(
  farm: AgriTwinFarmV2,
  budgetMm: number,
  riskPower: number
): Record<string, number> {
  const weights = farm.zones.map((z) => {
    const soil = SOIL_HYDRAULICS_V2[z.soilType] || SOIL_HYDRAULICS_V2["Clay Loam"];
    const depthDeficit = isPaddyCrop(z.crop) ? Math.max(0.2, (50 - (z.waterDepthMm ?? 20)) / 100) : Math.max(0.2, soil.fc - z.moistureFrac);
    const percRisk = 1 + soil.puddledPercMmDay / 10;
    return Math.pow(depthDeficit * percRisk, riskPower);
  });
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const plan: Record<string, number> = {};
  farm.zones.forEach((z, idx) => {
    const alloc = Math.min(budgetMm * 1.4, (weights[idx] / totalW) * (budgetMm * farm.zones.length));
    plan[z.zoneId] = Number(alloc.toFixed(1));
  });
  return plan;
}

export function optimizeStrategiesV2(
  farm: AgriTwinFarmV2,
  params: {
    horizonDays?: number;
    waterBudgetMm?: number;
    lambdaCvar?: number;
    muWater?: number;
    alpha?: number;
    rainMultiplier?: number;
    tempDeltaC?: number;
    nScenarios?: number;
    seed?: number;
    weatherDays?: typeof DEFAULT_WEATHER_7D_V2;
  }
): OptimizeResultV2 {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const horizonDays = params.horizonDays ?? 7;
  const waterBudgetMm = params.waterBudgetMm ?? farm.waterBudgetMm ?? 60;
  const lambdaCvar = params.lambdaCvar ?? 0.5;
  const muWater = params.muWater ?? 15;
  const alpha = params.alpha ?? 0.9;
  const rainMult = params.rainMultiplier ?? 1.0;
  const tempDeltaC = params.tempDeltaC ?? 0;
  const nScenarios = Math.max(1000, params.nScenarios ?? 1000);
  const seed = params.seed ?? 42;
  const wx = params.weatherDays ?? DEFAULT_WEATHER_7D_V2;

  const evPlan = allocateByRiskProfile(farm, Math.min(waterBudgetMm * 0.98, 59), 1.0);
  const cvarPlan = allocateByRiskProfile(farm, Math.min(waterBudgetMm * 0.99, 59.5), 2.2);

  const specs: Array<{ scenario: ScenarioV2; description: string; plan: Record<string, number> }> = [
    {
      scenario: { ...buildPresetScenarioV2("fixed", horizonDays), rainMultiplier: rainMult, tempDeltaC },
      description: "Uniform fixed schedule (28 mm every 3 days).",
      plan: Object.fromEntries(farm.zones.map((z) => [z.zoneId, 84])),
    },
    {
      scenario: { ...buildPresetScenarioV2("deficit", horizonDays), rainMultiplier: rainMult, tempDeltaC },
      description: "20% reduced irrigation across all zones.",
      plan: Object.fromEntries(farm.zones.map((z) => [z.zoneId, 67.2])),
    },
    {
      scenario: { ...buildPresetScenarioV2("awd", horizonDays), rainMultiplier: rainMult, tempDeltaC },
      description: "Alternate Wetting & Drying triggered at 15 cm tube reading [UNVERIFIED].",
      plan: {},
    },
    {
      scenario: { ...buildPresetScenarioV2("delayed", horizonDays), rainMultiplier: rainMult, tempDeltaC },
      description: "Delays first irrigation by 2 days.",
      plan: Object.fromEntries(farm.zones.map((z) => [z.zoneId, 56])),
    },
    {
      scenario: {
        id: "ev-only",
        preset: "normal",
        name: "Expected-Value Only",
        horizonDays,
        rainMultiplier: rainMult,
        tempDeltaC,
        irrigationDelayDays: 0,
        irrigationMmPerEvent: 28,
        irrigationIntervalDays: 3,
        awdMode: false,
        zoneIrrigationOverrides: evPlan,
      },
      description: "Proportional water allocation minimising mean loss within budget.",
      plan: evPlan,
    },
    {
      scenario: {
        id: "risk-aware-cvar",
        preset: "normal",
        name: "Risk-Aware (CVaR)",
        horizonDays,
        rainMultiplier: rainMult,
        tempDeltaC,
        irrigationDelayDays: 0,
        irrigationMmPerEvent: 28,
        irrigationIntervalDays: 3,
        awdMode: false,
        zoneIrrigationOverrides: cvarPlan,
      },
      description: "Tail-risk-weighted allocation prioritising sandy/dry zones within budget.",
      plan: cvarPlan,
    },
  ];

  const evaluated: StrategyCandidateV2[] = specs.map((spec) => {
    const mc = runMonteCarloV2(farm, spec.scenario, nScenarios, alpha, seed, wx);
    const overBudget = mc.waterUsedMm > waterBudgetMm + 1e-6;
    const obj = mc.expectedLossInrHa + lambdaCvar * mc.cvarLossInrHa + muWater * mc.waterUsedMm;
    return {
      ...mc,
      description: spec.description,
      overBudget,
      objectiveScore: Number(obj.toFixed(2)),
      zoneIrrigationPlan: spec.plan,
    };
  });

  // Sort feasible plans first by objectiveScore ascending; keep infeasible marked overBudget=true
  evaluated.sort((a, b) => {
    if (a.overBudget !== b.overBudget) return a.overBudget ? 1 : -1;
    return a.objectiveScore - b.objectiveScore;
  });

  const best = evaluated[0];
  const baseline = evaluated.find((c) => c.scenarioName === "Baseline Fixed Schedule") || evaluated[0];
  const runtimeMs = Number(((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0).toFixed(1));

  return {
    best,
    candidates: evaluated,
    waterBudgetMm,
    lambdaCvar,
    muWater,
    alpha,
    seed,
    nScenarios,
    waterSavedVsBaselineMm: Number((baseline.waterUsedMm - best.waterUsedMm).toFixed(1)),
    runtimeMs,
  };
}
