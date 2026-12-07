/**
 * Deterministic Seeded Monte Carlo & Water-Balance Engine for THINAI Agri Twin.
 * Shared by the browser Web Worker (src/workers/agriTwinMcWorker.ts) and
 * synchronous fallback (tests / non-Worker environments).
 */

export interface McZoneInput {
  zone_id: string;
  name: string;
  soil_type: string;
  crop: string;
  stage: string;
  moisture: number;
  theta_wp: number;
  theta_fc: number;
  theta_crit: number;
}

export interface McScenarioInput {
  name: string;
  horizon_days: number;
  irrigation_delay_days: number;
  irrigation_mm_per_event: number;
  irrigation_interval_days: number;
  zone_irrigation_overrides?: Record<string, number>;
  rainfall_multiplier: number;
  fertilizer_n_kg_ha: number;
  crop_override?: string;
}

export interface McRiskOutput {
  scenario_name: string;
  n_monte_carlo: number;
  seed: number;
  alpha: number;
  expected_loss_inr_ha: number;
  expected_loss_se: number;
  cvar_loss_inr_ha: number;
  cvar_se: number;
  var_loss_inr_ha: number;
  interval_90_lower: number;
  interval_90_upper: number;
  crop_failure_prob: number;
  loss_distribution: number[];
}

export const SOIL_CFG: Record<string, { wp: number; fc: number; drain: number; runoffThresh: number }> = {
  "Clay Loam": { wp: 0.18, fc: 0.36, drain: 0.25, runoffThresh: 25 },
  "Sandy Loam": { wp: 0.10, fc: 0.22, drain: 0.45, runoffThresh: 35 },
  Alluvial: { wp: 0.14, fc: 0.30, drain: 0.32, runoffThresh: 30 },
  "Black Cotton": { wp: 0.22, fc: 0.42, drain: 0.18, runoffThresh: 20 },
};

/**
 * Seeded 32-bit PRNG (Mulberry32) for reproducible Monte Carlo rollouts.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export function computeLocalStress(theta: number, soilType: string): number {
  const s = SOIL_CFG[soilType] || SOIL_CFG["Clay Loam"];
  const crit = s.fc - 0.3 * (s.fc - s.wp);
  const raw = (crit - theta) / Math.max(1e-6, crit - s.wp);
  return Number(Math.min(1, Math.max(0, raw)).toFixed(4));
}

export function stepLocalWaterBalance(
  thetaT: number,
  precipMm: number,
  irrigMm: number,
  et0Mm: number,
  soilType: string
): { thetaNext: number; etC: number; stress: number } {
  const s = SOIL_CFG[soilType] || SOIL_CFG["Clay Loam"];
  const kc = 1.15;
  const zr = 250;
  const etC = kc * Math.max(0, et0Mm);
  const runoff = Math.max(0, precipMm - s.runoffThresh) * 0.45;
  let tentative = thetaT + (precipMm + irrigMm - etC - runoff) / zr;
  if (tentative > s.fc) {
    tentative -= ((tentative - s.fc) * zr * s.drain) / zr;
  }
  const thetaNext = Math.min(s.fc, Math.max(s.wp, tentative));
  return { thetaNext, etC, stress: computeLocalStress(thetaNext, soilType) };
}

export function simulateScenarioDeterministic(
  zones: McZoneInput[],
  scenario: McScenarioInput,
  rainShock = 1.0,
  et0Shock = 1.0
) {
  const horizon = scenario.horizon_days || 7;
  const wx = Array.from({ length: horizon }, (_, d) => ({
    precip: (d === 3 ? 8.0 : 0.0) * scenario.rainfall_multiplier * rainShock,
    et0: (4.8 + 0.4 * Math.sin(d)) * et0Shock,
  }));

  const zoneSummaries = zones.map((z) => {
    let theta = z.moisture;
    const trajectory = [];
    let sumStress = 0;
    let maxStress = 0;
    let totalIrrig = 0;
    const override = scenario.zone_irrigation_overrides?.[z.zone_id];

    for (let d = 0; d < horizon; d++) {
      let irrig = 0;
      if (override !== undefined) {
        if (d === Math.min(horizon - 1, scenario.irrigation_delay_days)) irrig = override * 0.55;
        else if (d === Math.min(horizon - 1, scenario.irrigation_delay_days + 3)) irrig = override * 0.45;
      } else if (
        d >= scenario.irrigation_delay_days &&
        (d - scenario.irrigation_delay_days) % Math.max(1, scenario.irrigation_interval_days) === 0
      ) {
        irrig = scenario.irrigation_mm_per_event;
      }
      const { thetaNext, etC, stress } = stepLocalWaterBalance(theta, wx[d].precip, irrig, wx[d].et0, z.soil_type);
      const fertRelief = Math.min(0.04, 0.0005 * (scenario.fertilizer_n_kg_ha || 0));
      const adjStress = Number(Math.max(0, stress - fertRelief).toFixed(4));
      theta = thetaNext;
      sumStress += adjStress;
      maxStress = Math.max(maxStress, adjStress);
      totalIrrig += irrig;
      trajectory.push({
        day: d + 1,
        moisture: Number(theta.toFixed(4)),
        stress_index: adjStress,
        et_c_mm: Number(etC.toFixed(2)),
        irrigation_mm: Number(irrig.toFixed(1)),
        precipitation_mm: Number(wx[d].precip.toFixed(1)),
      });
    }

    const meanStress = sumStress / horizon;
    const loss =
      95000 * Math.min(1, 0.85 * (0.65 * meanStress + 0.35 * Math.pow(maxStress, 1.3))) +
      18 * totalIrrig;

    return {
      zone_id: z.zone_id,
      zone_name: z.name,
      initial_moisture: z.moisture,
      final_moisture: Number(theta.toFixed(4)),
      mean_stress: Number(meanStress.toFixed(4)),
      max_stress: Number(maxStress.toFixed(4)),
      total_irrigation_mm: Number(totalIrrig.toFixed(1)),
      estimated_loss_inr_ha: Number(loss.toFixed(2)),
      trajectory,
    };
  });

  const meanFinal = zoneSummaries.reduce((a, b) => a + b.final_moisture, 0) / zoneSummaries.length;
  const meanStress = zoneSummaries.reduce((a, b) => a + b.mean_stress, 0) / zoneSummaries.length;
  const meanWater = zoneSummaries.reduce((a, b) => a + b.total_irrigation_mm, 0) / zoneSummaries.length;
  const meanLoss = zoneSummaries.reduce((a, b) => a + b.estimated_loss_inr_ha, 0) / zoneSummaries.length;

  return {
    mean_final_moisture: Number(meanFinal.toFixed(4)),
    mean_stress: Number(meanStress.toFixed(4)),
    total_water_mm: Number(meanWater.toFixed(1)),
    expected_loss_inr_ha: Number(meanLoss.toFixed(2)),
    zones: zoneSummaries,
  };
}

/**
 * Runs N >= 1000 seeded Monte Carlo weather rollouts and computes E[L], CVaR_alpha(L),
 * and their standard errors (SE).
 */
export function runMonteCarloRisk(
  zones: McZoneInput[],
  scenario: McScenarioInput,
  nMc = 1000,
  alpha = 0.9,
  seed = 42
): McRiskOutput {
  const rng = createSeededRng(seed);
  const losses: number[] = new Array(nMc);
  let failures = 0;

  for (let i = 0; i < nMc; i++) {
    const zRain = sampleStandardNormal(rng);
    const zEt0 = sampleStandardNormal(rng);
    const rainShock = Math.max(0.15, Math.exp(-0.08 + 0.45 * zRain));
    const et0Shock = Math.max(0.65, 1.0 + 0.14 * zEt0);
    const sim = simulateScenarioDeterministic(zones, scenario, rainShock, et0Shock);
    losses[i] = sim.expected_loss_inr_ha;
    if (sim.zones.some((z) => z.max_stress >= 0.65)) failures++;
  }

  const sorted = [...losses].sort((a, b) => a - b);
  const expL = losses.reduce((a, b) => a + b, 0) / nMc;
  const varL = losses.reduce((a, b) => a + (b - expL) ** 2, 0) / Math.max(1, nMc - 1);
  const seMean = Math.sqrt(varL / nMc);

  const varIdx = Math.min(nMc - 1, Math.floor(alpha * nMc));
  const varVal = sorted[varIdx];
  const tail = sorted.slice(varIdx);
  const cvarVal = tail.reduce((a, b) => a + b, 0) / Math.max(1, tail.length);
  const tailVar = tail.reduce((a, b) => a + (b - cvarVal) ** 2, 0) / Math.max(1, tail.length - 1);
  const seCvar = Math.sqrt(tailVar / Math.max(1, tail.length));

  const p05 = sorted[Math.floor(0.05 * nMc)];
  const p95 = sorted[Math.min(nMc - 1, Math.floor(0.95 * nMc))];

  return {
    scenario_name: scenario.name,
    n_monte_carlo: nMc,
    seed,
    alpha,
    expected_loss_inr_ha: Number(expL.toFixed(2)),
    expected_loss_se: Number(seMean.toFixed(2)),
    cvar_loss_inr_ha: Number(cvarVal.toFixed(2)),
    cvar_se: Number(seCvar.toFixed(2)),
    var_loss_inr_ha: Number(varVal.toFixed(2)),
    interval_90_lower: Number(p05.toFixed(2)),
    interval_90_upper: Number(p95.toFixed(2)),
    crop_failure_prob: Number((failures / nMc).toFixed(4)),
    loss_distribution: losses,
  };
}
